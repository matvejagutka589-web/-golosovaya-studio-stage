import {body,fail,json,sameOrigin,throttle,ipKey} from './http.js';
import {checkReference} from './voice-reference.js';
import {readGradioEvents} from '../web/gradio-client.js';

const host='https://openai-whisper.hf.space';
async function upstream(path,options){
 const response=await fetch(host+path,{...options,redirect:'manual'});
 if(!response.ok||response.status>=300&&response.status<400)throw new Error('Сервер распознавания временно недоступен.');
 return response;
}
export function transcriptionInputs(parameters,file){
 if(!Array.isArray(parameters)||!parameters.length)throw new Error('Сервер распознавания изменил API.');
 let audio=false;
 const values=parameters.map(parameter=>{
  const name=String(parameter.parameter_name||'').toLowerCase();
  if(/audio|input|file/.test(name)&&!audio){audio=true;return file;}
  if(/task/.test(name))return 'transcribe';
  if(/language/.test(name))return 'ru';
  if(parameter.parameter_has_default)return parameter.parameter_default;
  throw new Error('Сервер распознавания требует неизвестный параметр.');
 });
 if(!audio)throw new Error('Сервер распознавания не принимает аудио.');
 return values;
}
export async function transcribeReference(request,env){
 if(request.method!=='POST')fail('Используй POST.',405);
 sameOrigin(request);
 await throttle(env,'transcribe:'+(await ipKey(request)),10,3600);
 const type=request.headers.get('content-type')||'';
 if(!type.startsWith('multipart/form-data'))fail('Загрузи короткий WAV-образец.');
 const form=await new Response(await body(request,750000),{headers:{'Content-Type':type}}).formData();
 const file=form.get('audio');if(!(file instanceof Blob))fail('Загрузи WAV-образец.');
 const bytes=new Uint8Array(await file.arrayBuffer()),duration=checkReference(bytes);
 const deadline=AbortSignal.timeout(90000),signal=AbortSignal.any([deadline,request.signal]);
 try{
  const upload=new FormData();upload.append('files',new Blob([bytes],{type:'audio/wav'}),'reference.wav');
  const paths=await(await upstream('/gradio_api/upload',{method:'POST',body:upload,signal})).json();
  if(!Array.isArray(paths)||typeof paths[0]!=='string')throw new Error('Сервер не принял запись.');
  const info=JSON.parse(new TextDecoder().decode(await body(await upstream('/gradio_api/info',{signal}),512*1024)));
  const entries=Object.entries(info.named_endpoints||{});
  const match=entries.find(([name,method])=>/predict|transcribe/i.test(name)&&Array.isArray(method.parameters)&&method.parameters.some(p=>/audio|input|file/i.test(p.parameter_name||'')));
  if(!match)throw new Error('Сервер распознавания изменил метод.');
  const [endpoint,method]=match;
  const fileData={path:paths[0],orig_name:'reference.wav',meta:{_type:'gradio.FileData'}};
  const start=await upstream('/gradio_api/call'+endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:transcriptionInputs(method.parameters,fileData)}),signal});
  const id=(await start.json()).event_id;
  if(typeof id!=='string'||!/^[\w-]{1,100}$/.test(id))throw new Error('Сервер не запустил распознавание.');
  const result=await readGradioEvents(await upstream('/gradio_api/call'+endpoint+'/'+id,{signal}),{signal});
  const text=(Array.isArray(result)?result.find(value=>typeof value==='string'):result)?.trim().slice(0,1800);
  if(!text||!/[а-яё]/i.test(text))throw new Error('Не удалось распознать русскую речь в выбранном отрезке.');
  return json({text,duration,provider:'Whisper'});
 }catch(error){
  return json({error:deadline.aborted?'Бесплатный сервер распознавания не ответил за 90 секунд. Попробуй позже.':String(error.message||'Не удалось распознать запись.').slice(0,240)},503);
 }
}
