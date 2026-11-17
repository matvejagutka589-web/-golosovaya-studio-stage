import { env, InferenceSession, Tensor } from './engine/expressive/ort.mjs';
import { Tokenizer } from './engine/expressive/tokenizers.mjs';

const runtime = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.23.2/dist/';
const models = 'https://huggingface.co/onnx-community/chatterbox-multilingual-ONNX/resolve/452d3f434aa592098f1eedac9099f33642ab2da5/onnx/';
const decoder = 'https://huggingface.co/danyalmalik/Chatterbox-ONNX-WebGPU/resolve/54eb255c95ea64ea502f5efddb8a9869de30687f/onnx/conditional_decoder.onnx';
const cacheName = 'golosovaya-expressive-v1';
const sampleRate = 24000;
const startSpeech = 6561;
const stopSpeech = 6562;
const rateByStyle = {calm:.93, emphasis:.96, dramatic:.94, energetic:1.07, whisper:.9};
const intensityByStyle = {calm:.55, emphasis:1.17, dramatic:1.25, energetic:1.26, whisper:.55};
const voiceCache = new Map();
let synth;
const preferWasm = new URL(self.location.href).searchParams.get('backend') === 'wasm';
let preferredProvider = preferWasm ? false : undefined;
let usesWebGpu = false;

env.wasm.wasmPaths = runtime;
const threadBudget = (navigator.deviceMemory || 8) <= 4 ? 2 : 4;
env.wasm.numThreads = !preferWasm && self.crossOriginIsolated
  ? Math.min(navigator.hardwareConcurrency || 2,threadBudget)
  : 1;
env.logLevel = 'error';

function progress(stage, value, file) {
  self.postMessage({stage,value,file});
}

async function curatedBuffer(url, name, expectedSize) {
  const cache = await self.caches?.open(cacheName).catch(() => null);
  const cached = await cache?.match(url).catch(() => null);
  if (cached) {
    const data = await cached.arrayBuffer();
    if (!expectedSize || data.byteLength === expectedSize) return data;
    await cache.delete(url);
  }
  const response = await fetch(url, { signal:AbortSignal.timeout(360_000) });
  if (!response.ok) throw new Error('Не удалось скачать компонент «' + name + '».');
  const total = Number(response.headers.get('content-length')) || expectedSize;
  if (!response.body || !total) return response.arrayBuffer();
  const caching = cache && cache.put(url,response.clone()).catch(() => {});
  const reader = response.body.getReader();
  const bytes = new Uint8Array(total);
  let loaded = 0;
  let shown = -1;
  while (true) {
    const {value,done} = await reader.read();
    if (done) break;
    if (loaded + value.length > bytes.length) throw new Error('Размер файла модели изменился.');
    bytes.set(value,loaded);
    loaded += value.length;
    const valuePercent = Math.min(100, Math.floor(loaded / total * 100));
    if (valuePercent !== shown) {
      shown = valuePercent;
      progress('expressive-download',shown,name);
    }
  }
  if (loaded !== total || (expectedSize && loaded !== expectedSize)) {
    if (caching) { await caching; await cache.delete(url).catch(() => {}); }
    throw new Error('Загрузка модели прервалась. Повтори попытку.');
  }
  if (caching) {
    progress('expressive-cache');
    await caching;
  }
  return bytes.buffer;
}

async function createSession(filename, bytes, label, externalSize, forceWasm = false) {
  const graph = await curatedBuffer(filename,label,bytes);
  const path = filename.split('/').at(-1) + '_data';
  const externalData = externalSize
    ? [{path,data:new Uint8Array(await curatedBuffer(filename + '_data',label,externalSize))}]
    : [];
  progress('expressive-load',undefined,label);
  const options = {externalData, graphOptimizationLevel:'basic'};
  if (!forceWasm && preferredProvider === undefined) {
    preferredProvider = await navigator.gpu?.requestAdapter().then(adapter => Boolean(adapter)).catch(() => false);
  }
  if (!forceWasm && preferredProvider) {
    try {
      const session = await InferenceSession.create(graph,{...options,executionProviders:['webgpu','wasm']});
      usesWebGpu = true;
      return session;
    } catch {
      preferredProvider = false;
    }
  }
  return InferenceSession.create(graph,{...options,executionProviders:['wasm']});
}

async function getModel() {
  if (synth) return synth;
  const created = [];
  try {
    const embed = await createSession(models + 'embed_tokens.onnx',13286,'Токены',68390912,true);
    created.push(embed);
    const language = await createSession(models + 'language_model_q4.onnx',227911,'Модель озвучки',353621248);
    created.push(language);
    const decode = await createSession(decoder,145358459,'Звуковой декодер');
    created.push(decode);
    const path = new URL('./engine/expressive/',import.meta.url);
    const response = await fetch(new URL('tokenizer.json',path));
    const definition = await response.json();
    const tokenizer = new Tokenizer({...definition,post_processor:null},{});
    synth = {embed,language,decode,tokenizer};
    return synth;
  } catch (error) {
    await Promise.allSettled(created.map(item => item.release()));
    throw error;
  }
}

const asInt = (values,dims) => new Tensor('int64',BigInt64Array.from(values,value => BigInt(value)),dims);
const asFloat = (values,dims) => new Tensor('float32',values,dims);

function readVoice(raw) {
  const [prefixLength,promptLength,frameLength] = raw;
  const prefixEnd = 3 + prefixLength * 1024;
  const promptEnd = prefixEnd + promptLength;
  const speakerEnd = promptEnd + 192;
  if (raw.length !== speakerEnd + frameLength * 80 || !prefixLength || !promptLength || !frameLength) {
    throw new Error('Повреждён профиль голоса.');
  }
  return {
    prefixLength, prefix:raw.subarray(3,prefixEnd),
    tokens:raw.subarray(prefixEnd,promptEnd),
    speaker:asFloat(raw.subarray(promptEnd,speakerEnd),[1,192]),
    features:asFloat(raw.subarray(speakerEnd),[1,frameLength,80])
  };
}

async function getVoice(id, sample) {
  if (voiceCache.has(id)) return voiceCache.get(id);
  const raw = sample || await curatedBuffer(new URL('./voices/' + id + '.bin',import.meta.url).href,'Профиль голоса');
  const voice = readVoice(new Float32Array(raw));
  voiceCache.set(id,voice);
  if (voiceCache.size > 8) voiceCache.delete(voiceCache.keys().next().value);
  return voice;
}

async function encodeVoice(audio) {
  const encoder = await createSession(models + 'speech_encoder.onnx',0,'Модель клонирования',591274880,true);
  try {
    const values = await encoder.run({audio_values:asFloat(audio,[1,audio.length])});
    const [features,tokens,embedding,speaker] = encoder.outputNames.map(name => values[name]);
    const profile = new Float32Array(3 + features.size + tokens.size + embedding.size + speaker.size);
    profile.set([features.dims[1],tokens.dims[1],speaker.dims[1]],0);
    profile.set(features.data,3);
    profile.set(Float32Array.from(tokens.data,value => Number(value)),3 + features.size);
    profile.set(embedding.data,3 + features.size + tokens.size);
    profile.set(speaker.data,3 + features.size + tokens.size + embedding.size);
    return profile;
  } finally {
    await encoder.release();
  }
}

async function embeddings(session,ids,positions,intensity) {
  const data = await session.run({
    input_ids:asInt(ids,[1,ids.length]),
    position_ids:asInt(positions,[1,ids.length]),
    exaggeration:asFloat(Float32Array.of(intensity),[1])
  });
  return data.inputs_embeds;
}

function pickToken(scores,history) {
  const offset = scores.length - 8194;
  let best = 0;
  let max = -Infinity;
  for (let candidate = 0; candidate <= stopSpeech; candidate++) {
    if (candidate === startSpeech) continue;
    let score = scores[offset + candidate];
    if (history.has(candidate)) score = score < 0 ? score * 1.2 : score / 1.2;
    if (score > max) { max = score; best = candidate; }
  }
  return best;
}

function whisperEffect(wave) {
  const frame = 600;
  const hop = frame / 2;
  const order = 18;
  const output = new Float32Array(wave.length);
  const window = Float32Array.from({length:frame},(_,index) => .5-.5*Math.cos(2*Math.PI*index/(frame-1)));
  const segment = new Float32Array(frame);
  const noise = new Float32Array(frame);
  for (let start = -hop; start < wave.length; start += hop) {
    let energy = 0;
    for (let index = 0; index < frame; index++) {
      const position = start+index;
      const sample = wave[position] || 0;
      energy += sample*sample;
      segment[index] = (sample - .94*(wave[position-1] || 0)) * window[index];
    }
    if (energy/frame < 1e-7) continue;
    const correlations = new Float64Array(order+1);
    for (let lag = 0; lag <= order; lag++) {
      for (let index = lag; index < frame; index++) correlations[lag] += segment[index]*segment[index-lag];
    }
    let coefficients = Float64Array.of(1);
    let predictionError = Math.max(correlations[0],1e-7);
    for (let lag = 1; lag <= order; lag++) {
      let residual = correlations[lag];
      for (let index = 1; index < lag; index++) residual += coefficients[index]*correlations[lag-index];
      const reflection = Math.max(-.94,Math.min(.94,-residual/predictionError));
      const next = new Float64Array(lag+1);
      next[0] = 1;
      next[lag] = reflection;
      for (let index = 1; index < lag; index++) next[index] = coefficients[index] + reflection*coefficients[lag-index];
      coefficients = next;
      predictionError *= 1-reflection*reflection;
    }
    let previous = 0;
    let noiseEnergy = 0;
    for (let index = 0; index < frame; index++) {
      let value = Math.random()*2-1;
      for (let lag = 1; lag <= Math.min(order,index); lag++) value -= coefficients[lag]*noise[index-lag];
      noise[index] = value;
      previous = .62*previous + value;
      noiseEnergy += previous*previous;
      segment[index] = previous;
    }
    const gain = .48*Math.sqrt(energy/Math.max(noiseEnergy,1e-7));
    for (let index = 0; index < frame; index++) {
      if (start+index >= 0 && start+index < output.length) output[start+index] += segment[index]*window[index]*gain;
    }
  }
  return output;
}

async function generateSpeech(message) {
  const text = message.text.trim();
  if (!text) throw new Error('Добавь текст для озвучки.');
  const {embed,language,decode,tokenizer} = await getModel();
  const voice = await getVoice(message.voice,message.profile);
  const lang = /^\p{Script=Cyrillic}/u.test(text) || /[а-яё]/i.test(text) ? 'ru' : 'en';
  const clean = text.replaceAll('…','...').replace(/[«»]/g,'"').replace(/[—–]/g,'-');
  const normalized = /[.!?]$/.test(clean) ? clean : clean + '.';
  const content = tokenizer.encode('[' + lang + ']' + normalized.normalize('NFD'),{add_special_tokens:false}).ids;
  const ids = [6563,255,...content.map(id => id < 2352 ? id : 1),0,startSpeech,startSpeech];
  if (!ids?.length) throw new Error('Выразительный движок не распознал текст.');
  const intensity = Math.max(.15,Math.min(1.5,message.intensity * (intensityByStyle[message.style] ?? 1)));
  const input = await embeddings(embed,ids,ids.map((id,index) => id >= startSpeech ? 0 : index-1),intensity);
  const inputData = new Float32Array(voice.prefix.length + input.size);
  inputData.set(voice.prefix);
  inputData.set(input.data,voice.prefix.length);
  let hidden = asFloat(inputData,[1,voice.prefixLength + ids.length,1024]);
  const keys = language.inputNames.filter(name => name.startsWith('past_key_values.'));
  const blank = asFloat(new Float32Array(),[1,16,0,64]);
  let past = Object.fromEntries(keys.map(key => [key,blank]));
  const history = new Set();
  const tokens = [];
  const limit = Math.max(85,Math.min(390,text.length * 4 + 30));
  for (let index = 0; index < limit; index++) {
    const maskSize = inputData.length / 1024 + index;
    const output = await language.run({
      inputs_embeds:hidden, attention_mask:new Tensor('int64',new BigInt64Array(maskSize).fill(1n),[1,maskSize]), ...past
    });
    for (const tensor of new Set(Object.values(past))) if (tensor !== blank) tensor.dispose();
    past = Object.fromEntries(keys.map(key => [key,output['present.' + key.slice(16)]]));
    const token = pickToken(await output.logits.getData(),history);
    output.logits.dispose();
    hidden.dispose();
    if (token === stopSpeech) break;
    tokens.push(token);
    history.add(token);
    hidden = await embeddings(embed,[token],[index+1],intensity);
    if (index % 20 === 0) progress('expressive-generate',Math.round(index / limit * 100));
  }
  for (const tensor of new Set(Object.values(past))) if (tensor !== blank) tensor.dispose();
  if (!tokens.length) throw new Error('Модель не вернула звук. Попробуй целую фразу.');
  progress('expressive-decode');
  const output = await decode.run({
    speech_tokens:asInt([...voice.tokens,...tokens],[1,voice.tokens.length + tokens.length]),
    speaker_embeddings:voice.speaker,speaker_features:voice.features
  });
  const speech = await output[decode.outputNames[0]].getData();
  if (!speech.length || !speech.some(sample => Math.abs(sample) >= .0001)) {
    throw new Error('Движок выдал пустую дорожку. Попробуй короткую фразу из нескольких слов.');
  }
  const wave = message.style === 'whisper' ? whisperEffect(speech) : speech;
  const speed = message.speed * (rateByStyle[message.style] ?? 1);
  const pcm = new Int16Array(Math.floor(wave.length / speed));
  const gain = Math.pow(10,message.volume / 20);
  for (let index = 0; index < pcm.length; index++) {
    const position = index * speed;
    const first = Math.floor(position);
    const mix = position - first;
    const value = wave[first] * (1-mix) + (wave[first+1] ?? wave[first]) * mix;
    pcm[index] = Math.round(Math.max(-1,Math.min(1,value * gain)) * 32767);
  }
  return pcm;
}

self.onmessage = async ({data}) => {
  try {
    if (data.action === 'clone') {
      const profile = await encodeVoice(data.audio);
      self.postMessage({id:data.id,profile},[profile.buffer]);
    } else {
      const samples = await generateSpeech(data);
      self.postMessage({id:data.id,samples,rate:sampleRate},[samples.buffer]);
    }
  } catch (error) {
    self.postMessage({id:data.id,error:error.message || 'Голосовая модель не запустилась.',
      retryable:data.action === 'speech' && usesWebGpu});
  }
};
