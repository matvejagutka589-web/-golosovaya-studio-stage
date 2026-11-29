import {applyStyle,concatPcm,convertRate,styleSpeed} from './speech-effects.js';
import {matchVoice} from './voice-match.js';
import { env, InferenceSession, Tensor } from './engine/expressive/ort.mjs';
import { Tokenizer } from './engine/expressive/tokenizers.mjs';

const runtime = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.23.2/dist/';
const models = 'https://huggingface.co/onnx-community/chatterbox-multilingual-ONNX/resolve/452d3f434aa592098f1eedac9099f33642ab2da5/onnx/';
const decoder = 'https://huggingface.co/danyalmalik/Chatterbox-ONNX-WebGPU/resolve/54eb255c95ea64ea502f5efddb8a9869de30687f/onnx/conditional_decoder.onnx';
const compactDecoder = new URL('./engine/expressive/compact-decoder.onnx',import.meta.url);
const decoderBytes = 145358459;
const encoderBytes = 591274880;
const speechAssets = [
  {url:models+'embed_tokens.onnx',size:13286,label:'Токены'},
  {url:models+'language_model_q4.onnx',size:227911,label:'Модель озвучки'},
  {url:models+'embed_tokens.onnx_data',size:68390912,label:'Веса токенов'},
  {url:models+'language_model_q4.onnx_data',size:353621248,label:'Веса модели озвучки'},
  {url:decoder,size:decoderBytes,label:'Звуковой декодер'},
  {url:compactDecoder.href,size:3764258,label:'Схема декодера'}
];
const cacheName = 'golosovaya-expressive-v1';
const cacheChunkBytes = 8*1024*1024;
const sampleRate = 24000;
const startSpeech = 6561;
const stopSpeech = 6562;
const voiceCache = new Map();
let synth;
let decoderSession;
const preferWasm = new URL(self.location.href).searchParams.get('backend') === 'wasm';
let preferredProvider = preferWasm ? false : undefined;
let activeId;

env.wasm.wasmPaths = runtime;
const threadBudget = (navigator.deviceMemory || 8) <= 4 ? 2 : 4;
env.wasm.numThreads = !preferWasm && self.crossOriginIsolated
  ? Math.min(navigator.hardwareConcurrency || 2,threadBudget)
  : 1;
env.logLevel = 'error';

function progress(stage, value, file) {
  self.postMessage({id:activeId,stage,value,file});
}

function chunkKey(url,index) {
  const key = new URL('./engine/expressive/cache',import.meta.url);
  key.searchParams.set('file',url);
  key.searchParams.set('part',String(index));
  return key.href;
}

async function readPrepared(cache,url,bytes) {
  if (!cache || !bytes || !await cache.match(chunkKey(url,'ready'))) return;
  const output = new Uint8Array(bytes);
  for (let offset=0;offset<bytes;offset+=cacheChunkBytes) {
    const response = await cache.match(chunkKey(url,offset/cacheChunkBytes));
    const buffer = await response?.arrayBuffer();
    if (!buffer || buffer.byteLength !== Math.min(cacheChunkBytes,bytes-offset)) {
      await cache.delete(chunkKey(url,'ready'));
      return;
    }
    output.set(new Uint8Array(buffer),offset);
  }
  return output.buffer;
}

function modelRequest(url) {
  const address = new URL(url);
  if (address.hostname === 'huggingface.co') address.searchParams.set('download','true');
  return address;
}

async function curatedBuffer(url, name, expectedSize) {
  const cache = await self.caches?.open(cacheName).catch(() => null);
  const cached = await cache?.match(url).catch(() => null);
  if (cached) {
    const data = await cached.arrayBuffer();
    if (!expectedSize || data.byteLength === expectedSize) return data;
    await cache.delete(url);
  }
  const prepared = await readPrepared(cache,url,expectedSize);
  if (prepared) return prepared;
  const response = await fetch(modelRequest(url), {signal:AbortSignal.timeout(360_000)});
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

async function prepareSpeechAssets(assets = speechAssets) {
  const cache = await self.caches?.open(cacheName).catch(() => null);
  if (!cache) throw new Error('Этот браузер не разрешает сохранять модели.');
  const total = assets.reduce((sum,asset) => sum+asset.size,0);
  let complete = 0;
  for (const {url,size,label} of assets) {
    const cached = await cache.match(url);
    const cachedSize = Number(cached?.headers.get('content-length'));
    if (cached && (!cachedSize || cachedSize === size)) {
      complete += size;
      continue;
    }
    if (await cache.match(chunkKey(url,'ready'))) {
      complete += size;
      continue;
    }
    const response = await fetch(modelRequest(url),{signal:AbortSignal.timeout(330_000)});
    if (!response.ok || !response.body) throw new Error('Не удалось скачать «'+label+'».');
    const reader = response.body.getReader();
    let index = 0;
    let loaded = 0;
    let filled = 0;
    let shown = -1;
    let block = new Uint8Array(Math.min(cacheChunkBytes,size));
    try {
      while (true) {
        const {value,done} = await reader.read();
        if (done) break;
        for (let offset=0;offset<value.length;) {
          const length = Math.min(block.length-filled,value.length-offset);
          if (!length) throw new Error('Размер файла «'+label+'» изменился.');
          block.set(value.subarray(offset,offset+length),filled);
          filled += length;
          offset += length;
          loaded += length;
          if (filled === block.length) {
            await cache.put(chunkKey(url,index++),new Response(block));
            block = new Uint8Array(Math.min(cacheChunkBytes,size-loaded));
            filled = 0;
          }
        }
        const percent = Math.floor((complete+loaded)*100/total);
        if (percent !== shown) {
          shown = percent;
          progress('expressive-download',percent,label);
        }
      }
      if (loaded !== size) throw new Error('Файл «'+label+'» загрузился не полностью.');
      await cache.put(chunkKey(url,'ready'),new Response());
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw new Error(error.name === 'QuotaExceededError'
        ? 'Для моделей не хватает свободного места в браузере.'
        : 'Не удалось сохранить «'+label+'». '+(error.message || 'Проверь соединение.'));
    }
    complete += size;
  }
}

async function createSession(filename, bytes, label, externalSize, forceWasm = false) {
  const graph = await curatedBuffer(filename,label,bytes);
  const path = filename.split('/').at(-1) + '_data';
  const externalData = externalSize
    ? [{path,data:new Uint8Array(await curatedBuffer(filename + '_data',label,externalSize))}]
    : [];
  return openSession(graph,label,externalData,forceWasm);
}

async function openSession(graph,label,externalData,forceWasm) {
  progress('expressive-load',undefined,label);
  const options = {externalData, graphOptimizationLevel:'basic'};
  if (!forceWasm && preferredProvider === undefined) {
    preferredProvider = await navigator.gpu?.requestAdapter()
      .then(adapter => Boolean(adapter && !adapter.info?.isFallbackAdapter))
      .catch(() => false);
  }
  if (!forceWasm && preferredProvider) {
    try {
      const session = await InferenceSession.create(graph,{...options,executionProviders:['webgpu','wasm']});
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
    const path = new URL('./engine/expressive/',import.meta.url);
    const response = await fetch(new URL('tokenizer.json',path));
    const definition = await response.json();
    const tokenizer = new Tokenizer({...definition,post_processor:null},{});
    synth = {embed,language,tokenizer};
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
  if (voiceCache.size > 3) {
    const oldest = voiceCache.keys().next().value;
    const oldVoice = voiceCache.get(oldest);
    oldVoice.speaker.dispose();
    oldVoice.features.dispose();
    voiceCache.delete(oldest);
  }
  return voice;
}

async function encodeVoice(audio,rate) {
  if(!(audio instanceof Int16Array) && !(audio instanceof Float32Array))throw new Error('Не удалось прочитать образец клона.');
  if(![16000,sampleRate].includes(rate))throw new Error('Частота образца клона не поддерживается.');
  const limited=audio.subarray(0,rate*15);
  const pcm=limited instanceof Int16Array ? limited : Int16Array.from(limited,sample=>Math.round(Math.max(-1,Math.min(1,sample))*32767));
  // The transfer format is 16 kHz PCM; the ONNX encoder expects 24 kHz floats.
  const inputAudio=Float32Array.from(convertRate(pcm,rate,sampleRate),sample=>sample/32768);
  const encoder = await createSession(models + 'speech_encoder.onnx',0,'Модель клонирования',encoderBytes,true);
  const input = asFloat(inputAudio,[1,inputAudio.length]);
  let values;
  try {
    values = await encoder.run({audio_values:input});
    const [features,tokens,embedding,speaker] = encoder.outputNames.map(name => values[name]);
    const profile = new Float32Array(3 + features.size + tokens.size + embedding.size + speaker.size);
    profile.set([features.dims[1],tokens.dims[1],speaker.dims[1]],0);
    profile.set(features.data,3);
    profile.set(Float32Array.from(tokens.data,value => Number(value)),3 + features.size);
    profile.set(embedding.data,3 + features.size + tokens.size);
    profile.set(speaker.data,3 + features.size + tokens.size + embedding.size);
    return profile;
  } finally {
    input.dispose();
    for (const tensor of Object.values(values || {})) tensor.dispose();
    await encoder.release();
  }
}

async function embeddings(session,ids,positions,intensity) {
  const inputs = {
    input_ids:asInt(ids,[1,ids.length]),
    position_ids:asInt(positions,[1,ids.length]),
    exaggeration:asFloat(Float32Array.of(intensity),[1])
  };
  try {
    const data = await session.run(inputs);
    return data.inputs_embeds;
  } finally {
    for (const tensor of Object.values(inputs)) tensor.dispose();
  }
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

async function generateTokens({text},voice,model,intensityValue) {
  const {embed,language,tokenizer} = model;
  const lang = /^\p{Script=Cyrillic}/u.test(text) || /[а-яё]/i.test(text) ? 'ru' : 'en';
  const clean = text.replaceAll('…','...').replace(/[«»]/g,'"').replace(/[—–]/g,'-');
  const normalized = /[.!?]$/.test(clean) ? clean : clean + '.';
  const content = tokenizer.encode('[' + lang + ']' + normalized.normalize('NFD'),{add_special_tokens:false}).ids;
  const ids = [6563,255,...content.map(id => id < 2352 ? id : 1),0,startSpeech,startSpeech];
  if (!content.length) throw new Error('Выразительный движок не распознал текст.');
  const intensity = Math.max(.15,Math.min(1.5,intensityValue));
  const input = await embeddings(embed,ids,ids.map((id,index) => id >= startSpeech ? 0 : index-1),intensity);
  const inputData = new Float32Array(voice.prefix.length + input.size);
  inputData.set(voice.prefix);
  try { inputData.set(input.data,voice.prefix.length); } finally { input.dispose(); }
  let hidden = asFloat(inputData,[1,voice.prefixLength + ids.length,1024]);
  const keys = language.inputNames.filter(name => name.startsWith('past_key_values.'));
  const blank = asFloat(new Float32Array(),[1,16,0,64]);
  let past = Object.fromEntries(keys.map(key => [key,blank]));
  const history = new Set();
  const tokens = [];
  const limit = Math.max(85,Math.min(390,text.length * 4 + 30));
  try {
    for (let index = 0; index < limit; index++) {
      const maskSize = inputData.length / 1024 + index;
      const mask = new Tensor('int64',new BigInt64Array(maskSize).fill(1n),[1,maskSize]);
      let output;
      try {
        output = await language.run({inputs_embeds:hidden,attention_mask:mask,...past});
      } finally {
        mask.dispose();
        hidden?.dispose();
        hidden = undefined;
      }
      for (const tensor of new Set(Object.values(past))) if (tensor !== blank) tensor.dispose();
      past = Object.fromEntries(keys.map(key => [key,output['present.' + key.slice(16)]]));
      let token;
      try { token = pickToken(await output.logits.getData(),history); } finally { output.logits.dispose(); }
      if (token === stopSpeech) break;
      tokens.push(token);
      history.add(token);
      if (index + 1 < limit) hidden = await embeddings(embed,[token],[index+1],intensity);
      if (index % 20 === 0) progress('expressive-generate',Math.round(index / limit * 100));
    }
  } finally {
    hidden?.dispose();
    for (const tensor of new Set(Object.values(past))) if (tensor !== blank) tensor.dispose();
    blank.dispose();
  }
  if (!tokens.length) throw new Error('Модель не вернула звук. Попробуй целую фразу.');
  return tokens;
}

async function getDecoder() {
  if (decoderSession) return decoderSession;
  const weights = await curatedBuffer(decoder,'Звуковой декодер',decoderBytes);
  try {
    const graph = await curatedBuffer(compactDecoder.href,'Схема декодера');
    decoderSession = await openSession(graph,'Звуковой декодер',[
      {path:'decoder-source.bin',data:new Uint8Array(weights)}
    ],false);
  } catch (error) {
    console.warn('Compact sound decoder could not start:',error);
    decoderSession = await openSession(weights,'Звуковой декодер в режиме совместимости',[],true);
  }
  return decoderSession;
}

async function decodeBatch(batch,voice,options) {
  const tokens = batch.flatMap(part => part.tokens || []);
  if (!tokens.length) return batch.map(part => new Int16Array(Math.round(sampleRate*part.pause)));
  const session = await getDecoder();
  progress('expressive-decode');
  const speechTokens = [...voice.tokens,...tokens];
  const tokenTensor = asInt(speechTokens,[1,speechTokens.length]);
  let waveform;
  try {
    const output = await session.run({
      speech_tokens:tokenTensor,speaker_embeddings:voice.speaker,speaker_features:voice.features
    });
    waveform = output[session.outputNames[0]];
    const raw = await waveform.getData();
    const wave = options.match ? matchVoice(raw,sampleRate,options.match) : raw;
    if (!wave.length || !wave.some(sample => Math.abs(sample) >= .0001)) {
      throw new Error('Движок выдал пустую дорожку. Попробуй короткую фразу из нескольких слов.');
    }
    let position = 0;
    let previousEnd = 0;
    return batch.map(part => {
      if (!part.tokens) return new Int16Array(Math.round(sampleRate*part.pause));
      position += part.tokens.length;
      const end = Math.round(position * wave.length / tokens.length);
      const source = wave.subarray(previousEnd,end);
      previousEnd = end;
      return applyStyle(source,sampleRate,part.style,{
        speed:options.speed * styleSpeed(part.style),volume:options.volume
      });
    });
  } finally {
    waveform?.dispose();
    tokenTensor.dispose();
  }
}

async function generateSpeech(message) {
  const voice = await getVoice(message.voice,message.profile);
  const model = await getModel();
  if (message.parts.some(part => part.text)) await getDecoder();
  let batch = [];
  let count = 0;
  const audio = [];
  for (const part of message.parts) {
    if (!part.text) {
      batch.push(part);
      continue;
    }
    const tokens = await generateTokens(part,voice,model,message.intensity);
    if (count && count + tokens.length > 125) {
      audio.push(...await decodeBatch(batch,voice,message));
      batch = [];
      count = 0;
    }
    batch.push({...part,tokens});
    count += tokens.length;
  }
  if (batch.length) audio.push(...await decodeBatch(batch,voice,message));
  return concatPcm(audio);
}

self.onmessage = async ({data}) => {
  if (activeId !== undefined) return;
  activeId = data.id;
  try {
    if (data.action === 'prepare') {
      try { await prepareSpeechAssets(); } catch {
        progress('expressive-load',undefined,'Модели в памяти браузера');
      }
      await getModel();
      await getDecoder();
      self.postMessage({id:data.id,ready:true});
    } else if(data.action==='prepare-clone') {
      await prepareSpeechAssets([{url:models+'speech_encoder.onnx_data',size:encoderBytes,label:'Модель клонирования'}]);
      self.postMessage({id:data.id,ready:true});
    } else if (data.action === 'clone') {
      const profile = await encodeVoice(data.audio,data.rate || sampleRate);
      self.postMessage({id:data.id,profile},[profile.buffer]);
    } else {
      const samples = await generateSpeech(data);
      self.postMessage({id:data.id,samples,rate:sampleRate},[samples.buffer]);
    }
  } catch (error) {
    self.postMessage({id:data.id,error:error.message || 'Голосовая модель не запустилась.'});
  } finally {
    activeId = undefined;
  }
};
