import {fishModel} from './fish-models.js';
import {referenceChannel} from './clone-audio.js';
import {publicSpaces,cloudError,gradioError,buildGradioInputs,readGradioEvents,gradioFileResult,cloudLimitMs} from './gradio-client.js';
import {accountState,refreshAccount} from './account.js';
import {makeWav} from './wav.js';
import {maxSeconds,referenceRate} from './voice-sample.js';
import {openZonosVoice,zonosAvailable,zonosDownload} from './zonos3-browser.js';

const storageKey = 'golosovaya-cloud-v1';
const selectedSpace=()=>({...publicSpaces.find(space=>space.id===settings().chatterbox?.preset)||publicSpaces[0],key:settings().chatterbox?.key||'',pool:Boolean(settings().chatterbox?.pool)});
const qwenSpace=()=>({...publicSpaces.find(space=>space.id==='qwen-official'),key:settings().qwen?.key||'',pool:false});
export const cloudNames = {zonos3:'На устройстве · ZONOS3-Mini',own:'Собственная модель · Qwen3-TTS',qwen:'Qwen3-TTS · бесплатный ZeroGPU',hosted:'Голосовая · Студийный HD',chatterbox:'Chatterbox V3 · Hugging Face',fish:'Fish Audio',replicate:'F5-TTS / Replicate',gradio:'Gradio / Hugging Face',azure:'Microsoft Azure'};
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
  if(!saved.provider&&accountState().ownCloneReady)return {provider:'own'};
  if(!saved.provider&&accountState().hdReady&&accountState().user&&accountState().user.plan!=='free')return {provider:'hosted'};
  const provider = Object.hasOwn(cloudNames,saved.provider) ? saved.provider : 'qwen';
  return provider==='chatterbox' ? {...selectedSpace()} : provider==='qwen'?qwenSpace():{provider,...saved[provider]};
}

export function configuredCloud(provider) {
  const config = provider==='chatterbox' ? {...selectedSpace()} : provider==='qwen'?qwenSpace():provider ? {provider,...settings()[provider]} : currentCloud();
  if (['qwen','chatterbox','hosted','zonos3'].includes(config.provider)) return config;
  if (config.provider==='own') {
    if(!accountState().ownCloneReady)throw new Error('Собственная модель ещё не запущена на сервере студии.');
    return config;
  }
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
    get('cloud-own-option').disabled=!accountState().ownCloneReady;
    get('cloud-zonos-mode').value=config.mode==='reference'?'reference':'embedding';
    get('cloud-zonos-settings').hidden=provider.value!=='zonos3';
    get('cloud-zonos-preset').disabled=!zonosAvailable();
    get('cloud-provider-note').textContent=provider.value==='zonos3'?'Без API-ключа: звук и образец обрабатываются на твоём устройстве. Скачивание модели начинается только после нажатия «Озвучить».':provider.value==='own'?'Собственный сервер студии не использует ключи внешнего TTS-провайдера.':provider.value==='qwen'?'Бесплатный официальный демо-сервер Qwen. Образец отправляется Hugging Face, действует очередь ZeroGPU и дневная квота. Ключ не нужен.':'Ключ хранится в этом браузере. При озвучке провайдер может списать средства с твоего аккаунта.';
    key.value = config.key || '';
    get('cloud-allow-pool').checked=Boolean(config.pool);
    get('cloud-fish-settings').hidden=provider.value!=='fish';get('cloud-fish-model').value=fishModel(config.model);
    get('cloud-space-preset').value=config.id||settings().chatterbox?.preset||publicSpaces[0].id;
    get('cloud-input-mode').value=config.inputMode||'auto';
    get('cloud-key-field').hidden=['own','zonos3'].includes(provider.value);get('cloud-key-label').textContent=['chatterbox','qwen'].includes(provider.value)?'Токен Hugging Face (необязательно)':'API-ключ';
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
  for(const button of document.querySelectorAll('[data-cloud-preset]'))button.addEventListener('click',()=>{const value=button.dataset.cloudPreset;provider.value=['fish','replicate','zonos3'].includes(value)?value:value==='qwen-official'?'qwen':'chatterbox';refresh(settings()[provider.value]||{});if(provider.value==='chatterbox')get('cloud-space-preset').value=value;});
  get('cloud-check').addEventListener('click',async()=>{const button=get('cloud-check');button.disabled=true;status.textContent='Проверяем сохранённые настройки…';try{status.textContent=(await checkCloudAvailability()).message;}catch(error){status.textContent=error.message;}finally{button.disabled=false;}});
  provider.addEventListener('change',() => refresh(settings()[provider.value] || {}));
  form.addEventListener('submit',event => {
    event.preventDefault();
    try {
      const mode=provider.value;
      const token=key.value.trim();
      if (token && !/^[!-~]{8,350}$/.test(token)) throw new Error('Проверь формат API-ключа.');
      const config={key:token};if(mode==='fish')config.model=fishModel(get('cloud-fish-model').value);
      if(mode==='zonos3'){if(!zonosAvailable())throw new Error('На этом устройстве WebGPU недоступен.');config.mode=get('cloud-zonos-mode').value;}
      if(mode==='chatterbox'){config.preset=get('cloud-space-preset').value;config.pool=get('cloud-allow-pool').checked;}
      if(mode==='gradio'){
        config.url=spaceAddress(get('cloud-url').value);
        config.endpoint=get('cloud-endpoint').value.trim().replace(/^\/+/, '');
        if(!/^[\w-]{1,80}$/.test(config.endpoint)) throw new Error('Укажи имя метода из View API в Gradio.');
        const raw=get('cloud-extra').value.trim();
        config.extra=raw ? JSON.parse(raw) : [];
        config.inputMode=get('cloud-input-mode').value;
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
  throw Object.assign(new Error(error.error || 'Облачный движок временно недоступен.'),{status:response.status,code:error.code,retryAfter:Number(error.retryAfter||response.headers.get('retry-after'))||0});
}

async function decodeAudio(bytes,rate) {
  const decoder=new OfflineAudioContext(1,1,rate);
  const decoded=await decoder.decodeAudioData(bytes);
  return referenceChannel(Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i))).wave;
}

export async function compactReference(source,signal) {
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

export async function bytesLimited(response,limit) {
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
        reader.cancel().catch(()=>{});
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
 let response;try{response=await fetch(url,{...options,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',headers:{...tokenHeader(config),...options.headers}});}catch(error){if(options.signal?.aborted)throw options.signal.reason;throw cloudError('Соединение с Gradio оборвалось. Проверь сеть, адрес Space и CORS.',{retryable:true});}
 if(!response.ok){let reason='HTTP '+response.status;try{const raw=new TextDecoder().decode(await bytesLimited(response,65536));const parsed=JSON.parse(raw);reason=parsed.error||parsed.detail||parsed.message||raw;}catch{}if(response.status===429)reason='ZeroGPU quota: '+reason;const error=gradioError(reason);error.status=response.status;if([502,503,504].includes(response.status)&&! /queue|quota|zerogpu|overload/i.test(error.message))error.retryable=true;throw error;}return response;
}
const schemaCache=new Map();
async function gradioSchema(config,signal){const key=config.url+'#'+config.endpoint;if(schemaCache.has(key))return schemaCache.get(key);const response=await gradioFetch(config.url+'/gradio_api/info',config,{signal});const info=JSON.parse(new TextDecoder().decode(await bytesLimited(response,512*1024)));const method=info.named_endpoints?.['/'+config.endpoint];if(!method?.parameters)throw cloudError('Space не публикует метод «'+config.endpoint+'». Проверь View API.');schemaCache.set(key,method.parameters);return method.parameters;}

async function uploadGradioReference(config,reference,signal) {
  const form=new FormData();
  form.append('files',reference,'reference.wav');
  const [path]=await (await gradioFetch(config.url+'/gradio_api/upload',config,{method:'POST',body:form,signal})).json();
  if(typeof path!=='string' || !path)throw new Error('Gradio не принял WAV-образец.');
  return {path,orig_name:'reference.wav',meta:{_type:'gradio.FileData'}};
}

export async function gradioAudio(config,reference,referenceText,text,signal,report) {
 const base=config.url+'/gradio_api',endpoint=base+'/call/'+encodeURIComponent(config.endpoint);
 const manual=config.provider==='gradio'&&config.inputMode==='manual';
 let id,outputUrl,file;
 for(let attempt=0;attempt<2;attempt++){
  try{
   signal.throwIfAborted();file ||= await uploadGradioReference(config,reference,signal);
   const inputs=buildGradioInputs(manual?null:await gradioSchema(config,signal),{file,referenceText,text,extra:config.extra||[],manual,similarity:true});
   if(!id){const response=await gradioFetch(endpoint,config,{method:'POST',headers:{'Content-Type':'application/json'},signal,body:JSON.stringify({data:inputs})});const value=await response.json();id=value.event_id;if(typeof id!=='string'||! /^[a-zA-Z0-9_-]{1,100}$/.test(id))throw cloudError('Gradio не вернул ID задания.',{retryable:true});}
   if(!outputUrl){report('Ожидаем очередь GPU / синтез речи · до 90 секунд…');const stream=await gradioFetch(endpoint+'/'+encodeURIComponent(id),config,{signal});const result=await readGradioEvents(stream,{signal,report});const output=gradioFileResult(result);if(!output){id=undefined;throw cloudError('Gradio вернул пустой результат без аудиофайла.',{retryable:true});}const url=new URL(output.url||base+'/file='+encodeURI(output.path),config.url);if(url.origin!==new URL(config.url).origin)throw cloudError('Gradio вернул аудио с другого адреса. Проверь конфигурацию Space.');outputUrl=url.href;}
   const response=await gradioFetch(outputUrl,config,{signal});const bytes=await bytesLimited(response,16*1024*1024);if(bytes.byteLength<44){outputUrl=undefined;id=undefined;throw cloudError('Gradio вернул пустой аудиофайл.',{retryable:true});}return new Response(bytes,{headers:{'Content-Type':response.headers.get('content-type')||'audio/wav'}});
  }catch(error){signal.throwIfAborted();if(error.newJob)id=outputUrl=undefined;if(attempt||!error.retryable)throw error;report('Связь с Gradio прервалась. Один повтор через 2 секунды…');await delay(2000,signal);}
 }
}

export async function openCloudVoice(voice,signal,{demo=false,demoGenre='classic',generationBatch,jobId,ownerId=accountState().user?.id||'guest'}={}) {
  if(voice.publicId){return async(text,report)=>{if(!accountState().user)throw new Error('Войди в бесплатный аккаунт, чтобы озвучить публичным голосом.');const preferred=currentCloud(),byok=preferred.provider==='fish'&&preferred.key,provider=byok?'fish':preferred.provider==='chatterbox'?'chatterbox':accountState().hdReady&&accountState().user.plan!=='free'?'hosted':'qwen';report('Клонируем публичный голос через '+(cloudNames[provider]||provider)+' · ожидание до 90 секунд…');const payload=JSON.stringify({text,...(byok?{model:fishModel(preferred.model)}:{}),provider});const id=generationBatch?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(generationBatch+voice.publicId+text+provider))),b=>b.toString(16).padStart(2,'0')).join(''):crypto.randomUUID();const response=await fetch('/api/public-voices/'+encodeURIComponent(voice.publicId)+'/tts',{method:'POST',headers:{'Content-Type':'application/json','X-Account-Id':ownerId,'X-Generation-Id':id,...(byok?tokenHeader(preferred):{})},body:payload,signal,cache:'no-store'});if(!response.ok){const value=await response.json().catch(()=>({}));throw new Error(value.error||'Публичный голос временно недоступен.');}refreshAccount().catch(()=>{});return decodeAudio(await bytesLimited(response,16*1024*1024),24000);};}
  const {pitch,rate,voice:speaker}=voice.cloud;let provider=voice.cloud.provider;const preference=currentCloud();if(voice.custom&&['zonos3','own','qwen','chatterbox','gradio','fish','replicate','hosted'].includes(preference.provider))provider=preference.provider;
  const config=provider==='edge-free' ? {provider} : provider==='hosted'?{provider}:configuredCloud(provider);
  // Switching a provider is explicit in cloud settings; no hidden cross-provider fallback.
  if(provider==='chatterbox'&&voice.cloud.preset&&!settings().provider)Object.assign(config,publicSpaces.find(space=>space.id===voice.cloud.preset)||{});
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
  if(provider==='fish'&&voice.fishReference?.id)return async(text,report)=>{report('Fish Audio · '+fishModel(config.model)+' · сохранённый голосовой профиль…');const response=await proxy('fish/reference',config,JSON.stringify({referenceId:voice.fishReference.id,text,model:fishModel(config.model)}),signal);return decodeAudio(await bytesLimited(response,16*1024*1024),24000);};
  const reference=await compactReference(voice.source,signal);
  if(config.provider==='zonos3')return openZonosVoice(voice,reference,signal,{mode:config.mode});
  return async (text,report) => {
    signal.throwIfAborted();
    report('Отправляем образец и сценарий в '+cloudNames[config.provider]+'…');
    let response;
    if(['chatterbox','qwen'].includes(config.provider)){
      const form=new FormData();form.append('audio',reference,'reference.wav');form.append('referenceText',voice.referenceText||'');form.append('text',text);form.append('preset',config.id||'chatterbox-v3');if(config.pool)form.append('allowPool','yes');if(config.key)form.append('hfToken',config.key);
      response=await proxy('gradio',{},form,signal,{jobId,ownerId,key:generationBatch?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(generationBatch+voice.id+text+voice.referenceText))),b=>b.toString(16).padStart(2,'0')).join(''):crypto.randomUUID()});
    }else if(config.provider==='gradio'){
      response=await gradioAudio(config,reference,voice.referenceText,text,signal,report);
    } else {
      const form=new FormData();
      form.append('audio',reference,'reference.wav');
      form.append('text',text);
      form.append('referenceText',voice.referenceText);
      if(config.version) form.append('version',config.version);if(config.provider==='fish')form.append('fishModel',fishModel(config.model));
      response=['hosted','own'].includes(config.provider) ? await proxy(config.provider==='own'?'own':'hosted-fish',config,form,signal,{jobId,ownerId,key:generationBatch?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(generationBatch+voice.id+text+voice.referenceText))),b=>b.toString(16).padStart(2,'0')).join(''):crypto.randomUUID()}) : config.provider==='fish' ? await proxy('fish',config,form,signal)
        : await replicateAudio(config,form,signal,report);
    }
    refreshAccount().catch(()=>{});
    report('Собираем WAV от облачного движка…');
    const pcm=await decodeAudio(await bytesLimited(response,16*1024*1024),24000);if(!pcm.length)throw cloudError('Облачный сервис вернул пустую звуковую дорожку.');return pcm;
  };
}

export async function createFishProfile(voice,referenceText,signal){
 const config=configuredCloud('fish');const reference=await compactReference(voice.source,signal);
 const form=new FormData();form.append('audio',reference,'reference.wav');form.append('referenceText',referenceText);form.append('title',voice.title);form.append('consent','fish-private-profile-v1');
 const response=await proxy('fish/profile',config,form,signal);return response.json();
}

export function voiceAvailability(voice){
 if(!voice)return {label:'Выбери голос',detail:'',ready:false};
 if(voice.publicId)return {label:'Публичный клон · русский',detail:'Вход нужен для озвучки. Рейтинг учитывает успешные генерации разных аккаунтов; доступность зависит от облачного сервера.',ready:Boolean(accountState().user)};
 if(!voice.cloud)return {label:'Локально · экспериментально',detail:'Работает на устройстве. Модель около 592 МБ; на телефоне возможна нехватка памяти.',ready:true};
 let provider=voice.custom?currentCloud().provider:voice.cloud.provider;
 if(provider==='hosted'&&(!accountState().hdReady||!accountState().user||accountState().user.plan==='free'))return {label:'Студийный HD',detail:'Нужен подключённый HD-движок и тариф Автор или Pro.',ready:false};
 if(provider==='own'&&!accountState().ownCloneReady)return {label:'Собственная модель',detail:'Сервер модели ещё не подключён.',ready:false};
 if(provider==='zonos3')return {label:'На устройстве · ZONOS3-Mini',detail:zonosAvailable()?`Без ключа и без отправки образца на сервер. Первая загрузка ${zonosDownload(settings().zonos3?.mode)}; понадобится свободная память и Wi-Fi.`:'WebGPU на этом устройстве недоступен.',ready:zonosAvailable()};
 if(provider==='edge-free')return {label:'Облако · Edge',detail:'Нужен интернет. Ключ не требуется; доступность внешнего сервиса не гарантируется.',ready:true};
 try{configuredCloud(provider);return {label:cloudNames[provider]||provider,detail:provider==='own'?'Русская модель на сервере студии. Нужна точная расшифровка записи; образец не передаётся внешним TTS-сервисам.':['gradio','chatterbox','qwen'].includes(provider)?'Образец отправляется выбранному Space. Есть очередь GPU и дневная квота; нужен точный текст записи.':'Образец отправляется провайдеру. Применяется его тариф.',ready:provider!=='hosted'||accountState().hdReady};}
 catch(error){return {label:cloudNames[provider]||provider,detail:error.message,ready:false};}
}
export async function checkCloudAvailability(config=currentCloud(),signal){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(new Error('Сервер не ответил за 8 секунд.')),8000);
 const abort=()=>controller.abort(signal.reason);signal?.addEventListener('abort',abort,{once:true});
 try{signal?.throwIfAborted();
  if(['chatterbox','qwen','gradio'].includes(config.provider)){
   if(config.provider==='gradio')config={...config,url:spaceAddress(config.url)};
   schemaCache.delete(config.url+'#'+config.endpoint);const parameters=await gradioSchema(config,controller.signal);
   if(config.inputMode!=='manual')buildGradioInputs(parameters,{text:'Проверка',referenceText:'Проверка',file:{path:'reference.wav',meta:{_type:'gradio.FileData'}}});
   return {ready:true,message:'Сервер доступен, параметры клонирования проверены. Свободный GPU и очередь станут известны при озвучке.',checkedAt:Date.now()};
  }
  if(config.provider==='hosted'){if(!accountState().hdReady)throw new Error('HD-провайдер студии ещё не подключён.');return {ready:true,message:'HD-провайдер подключён. Доступность генерации проверяется при запросе.'};}
  if(config.provider==='own'){configuredCloud('own');return {ready:true,message:'Собственный движок настроен. Готовность модели проверится при синтезе.'};}
  if(config.provider==='zonos3'){if(!zonosAvailable())throw new Error('На этом устройстве WebGPU недоступен.');const adapter=await navigator.gpu.requestAdapter();if(!adapter)throw new Error('Не удалось получить GPU для локальной модели.');return {ready:true,message:`WebGPU доступен. Первая загрузка ${zonosDownload(config.mode)}; сама модель проверится при запуске.`};}
  configuredCloud(config.provider);return {ready:true,message:'Обязательные настройки заполнены. Ключ и баланс провайдер проверит при синтезе; платный пробный запрос не отправлен.'};
 }catch(error){if(controller.signal.aborted)throw controller.signal.reason;throw error;}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
