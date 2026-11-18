import { env, InferenceSession, Tensor } from './engine/ort.mjs';
import { createPiperPhonemize } from './engine/piper-o91UDS6e.js';

env.wasm.numThreads = 1;
env.wasm.wasmPaths = new URL('./engine/', import.meta.url).href;
const modelBase = 'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/ru/ru_RU/';
const cacheName = 'golosovaya-model-v1';
const modelNames = ['dmitri','denis','dmitri-compact'];
const compactParts = [
  ['dmitri.onnx.0',11534336],
  ['dmitri.onnx.1',11534336],
  ['dmitri.onnx.2',8968837]
];
let current;
let phonemizer;
let phonemeOutput;
let activeId;

function notify(stage, value) {
  self.postMessage({id:activeId,stage,value});
}

async function fetchModel(url,expectedBytes,onProgress) {
  const cache = await self.caches?.open(cacheName).catch(() => null);
  const cached = await cache?.match(url).catch(() => null);
  if (cached) {
    const data = await cached.arrayBuffer();
    if (data.byteLength === expectedBytes) {
      onProgress(expectedBytes);
      return data;
    }
    await cache.delete(url).catch(() => {});
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!response.ok) throw new Error('model-http-' + response.status);
  if (!response.body) throw new Error('model-download-incomplete');
  const reader = response.body.getReader();
  let size = 0;
  const parts = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.byteLength;
    if (size > expectedBytes) throw new Error('model-download-length');
    onProgress(size);
  }
  const file = new Blob(parts, { type: 'application/octet-stream' });
  const data = await file.arrayBuffer();
  if (data.byteLength !== expectedBytes) throw new Error('model-download-incomplete');
  await cache?.put(url, new Response(file)).catch(() => {});
  return data;
}

function reportBytes(total) {
  let previous = -1;
  return loaded => {
    const percent = Math.floor(100 * loaded / total);
    if (percent === previous) return;
    previous = percent;
    notify('download',percent);
  };
}

async function loadCompactModel() {
  const total = compactParts.reduce((sum,[,size]) => sum + size,0);
  const report = reportBytes(total);
  const sizes = compactParts.map(() => 0);
  const parts = await Promise.all(compactParts.map(([name,size],index) =>
    fetchModel(new URL('./engine/piper-compact/' + name,import.meta.url).href,size,loaded => {
      sizes[index] = loaded;
      report(sizes.reduce((sum,value) => sum + value,0));
    })
  ));
  const model = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    model.set(new Uint8Array(part),offset);
    offset += part.byteLength;
  }
  return model;
}

function loadFullModel(voice,modelFile) {
  const sizes = {dmitri:63201294,denis:63201294};
  const bytes = sizes[voice];
  return fetchModel(modelBase + voice + '/medium/' + modelFile,bytes,reportBytes(bytes));
}

async function loadVoice(voice) {
  if (current?.voice === voice) return current;
  if (!modelNames.includes(voice)) throw new Error('unknown-voice');
  if (current) {
    await current.session.release();
    current = undefined;
  }
  notify('loading');
  const compact = voice === 'dmitri-compact';
  const base = compact ? 'dmitri' : voice;
  const modelFile = 'ru_RU-' + base + '-medium.onnx';
  const configUrl = new URL('./engine/' + modelFile + '.json',import.meta.url);
  const config = await fetch(configUrl).then(response => {
    if (!response.ok) throw new Error('model-config');
    return response.json();
  });
  const options = {executionProviders:['wasm']};
  async function initialize(model) {
    notify('initializing');
    return InferenceSession.create(model,options);
  }
  let session;
  if (compact) {
    try {
      session = await initialize(await loadCompactModel());
    } catch (error) {
      console.warn('Compact voice model could not start:',error);
      notify('compatibility');
      session = await initialize(await loadFullModel(base,modelFile));
    }
  } else {
    session = await initialize(await loadFullModel(base,modelFile));
  }
  current = { voice, session, config };
  return current;
}

async function phonemize(text, language) {
  if (!phonemizer) {
    phonemizer = await createPiperPhonemize({
      locateFile: file => new URL('./engine/' + file, import.meta.url).href,
      print: line => { phonemeOutput = JSON.parse(line).phoneme_ids; }
    });
  }
  phonemeOutput = undefined;
  phonemizer.callMain(['-l', language, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
  if (!phonemeOutput?.length) throw new Error('no-phonemes');
  return phonemeOutput;
}

async function synthesize(text, voice, speed) {
  const { session, config } = await loadVoice(voice);
  notify('synthesizing');
  const ids = await phonemize(text, config.espeak.voice);
  const { noise_scale, length_scale, noise_w } = config.inference;
  const feeds = {
    input: new Tensor('int64', BigInt64Array.from(ids, id => BigInt(id)), [1, ids.length]),
    input_lengths: new Tensor('int64', BigInt64Array.of(BigInt(ids.length)), [1]),
    scales: new Tensor('float32', Float32Array.of(noise_scale, length_scale / speed, noise_w), [3])
  };
  if (session.inputNames.includes('sid')) {
    feeds.sid = new Tensor('int64', BigInt64Array.of(0n), [1]);
  }
  let output;
  try {
    ({output} = await session.run(feeds));
    let peak = 0;
    for (const value of output.data) peak = Math.max(peak, Math.abs(value));
    const gain = peak ? Math.min(4, .92 / peak) : 1;
    const samples = new Int16Array(output.data.length);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.round(output.data[i] * gain * 32767);
    return { samples, rate: config.audio.sample_rate };
  } finally {
    output?.dispose();
    for (const tensor of Object.values(feeds)) tensor.dispose();
  }
}

self.onmessage = async ({ data: { id, text, voice, speed } }) => {
  if (activeId !== undefined) return;
  activeId = id;
  try {
    const { samples, rate } = await synthesize(text, voice, speed);
    self.postMessage({ id, samples, rate }, [samples.buffer]);
  } catch {
    self.postMessage({id,error:'Быстрый движок не смог загрузить модель или озвучить фрагмент.'});
  } finally {
    activeId = undefined;
  }
};
