// Zyphra ZONOS3-Mini, running in this tab's WebGPU workers. No inference API.
// The model is fetched from the publisher's pinned public weight repository.
import {referenceChannel} from './clone-audio.js';

const modelBase='https://huggingface.co/Zyphra/ZONOS3-Mini/resolve/2921b8821772b0bd10a04456863d21abf9d2f283/web/';
const sessionId=crypto.randomUUID().replaceAll('-','');
const speakerCache=new WeakMap();
let modulePromise,readyPromise,progressListener,fatalError,fatalReject;

export const zonosAvailable=()=>Boolean(navigator.gpu);
export const zonosDownload=mode=>mode==='reference'?'около 3,8 ГБ':'около 1 ГБ';

async function engine(report){
  if(!zonosAvailable())throw new Error('На этом устройстве WebGPU недоступен. Попробуй Chrome с поддержкой WebGPU или другой движок.');
  const adapter=await navigator.gpu.requestAdapter();
  if(!adapter)throw new Error('Браузер не предоставил GPU. Локальная модель на этом телефоне не запустится.');
  progressListener=report;
  // The app entry is bundled under /client/, while this worker bundle is served from /engine/.
  modulePromise??=import(new URL('/engine/zonos3/engine.js',location.origin).href);
  const mod=await modulePromise;
  if(!readyPromise){
    mod.engine.onEncoderProgress(progress);
    mod.engine.onFatal(message=>{fatalError=new Error('Видеоустройство или воркер модели остановился: '+message);fatalReject?.(fatalError);});
    readyPromise=mod.engine.init(progress,{base:modelBase,cache:true}).catch(error=>{readyPromise=null;throw error;});
  }
  await readyPromise;
  return mod;
}

function progress({models,loaded,total,fetched}){
  const downloaded=(loaded/1e6).toFixed(0),overall=(total/1e6).toFixed(0);
  progressListener?.(`${fetched?'Скачиваем':'Загружаем'} модель на устройстве · ${downloaded} / ${overall} МБ · ${models.join(', ')}`);
}

async function request(mod,path,body,signal){
  if(fatalError)throw fatalError;
  const fatal=new Promise((_,reject)=>{fatalReject=reject;});
  try{
    const response=await Promise.race([mod.localFetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-TTS-Session-ID':sessionId},body:JSON.stringify(body),signal}),fatal]);
    if(!response.ok){const error=await response.json().catch(()=>({}));throw new Error(typeof error.detail==='string'?error.detail:'Локальная модель не смогла озвучить этот фрагмент.');}
    return response;
  }finally{fatalReject=null;}
}

function base64(bytes){
  let binary='';
  for(let offset=0;offset<bytes.length;offset+=16384)binary+=String.fromCharCode(...bytes.subarray(offset,offset+16384));
  return btoa(binary);
}

async function speaker(mod,voice,reference,signal){
  let id=speakerCache.get(voice);
  if(id)return id;
  const bytes=new Uint8Array(await reference.arrayBuffer());
  signal.throwIfAborted();
  const response=await request(mod,'/v2/speakers',{label:voice.title||'Мой голос',speaker_audio_base64:base64(bytes),speaker_audio_name:'reference.wav'},signal);
  const result=await response.json();
  if(!/^spk_[a-f0-9]+$/.test(result.id||''))throw new Error('Локальная модель не сохранила образец.');
  speakerCache.set(voice,result.id);
  return result.id;
}

export function openZonosVoice(voice,reference,signal,{mode='embedding'}={}){
  if(!['embedding','reference'].includes(mode))throw new Error('Неизвестный режим локального клона.');
  return async (text,report)=>{
    signal.throwIfAborted();
    report('Запускаем ZONOS3-Mini на видеочипе телефона…');
    const mod=await engine(report);
    report('Готовим голосовой образец на устройстве…');
    const id=await speaker(mod,voice,reference,signal);
    report(mode==='reference'?'Точный голосовой контекст · локальная генерация…':'Лёгкий голосовой профиль · локальная генерация…');
    const response=await request(mod,'/v2/generate',{text,language:'ru',speaker_mode:mode,speaker_embedding_id:id,stream:false,format:'wav',max_tokens:600},signal);
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength<44||bytes.byteLength>16_000_000)throw new Error('Локальная модель вернула пустое или слишком большое аудио.');
    // The studio timeline, export and SRT timestamps all use 24 kHz PCM.
    const decoded=await new OfflineAudioContext(1,1,24000).decodeAudioData(bytes);
    const pcm=referenceChannel(Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i))).wave;
    if(!pcm.length)throw new Error('Локальная модель вернула пустой звук.');
    return pcm;
  };
}
