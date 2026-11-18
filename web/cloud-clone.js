import {describeVoice,matchVoice} from './voice-match.js';
import {makeWav} from './wav.js';

const storageKey = 'golosovaya-cloud-v1';
const chatterbox = {provider:'chatterbox',url:'https://resembleai-chatterbox-multilingual-tts-v3.hf.space',endpoint:'generate_tts_audio'};
export const cloudNames = {chatterbox:'Chatterbox V3 · Hugging Face',fish:'Fish Audio',replicate:'F5-TTS / Replicate',gradio:'Gradio / Hugging Face',azure:'Microsoft Azure'};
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
  const saved = settings();
  const provider = Object.hasOwn(cloudNames,saved.provider) ? saved.provider : 'chatterbox';
  return provider==='chatterbox' ? chatterbox : {provider,...saved[provider]};
}

export function configuredCloud(provider) {
  const config = provider==='chatterbox' ? chatterbox : provider ? {provider,...settings()[provider]} : currentCloud();
  if (config.provider==='chatterbox') return config;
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
    provider.value=config.provider;
    refresh(config);
    dialog.showModal();
  };
}

const tokenHeader = config => config.key ? {Authorization:'Bearer '+config.key} : {};

async function proxy(path,config,body,signal) {
  const response=await fetch('/api/clone/'+path,{method:'POST',headers:{
    ...tokenHeader(config),
    ...(typeof body==='string'?{'Content-Type':'application/json'}:{})
  },body,signal,cache:'no-store'});
  if(response.ok)return response;
  const error=await response.json().catch(()=>({}));
  throw new Error(error.error || 'Облачный движок временно недоступен.');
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

async function gradioAudio(config,voice,text,signal,report,{expression=.5}={}) {
  const base=config.url+'/gradio_api';
  let file=null;
  if(voice.source){
    const form=new FormData();
    form.append('files',voice.source,'reference.wav');
    const [path]=await (await gradioFetch(base+'/upload',config,{method:'POST',body:form,signal})).json();
    if(typeof path!=='string' || !path)throw new Error('Gradio не принял WAV-образец.');
    file={path,orig_name:'reference.wav',meta:{_type:'gradio.FileData'}};
  }
  const endpoint=base+'/call/'+encodeURIComponent(config.endpoint);
  const inputs=config.provider==='chatterbox'
    ? [text,file,'ru',expression,0.8,0,0.5]
    : [file,voice.referenceText,text,...(config.extra || [])];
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

export async function openCloudVoice(voice,signal) {
  const {provider,pitch,rate,voice:speaker}=voice.cloud;
  const config=provider==='edge-free' ? {provider} : configuredCloud(provider);
  if (provider==='gradio' && config.url!==voice.cloud.url) {
    throw new Error('Для этого клона восстанови исходный адрес Gradio в настройках.');
  }
  if(provider==='edge-free' || provider==='azure'){
    let backupSource;
    const synthesize=async (text,report)=>{
      if(!synthesize.fallback){
        report((provider==='edge-free'?'Edge Read Aloud':'Microsoft Azure')+' синтезирует речь…');
        const response=await fetch('/api/tts',{method:'POST',headers:{
          ...tokenHeader(config),'Content-Type':'application/json'
        },body:JSON.stringify({text,region:config.region,voice:speaker,provider,pitch,rate}),signal});
        if(response.ok) return decodeAudio(await bytesLimited(response,16*1024*1024),24000);
        const {error}=await response.json().catch(()=>({}));
        if(provider!=='edge-free' || response.status<500)throw new Error(error || 'Нейродвижок не вернул аудио.');
        synthesize.fallback=true;
      }
      report('Edge недоступен. Пробуем Chatterbox…');
      if(!backupSource){
        const preset={
          'ru-RU-DmitryNeural':'conversational',
          'ru-RU-SvetlanaNeural':'narrator',
          'ru-RU-DariyaNeural':'studio'
        }[speaker];
        const demo=await fetch('./demos/'+preset+'.mp3',{signal});
        if(!demo.ok)throw new Error('Не удалось загрузить образец резервного голоса.');
        const reference=await decodeAudio(await bytesLimited(demo,4*1024*1024),24000);
        const samples=Int16Array.from(reference.slice(0,24000*12),value=>Math.round(Math.max(-1,Math.min(1,value))*32767));
        backupSource=makeWav({samples,rate:24000});
      }
      const expression=0.5+(parseInt(rate,10)||0)*.012;
      const response=await gradioAudio(chatterbox,{source:backupSource},text,signal,report,{expression});
      const wave=await decodeAudio(await bytesLimited(response,16*1024*1024),24000);
      const {f0}=describeVoice(wave,24000);
      return f0 ? matchVoice(wave,24000,{f0:f0+(parseInt(pitch,10)||0)}) : wave;
    };
    return synthesize;
  }
  let reference=voice.source;
  if(config.provider==='replicate'){
    const pcm=await decodeAudio(await reference.arrayBuffer(),16000);
    signal.throwIfAborted();
    reference=makeWav({samples:Int16Array.from(pcm,value=>Math.round(value*32767)),rate:16000});
  }
  return async (text,report) => {
    signal.throwIfAborted();
    report('Отправляем очищенный образец и сценарий в '+cloudNames[config.provider]+'…');
    let response;
    if(config.provider==='gradio' || config.provider==='chatterbox') response=await gradioAudio(config,voice,text,signal,report);
    else {
      const form=new FormData();
      form.append('audio',reference,'reference.wav');
      form.append('text',text);
      form.append('referenceText',voice.referenceText);
      if(config.version) form.append('version',config.version);
      response=config.provider==='fish' ? await proxy('fish',config,form,signal)
        : await replicateAudio(config,form,signal,report);
    }
    report('Собираем WAV от облачного движка…');
    return decodeAudio(await bytesLimited(response,16*1024*1024),24000);
  };
}
