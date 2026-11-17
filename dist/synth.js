import { env, InferenceSession, Tensor } from './engine/ort.mjs';
import { createPiperPhonemize } from './engine/piper-o91UDS6e.js';

env.wasm.numThreads = 1;
env.wasm.wasmPaths = new URL('./engine/', import.meta.url).href;
const modelBase = 'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/ru/ru_RU/';
const cacheName = 'golosovaya-model-v1';
const modelNames = ['dmitri', 'denis'];
let current;
let phonemizer;
let phonemeOutput;

function notify(stage, value) {
  self.postMessage({ stage, value });
}

async function fetchModel(url) {
  const cache = await self.caches?.open(cacheName).catch(() => null);
  const cached = await cache?.match(url).catch(() => null);
  if (cached) return cached.arrayBuffer();
  const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!response.ok) throw new Error('model-http-' + response.status);
  const contentLength = Number(response.headers.get('content-length')) || 63_221_984;
  const reader = response.body.getReader();
  let size = 0;
  const parts = [];
  let previousPercent = -1;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.byteLength;
    const percent = Math.min(99, Math.round(size / contentLength * 100));
    if (percent !== previousPercent) {
      notify('download', percent);
      previousPercent = percent;
    }
  }
  const file = new Blob(parts, { type: 'application/octet-stream' });
  const data = await file.arrayBuffer();
  if (data.byteLength < 5_000_000) throw new Error('model-download-incomplete');
  await cache?.put(url, new Response(file)).catch(() => {});
  return data;
}

async function loadVoice(voice) {
  if (current?.voice === voice) return current;
  if (!modelNames.includes(voice)) throw new Error('unknown-voice');
  if (current) {
    await current.session.release();
    current = undefined;
  }
  notify('loading');
  const modelFile = 'ru_RU-' + voice + '-medium.onnx';
  const configUrl = new URL('./engine/' + modelFile + '.json', import.meta.url);
  const [model, config] = await Promise.all([
    fetchModel(modelBase + voice + '/medium/' + modelFile),
    fetch(configUrl).then(response => {
      if (!response.ok) throw new Error('model-config');
      return response.json();
    })
  ]);
  notify('initializing');
  const session = await InferenceSession.create(model, { executionProviders: ['wasm'] });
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
  const { output } = await session.run(feeds);
  let peak = 0;
  for (const value of output.data) peak = Math.max(peak, Math.abs(value));
  const gain = peak ? Math.min(4, .92 / peak) : 1;
  const samples = new Int16Array(output.data.length);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.round(output.data[i] * gain * 32767);
  return { samples, rate: config.audio.sample_rate };
}

self.onmessage = async ({ data: { id, text, voice, speed } }) => {
  try {
    const { samples, rate } = await synthesize(text, voice, speed);
    self.postMessage({ id, samples, rate }, [samples.buffer]);
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
