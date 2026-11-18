import {readAloud} from './edge-read-aloud.js';

const isolatedAssets = {
  '/': ['/studio-shell.asset','text/html; charset=utf-8'],
  '/tiktok': ['/studio-shell.asset','text/html; charset=utf-8'],
  '/index.html': ['/studio-shell.asset','text/html; charset=utf-8'],
  '/expressive-worker.js': ['/expressive-thread.asset','text/javascript; charset=utf-8'],
  '/synth.js': ['/fast-thread.asset','text/javascript; charset=utf-8'],
  '/export-mp3.js': ['/encoder-thread.asset','text/javascript; charset=utf-8']
};

const sources = new Set(['tiktok','direct']);
const events = new Set(['visit','start','ready','download']);

async function recordMetric(request,env,url) {
  if (request.method !== 'POST') return new Response(null,{status:405,headers:{Allow:'POST'}});
  if (request.headers.get('origin') !== url.origin || !request.headers.get('content-type')?.startsWith('application/json')) {
    return new Response(null,{status:403});
  }
  const reader = request.body?.getReader();
  if (!reader) return new Response(null,{status:400});
  const buffer = new Uint8Array(128);
  let size = 0;
  try {
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      if (size + value.length > buffer.length) {
        await reader.cancel();
        return new Response(null,{status:413});
      }
      buffer.set(value,size);
      size += value.length;
    }
    const record = JSON.parse(new TextDecoder().decode(buffer.subarray(0,size)));
    if (!sources.has(record.source) || !events.has(record.event)) return new Response(null,{status:400});
    if (!env.DB) return new Response(null,{status:503});
    const day = new Date().toISOString().slice(0,10);
    await env.DB.prepare(`INSERT INTO studio_metrics (day, source, event, total)
      VALUES (?, ?, ?, 1) ON CONFLICT(day, source, event) DO UPDATE SET total = total + 1`)
      .bind(day,record.source,record.event).run();
    return new Response(null,{status:204});
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) return new Response(null,{status:400});
    console.error('Could not record a studio metric.',error);
    return new Response(null,{status:503});
  }
}

const replicateApi = 'https://api.replicate.com/v1/predictions';
const json = (value,status = 200) => Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const problem = (error,status) => json({error},status);

async function boundedBody(request,limit) {
  const buffer = new Uint8Array(limit);
  const reader = request.body?.getReader();
  let size = 0;
  if (!reader) return buffer.subarray(0,0);
  try {
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      if (size+value.length>limit) {
        await reader.cancel();
        throw new RangeError('body');
      }
      buffer.set(value,size);
      size += value.length;
    }
  } finally { reader.releaseLock(); }
  return buffer.subarray(0,size);
}

function fishPayload(text,referenceText,audio) {
  const data = [];
  const encoder = new TextEncoder();
  function word(value) {
    const bytes = encoder.encode(value);
    const length = bytes.length;
    if (length<32) data.push(Uint8Array.of(0xa0+length));
    else if (length<256) data.push(Uint8Array.of(0xd9,length));
    else data.push(Uint8Array.of(0xda,length>>8,length&255));
    data.push(bytes);
  }
  const map = value => data.push(Uint8Array.of(0x80+value));
  const samples = audio.length;
  map(5);
  word('text');word(text);
  word('format');word('wav');
  word('sample_rate');data.push(Uint8Array.of(0xcd,0x5d,0xc0));
  word('normalize');data.push(Uint8Array.of(0xc3));
  word('references');data.push(Uint8Array.of(0x91));
  map(2);
  word('audio');
  data.push(Uint8Array.of(0xc6,samples>>>24,(samples>>>16)&255,(samples>>>8)&255,samples&255),audio);
  word('text');word(referenceText);
  return new Blob(data,{type:'application/msgpack'});
}

function providerError(status) {
  if (status===401 || status===403) return problem('Сервис отклонил ключ. Проверь настройки облачного движка.',status);
  if (status===402) return problem('У облачного сервиса недостаточно средств для запроса.',402);
  if (status===429) return problem('Достигнут лимит облачного сервиса. Попробуй позже.',429);
  return problem('Облачный сервис отклонил запрос или временно недоступен.',502);
}

function outputAudio(response) {
  const type = response.headers.get('content-type') || '';
  if (!response.ok) return providerError(response.status);
  if (!response.body || !/^(audio\/|application\/octet-stream)/i.test(type)) {
    return problem('Сервис не вернул звуковой файл.',502);
  }
  return new Response(response.body,{headers:{
    'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
  }});
}

function isReplicateFile(url) {
  return url.protocol==='https:' && !url.port && !url.username && !url.password &&
    (url.hostname==='replicate.delivery' || url.hostname.endsWith('.replicate.delivery'));
}

async function replicateResult(upstream,signal) {
  if (!upstream.ok) return providerError(upstream.status);
  const result = await upstream.json();
  if (result.status==='succeeded') {
    const file=Array.isArray(result.output) ? result.output.at(-1) : result.output;
    try {
      const url = new URL(file);
      if (!isReplicateFile(url)) return problem('Replicate вернул неизвестный адрес аудио.',502);
      return outputAudio(await fetch(url,{signal,redirect:'error'}));
    } catch { return problem('Не удалось открыть результат Replicate.',502); }
  }
  if (['starting','processing'].includes(result.status) && /^[a-zA-Z0-9_-]{8,80}$/.test(result.id || '')) {
    return json({predictionId:result.id},202);
  }
  return problem('Replicate завершил синтез без результата. Проверь язык и модель.',502);
}

function dataWav(bytes) {
  let characters='';
  for(let offset=0;offset<bytes.length;offset+=16384) characters+=String.fromCharCode(...bytes.subarray(offset,offset+16384));
  return 'data:audio/wav;base64,'+btoa(characters);
}

const maxReferenceBytes=44+15*16000*2;
function validCloneReference(bytes) {
  if(bytes.byteLength<=44 || bytes.byteLength%2) return false;
  const wav=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  return wav.getUint32(0)===0x52494646 && wav.getUint32(4,true)===bytes.byteLength-8 &&
    wav.getUint32(8)===0x57415645 && wav.getUint32(12)===0x666d7420 && wav.getUint32(16,true)===16 &&
    wav.getUint16(20,true)===1 && wav.getUint16(22,true)===1 && wav.getUint32(24,true)===16000 &&
    wav.getUint32(28,true)===32000 && wav.getUint16(32,true)===2 && wav.getUint16(34,true)===16 &&
    wav.getUint32(36)===0x64617461 && wav.getUint32(40,true)===bytes.byteLength-44;
}

async function proxyClone(request,url) {
  if (request.method!=='POST') return problem('Используй POST.',405);
  if (request.headers.get('origin')!==url.origin || request.headers.get('sec-fetch-site')==='cross-site') {
    return problem('Запрос доступен только со страницы студии.',403);
  }
  const auth=request.headers.get('authorization') || '';
  if (!/^Bearer [!-~]{8,350}$/.test(auth)) return problem('Добавь действующий API-ключ.',401);
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(25_000)]);
  const proxyHeaders={Authorization:auth};
  try {
    if (url.pathname==='/api/clone/replicate/status') {
      const raw=await boundedBody(request,256);
      const {predictionId}=JSON.parse(new TextDecoder().decode(raw));
      if (!/^[a-zA-Z0-9_-]{8,80}$/.test(predictionId || '')) return problem('Некорректный ID запроса.',400);
      return await replicateResult(await fetch(replicateApi+'/'+predictionId,{headers:proxyHeaders,signal,redirect:'error'}),signal);
    }
    const type = request.headers.get('content-type')||'';
    if (!type.startsWith('multipart/form-data;')) return problem('Нужен WAV в multipart-запросе.',400);
    const data = await new Response(await boundedBody(request,500_000),{headers:{'Content-Type':type}}).formData();
    const text = data.get('text');
    const refText = data.get('referenceText');
    const file = data.get('audio');
    if (typeof text!=='string' || !text.trim() || text.length>500 ||
        typeof refText!=='string' || !refText.trim() || refText.length>1800 ||
        !(file instanceof Blob))return problem('Проверь текст и WAV-образец.',400);
    if(file.size>maxReferenceBytes)return problem('Образец превышает 15 секунд в WAV 16 кГц моно.',413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if(!validCloneReference(bytes))return problem('Нужен WAV PCM16, 16 кГц, моно, до 15 секунд.',400);
    if (url.pathname==='/api/clone/fish') {
      const reply=await fetch('https://api.fish.audio/v1/tts',{
        method:'POST',headers:{...proxyHeaders,model:'s2.1-pro','Content-Type':'application/msgpack'},
        body:fishPayload(text,refText,bytes),signal,redirect:'error'
      });
      return outputAudio(reply);
    }
    const entered=data.get('version');
    if (typeof entered!=='string' || !/^[a-f0-9]{64}$/.test(entered)) {
      return problem('Проверь ID версии F5-TTS.',400);
    }
    const upstream=await fetch(replicateApi,{
      method:'POST',headers:{...proxyHeaders,'Content-Type':'application/json',Prefer:'wait=5'},
      body:JSON.stringify({version:entered,input:{ref_audio:dataWav(bytes),ref_text:refText,gen_text:text,remove_silence:false}}),
      signal,redirect:'error'
    });
    return await replicateResult(upstream,signal);
  } catch (error) {
    if (error instanceof RangeError) return problem('Запрос слишком большой.',413);
    if (error instanceof SyntaxError) return problem('Некорректный запрос.',400);
    if (signal.aborted) return problem('Облачный сервис не ответил вовремя.',504);
    return problem('Не удалось связаться с облачным сервисом.',502);
  }
}

const dmitry='ru-RU-DmitryNeural';
const svetlana='ru-RU-SvetlanaNeural';
const dariya='ru-RU-DariyaNeural';
const ava='en-US-AvaMultilingualNeural';
const brian='en-US-BrianMultilingualNeural';
const andrew='en-US-AndrewMultilingualNeural';
const emma='en-US-EmmaMultilingualNeural';
const florian='de-DE-FlorianMultilingualNeural';
const edgeVoices=new Set([dmitry,svetlana,ava,brian,andrew,emma,florian]);
const azureVoices=new Set([dmitry,svetlana,dariya]);
const femaleVoices=new Set([svetlana,dariya,ava,emma]);
function xmlEscape(value) {
  return value.replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[character]);
}

function speechMarkup(text,voice,pitch,rate,lang='ru-RU') {
  return '<speak xmlns="http://www.w3.org/2001/10/synthesis" version="1.0" xml:lang="'+lang+
    '"><voice name="'+voice+'"><prosody pitch="'+pitch+'" rate="'+rate+'" volume="+0%">'+
    xmlEscape(text)+'</prosody></voice></speak>';
}

function edgeMarkup(text,voice,pitch,rate) {
  const locale=voice.slice(0,5);
  const name='Microsoft Server Speech Text to Speech Voice ('+locale+', '+voice.slice(6)+')';
  return speechMarkup(text,name,pitch,rate,voice.startsWith('de-DE-')?'de-DE':voice.endsWith('MultilingualNeural')?'ru-RU':'en-US');
}

async function synthesizeEdge(text,voice,pitch,rate,signal) {
  const attempts=[
    {pitch,timeout:14_000},
    {pitch:'+0Hz',timeout:12_000},
    {pitch:'+0Hz',alternate:true,timeout:7_000}
  ];
  for(const attempt of attempts){
    if(signal.aborted)throw signal.reason;
    const attemptSignal=AbortSignal.any([signal,AbortSignal.timeout(attempt.timeout)]);
    try {
      const ssml=edgeMarkup(text,voice,attempt.pitch,rate);
      return await readAloud(ssml,attemptSignal,{alternate:attempt.alternate});
    } catch(error) {
      if(attempt===attempts.at(-1))throw error;
    }
  }
}

async function neuralTts(request,url) {
  if(request.method!=='POST')return problem('Используй POST.',405);
  if(request.headers.get('origin')!==url.origin || request.headers.get('sec-fetch-site')==='cross-site') {
    return problem('Запрос доступен только со страницы студии.',403);
  }
  const deadline=new AbortController();
  const signal=AbortSignal.any([request.signal,deadline.signal]);
  let timer;
  try {
    const {text,region,voice,provider='azure',pitch='+0Hz',rate='+0%'}=JSON.parse(new TextDecoder().decode(await boundedBody(request,4096)));
    const allowedVoices=provider==='edge-free' ? edgeVoices : provider==='azure' ? azureVoices : null;
    if(typeof text!=='string' || !text.trim() || text.length>500 || !allowedVoices?.has(voice) ||
       typeof pitch!=='string' || !/^[+-]\d{1,2}Hz$/.test(pitch) ||
       typeof rate!=='string' || !/^[+-]\d{1,2}%$/.test(rate)){
      return problem('Проверь текст и параметры нейроголоса.',400);
    }
    const clean=text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,' ');
    const female=femaleVoices.has(voice);
    const pitchHz=female ? Math.max(-4,Math.min(4,parseInt(pitch,10))) : parseInt(pitch,10);
    const cleanPitch=(pitchHz>=0?'+':'')+pitchHz+'Hz';
    timer=setTimeout(()=>deadline.abort(new DOMException('Synthesis timeout','TimeoutError')),provider==='edge-free' ? 35_000 : 24_000);
    if(provider==='edge-free'){
      const audio=await synthesizeEdge(clean,voice,cleanPitch,rate,signal);
      return new Response(audio,{headers:{
        'Content-Type':'audio/mpeg','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Speech-Voice':voice
      }});
    }
    const key=/^Bearer ([!-~]{8,350})$/.exec(request.headers.get('authorization')||'')?.[1];
    if(!key)return problem('Добавь ключ Azure Speech в настройках.',401);
    if(typeof region!=='string' || !/^[a-z][a-z0-9]{1,27}$/.test(region))return problem('Укажи регион Azure Speech.',400);
    return outputAudio(await fetch('https://'+region+'.tts.speech.microsoft.com/cognitiveservices/v1',{
      method:'POST',headers:{'Ocp-Apim-Subscription-Key':key,'Content-Type':'application/ssml+xml','X-Microsoft-OutputFormat':'riff-24khz-16bit-mono-pcm','User-Agent':'Golosovaya Studio'},
      body:speechMarkup(clean,voice,cleanPitch,rate),signal,redirect:'error'
    }));
  } catch (error) {
    if(error instanceof SyntaxError || error instanceof RangeError)return problem('Некорректный запрос синтеза.',400);
    const detail=String(error.message || error.name || 'unknown').split(/https?:\/\//i)[0].slice(0,160);
    console.warn('Neural speech:',detail);
    return signal.aborted ? problem('Нейродвижок не успел ответить.',504) : problem('Выбранная модель временно недоступна. Повтори озвучку.',502);
  } finally { clearTimeout(timer); }
}

export default {
  async fetch(request,env) {
    if (!env.ASSETS) return new Response('Assets unavailable',{status:503});
    const url = new URL(request.url);
    if (['/api/clone/fish','/api/clone/replicate','/api/clone/replicate/status'].includes(url.pathname)) return proxyClone(request,url);
    if (url.pathname === '/api/tts') return neuralTts(request,url);
    if (url.pathname === '/api/metric') return recordMetric(request,env,url);
    if (url.pathname === '/tiktok/') return Response.redirect(new URL('/tiktok' + url.search,url),308);
    const isolated = isolatedAssets[url.pathname];
    if (!isolated) return env.ASSETS.fetch(request);
    const [assetPath,contentType] = isolated;
    url.pathname = assetPath;
    const asset = await env.ASSETS.fetch(new Request(url,request));
    if (!asset.ok) return asset;
    const headers = new Headers(asset.headers);
    headers.set('Content-Type',contentType);
    if (contentType.startsWith('text/html')) headers.set('Permissions-Policy','microphone=(self)');
    headers.set('Cross-Origin-Opener-Policy','same-origin');
    headers.set('Cross-Origin-Embedder-Policy','credentialless');
    return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers});
  }
};
