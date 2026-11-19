import {accountState,refreshAccount} from './account.js';
import {makeWav} from './wav.js';
import {maxSeconds,referenceRate} from './voice-sample.js';

const storageKey = 'golosovaya-cloud-v1';
const chatterbox = {provider:'chatterbox',url:'https://resembleai-chatterbox-multilingual-tts-v3.hf.space',endpoint:'generate_tts_audio'};
export const cloudNames = {hosted:'Голосовая · Студийный HD',chatterbox:'Chatterbox V3 · Hugging Face',fish:'Fish Audio',replicate:'F5-TTS / Replicate',gradio:'Gradio / Hugging Face',azure:'Microsoft Azure'};
const get = id => document.getElementById(id);

function settings() {
  try { return JSON.parse(localStorage.getItem(storageKey)) || {}; }
  catch { return {}; }
}

function spaceAddress(value) {
  const url = new URL(value.trim());
  if (url.protocol!=='https:' || url.username || url.password || url.search || url.hash) throw new Error('Введи HTTPS-адрес приложения Gradio.');
  const space = /^\/spaces\/([a-z0-9_-]+)\/([a-z0-9_-]+)\/?$/i.exec(url.pathname);
  if (url.hostname==='huggingface.co' && space) return ('https://'+space[1]+'-'+space[2]+'.hf.space').toLowerCase().replaceAll('_','-');
  if (url.hostname==='huggingface.co') throw new Error('Укажи ссылку на конкретный Space или его адрес .hf.space.');
  return url.href.replace(/\/+$/,'');
}

export function currentCloud() {
  if(accountState().hdReady&&accountState().user&&accountState().user.plan!=='free')return {provider:'hosted'};
  const saved = settings();
  const provider = Object.hasOwn(cloudNames,saved.provider) ? saved.provider : 'chatterbox';
  return provider==='chatterbox' ? chatterbox : {provider,...saved[provider]};
}

export function configuredCloud(provider) {
  const config = provider==='chatterbox' ? chatterbox : provider ? {provider,...settings()[provider]} : currentCloud();
  if (config.provider==='chatterbox'||config.provider==='hosted') return config;
  if (config.provider==='gradio') {
    if (!config.url || !config.endpoint) throw new Error('Укажи адрес и метод Gradio в настройках облака.');
  } else if (!config.key) throw new Error('Добавь API-ключ в настройках облака.');
  if (config.provider==='replicate' && !config.version) throw new Error('Укажи ID русскоязычной версии F5-TTS в настройках.');
  if (config.provider==='azure' && !config.region) throw new Error('Укажи регион ресурса Azure Speech.');

  return config;
}

export function initializeCloudSettings(onSave) {
  const dialog = get('cloud-dialog');
  const form = get('cloud-form');
  const provider = get('cloud-provider');
  const key = get('cloud-key');
  const status = get('cloud-status');
  function refresh(config) {
    key.value = config.key || '';
    get('cloud-key-field').hidden=provider.value==='chatterbox';
    get('cloud-chatterbox-settings').hidden=provider.value!=='chatterbox';
    get('cloud-url').value = config.url || '';
    get('cloud-endpoint').value = config.endpoint || 'basic_tts';
    get('cloud-extra').value = config.extra?.length ? JSON.stringify(config.extra) : '';
    get('cloud-version').value = config.version || '';
    get('cloud-region').value = config.region || '';
    get('cloud-azure-settings').hidden = provider.value!=='azure';
    get('cloud-gradio-settings').hidden = provider.value!=='gradio';
    get('cloud-replicate-settings').hidden = provider.value!=='replicate';
    status.textContent = '';
  }
  provider.addEventListener('change',() => refresh(settings()[provider.value] || {}));
  form.addEventListener('submit',event => {
    event.preventDefault();
    try {
      const mode=provider.value;
      const token=key.value.trim();
      if (token && !/^[!-~]{8,350}$/.test(token)) throw new Error('Проверь формат API-ключа.');
      const config={key:token};
      if(mode==='gradio'){
        config.url=spaceAddress(get('cloud-url').value);
        config.endpoint=get('cloud-endpoint').value.trim().replace(/^\/+/, '');
        if(!/^[\w-]{1,80}$/.test(config.endpoint)) throw new Error('Укажи имя метода из View API в Gradio.');
        const raw=get('cloud-extra').value.trim();
        config.extra=raw ? JSON.parse(raw) : [];
        if(!Array.isArray(config.extra) || config.extra.length>16) throw new Error('Дополнительные параметры должны быть массивом JSON.');
      }
      if(mode==='azure'){
        config.region=get('cloud-region').value.trim().toLowerCase();
        if(!/^[a-z][a-z0-9]{1,27}$/.test(config.region)) throw new Error('Укажи регион Azure Speech, например westeurope.');
      }
      if(mode==='replicate'){
        config.version=get('cloud-version').value.trim().toLowerCase();
        if(!/^[a-f0-9]{64}$/.test(config.version)) throw new Error('Укажи 64-символьный ID версии Replicate.');
      }
      const saved=settings();
      localStorage.setItem(storageKey,JSON.stringify({...saved,provider:mode,[mode]:config}));
      dialog.close();
      onSave();
    } catch(error) {
      status.textContent = error instanceof SyntaxError ? 'Проверь синтаксис JSON.' : error.message;
    }
  });
  return () => {
    if(dialog.open) return;
    const config=currentCloud();
    provider.value=config.provider==='hosted'?'fish':config.provider;
    refresh(config.provider==='hosted'?{}:config);
    dialog.showModal();
  };
}

const tokenHeader = config => config.key ? {Authorization:'Bearer '+config.key} : {};

async function proxy(path,config,body,signal,tracking={}) {
  const response=await fetch('/api/clone/'+path,{method:'POST',headers:{
    ...tokenHeader(config),'X-Generation-Id':tracking.key||crypto.randomUUID(),...(tracking.jobId?{'X-Job-Id':tracking.jobId}:{}),...(tracking.ownerId?{'X-Account-Id':tracking.ownerId}:{}),
    ...(typeof body==='string'?{'Content-Type':'application/json'}:{})
  },body,signal,cache:'no-store'});
  if(response.ok)return response;
  const error=await response.json().catch(()=>({}));
  throw Object.assign(new Error(error.error || 'Облачный движок временно недоступен.'),{status:response.status});
}

async function decodeAudio(bytes,rate) {
  const decoder=new OfflineAudioContext(1,1,rate);
  const decoded=await decoder.decodeAudioData(bytes);
  if(decoded.numberOfChannels===1) return decoded.getChannelData(0);
  const mono=new Float32Array(decoded.length);
  for(let channel=0;channel<decoded.numberOfChannels;channel++){
    const samples=decoded.getChannelData(channel);
    for(let i=0;i<mono.length;i++) mono[i]+=samples[i]/decoded.numberOfChannels;
  }
  return mono;
}

async function compactReference(source,signal) {
  if(!source?.size)throw new Error('Загрузи образец для облачного клона.');
  const header=new DataView(await source.slice(0,44).arrayBuffer());
  signal.throwIfAborted();
  if(header.byteLength===44 && source.size<=44+2*referenceRate*maxSeconds &&
     header.getUint32(0)===0x52494646 && header.getUint32(8)===0x57415645 &&
     header.getUint32(12)===0x666d7420 && header.getUint16(20,true)===1 &&
     header.getUint16(22,true)===1 && header.getUint32(24,true)===referenceRate &&
     header.getUint16(34,true)===16 && header.getUint32(36)===0x64617461 &&
     header.getUint32(40,true)===source.size-44) return source;
  const pcm=await decodeAudio(await source.arrayBuffer(),referenceRate);
  signal.throwIfAborted();
  const samples=Int16Array.from(pcm.subarray(0,referenceRate*maxSeconds),value=>
    Math.round(Math.max(-1,Math.min(1,value))*32767));
  return makeWav({samples,rate:referenceRate});
}

async function bytesLimited(response,limit) {
  const reader=response.body?.getReader();
  if(!reader)throw new Error('Облачный сервис вернул пустую дорожку.');
  let total=0;
  const chunks=[];
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      total+=value.length;
      if(total>limit){
        await reader.cancel();
        throw new Error('Облачный сервис вернул слишком большой файл.');
      }
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  return new Blob(chunks).arrayBuffer();
}

function delay(ms,signal) {
  return new Promise((resolve,reject)=>{
    if(signal.aborted){reject(signal.reason);return;}
    const abort=()=>{clearTimeout(timer);reject(signal.reason);};
    const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);
    signal.addEventListener('abort',abort,{once:true});
  });
}

async function replicateAudio(config,form,signal,report) {
  let response=await proxy('replicate',config,form,signal);
  while(response.status===202){
    const {predictionId}=await response.json();
    report('F5-TTS прогревается или синтезирует речь…');
    await delay(2400,signal);
    response=await proxy('replicate/status',config,JSON.stringify({predictionId}),signal);
  }
  return response;
}

async function gradioFetch(url,config,options) {
  let response;
  try {
    response=await fetch(url,{...options,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',headers:{
      ...tokenHeader(config),...options.headers
    }});
  } catch (error) {
    if(options.signal?.aborted) throw options.signal.reason;
    throw new Error('Не удалось открыть Gradio. Проверь адрес, соединение и разрешение CORS.');
  }
  if(response.status===429)throw new Error('Квота Hugging Face закончилась. Попробуй позже.');
  if(!response.ok)throw new Error('Gradio отклонил запрос. Проверь доступ, CORS и метод в View API.');
  return response;
}

async function uploadGradioReference(config,reference,signal) {
  const form=new FormData();
  form.append('files',reference,'reference.wav');
  const [path]=await (await gradioFetch(config.url+'/gradio_api/upload',config,{method:'POST',body:form,signal})).json();
  if(typeof path!=='string' || !path)throw new Error('Gradio не принял WAV-образец.');
  return {path,orig_name:'reference.wav',meta:{_type:'gradio.FileData'}};
}

async function gradioAudio(config,file,referenceText,text,signal,report) {
  const base=config.url+'/gradio_api';
  const endpoint=base+'/call/'+encodeURIComponent(config.endpoint);
  const inputs=config.provider==='chatterbox'
    ? [text,file,'ru',0.5,0.8,0,0.5]
    : [file,referenceText,text,...(config.extra || [])];
  const {event_id:id}=await (await gradioFetch(endpoint,config,{
    method:'POST',headers:{'Content-Type':'application/json'},signal,
    body:JSON.stringify({data:inputs})
  })).json();
  if(typeof id!=='string' || !id)throw new Error('Gradio не вернул ID синтеза.');
  report('Gradio синтезирует речь…');
  const stream=await gradioFetch(endpoint+'/'+encodeURIComponent(id),config,{signal});
  const events=new TextDecoder().decode(await bytesLimited(stream,96*1024));
  const complete=events.split(/\r?\n\r?\n/).find(event=>/^event: complete/m.test(event));
  if(!complete && /quota|ZeroGPU|GPU allocation/i.test(events)) throw new Error('Бесплатная квота Hugging Face сейчас недоступна. Попробуй позже.');
  if(!complete)throw new Error('Gradio завершил запрос без аудио. Проверь входные параметры метода.');
  const result=JSON.parse(complete.split(/\r?\n/).filter(line=>line.startsWith('data:')).map(line=>line.slice(5)).join('\n'));
  const output=result.find(item=>item && typeof item==='object' && (item.url || item.path));
  if(!output)throw new Error('Выбранный метод Gradio должен вернуть аудиофайл.');
  const url=new URL(output.url || base+'/file='+encodeURI(output.path),config.url);
  if(url.origin!==new URL(config.url).origin)throw new Error('Gradio вернул файл с другого адреса.');
  return gradioFetch(url.href,config,{signal});
}

export async function openCloudVoice(voice,signal,{demo=false,demoGenre='classic',generationBatch,jobId,ownerId=accountState().user?.id||'guest'}={}) {
  const {provider,pitch,rate,voice:speaker}=voice.cloud;
  const config=provider==='edge-free' ? {provider} : provider==='hosted'?{provider}:configuredCloud(provider);
  if (provider==='gradio' && config.url!==voice.cloud.url) {
    throw new Error('Для этого клона восстанови исходный адрес Gradio в настройках.');
  }
  if(provider==='edge-free' || provider==='azure') return async (text,report)=>{
    report((provider==='edge-free'?'Edge Read Aloud':'Microsoft Azure')+' синтезирует речь…');
    const payload=JSON.stringify({text,region:config.region,voice:speaker,provider,pitch,rate});
    const generationId=generationBatch?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(generationBatch+payload))),b=>b.toString(16).padStart(2,'0')).join(''):crypto.randomUUID();
    const response=demo ? await fetch('/api/demo?voice='+encodeURIComponent(voice.id)+'&genre='+encodeURIComponent(demoGenre),{signal}) : await fetch('/api/tts',{method:'POST',headers:{
      ...tokenHeader(config),'Content-Type':'application/json','X-Generation-Id':generationId,'X-Account-Id':ownerId,...(jobId?{'X-Job-Id':jobId,'X-Segment-Id':generationId}:{})
    },body:payload,signal});
    if(!response.ok){
      const {error}=await response.json().catch(()=>({}));
      throw new Error(error || 'Выбранная модель не вернула аудио.');
    }
    refreshAccount().catch(()=>{});
    const model=response.headers.get('X-Speech-Voice');
    if(model && model!==speaker)throw new Error('Нейродвижок вернул другую модель. Повтори озвучку.');
    return decodeAudio(await bytesLimited(response,16*1024*1024),24000);
  };
  const reference=await compactReference(voice.source,signal);
  let gradioFile;
  return async (text,report) => {
    signal.throwIfAborted();
    report('Отправляем очищенный образец и сценарий в '+cloudNames[config.provider]+'…');
    let response;
    if(config.provider==='gradio' || config.provider==='chatterbox'){
      gradioFile ||= await uploadGradioReference(config,reference,signal);
      response=await gradioAudio(config,gradioFile,voice.referenceText,text,signal,report);
    } else {
      const form=new FormData();
      form.append('audio',reference,'reference.wav');
      form.append('text',text);
      form.append('referenceText',voice.referenceText);
      if(config.version) form.append('version',config.version);
      response=config.provider==='hosted' ? await proxy('hosted-fish',config,form,signal,{jobId,ownerId,key:generationBatch?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(generationBatch+voice.id+text+voice.referenceText))),b=>b.toString(16).padStart(2,'0')).join(''):crypto.randomUUID()}) : config.provider==='fish' ? await proxy('fish',config,form,signal)
        : await replicateAudio(config,form,signal,report);
    }
    refreshAccount().catch(()=>{});
    report('Собираем WAV от облачного движка…');
    return decodeAudio(await bytesLimited(response,16*1024*1024),24000);
  };
}
