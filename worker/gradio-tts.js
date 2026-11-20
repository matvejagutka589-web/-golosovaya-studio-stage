import {publicSpaces,buildGradioInputs,readGradioEvents,gradioFileResult} from '../web/gradio-client.js';
import {body,fail,json} from './http.js';
import {checkReference} from './voice-reference.js';
const limits={info:512*1024,audio:16*1024*1024};
async function upstream(url,options){let reply;try{reply=await fetch(url,{...options,redirect:'error'});}catch(error){if(options.signal.aborted)throw options.signal.reason;throw Object.assign(new Error('Сеть облачного сервера прервала запрос.'),{retryable:true});}if(!reply.ok){let reason='HTTP '+reply.status;try{const raw=await body(reply,65536),value=JSON.parse(new TextDecoder().decode(raw));reason=value.error||value.detail||reason;}catch{}throw Object.assign(new Error(String(reason).slice(0,300)),{retryable:[502,503,504].includes(reply.status),status:reply.status});}return reply;}
export async function gradioSynthesis(form,{signal,token='',preset='chatterbox-v3'}={}){
 const space=publicSpaces.find(item=>item.id===preset);if(!space)fail('Неизвестный сервер клонирования.');
 const text=form.get('text'),referenceText=form.get('referenceText')||'',audio=form.get('audio');if(typeof text!=='string'||!text.trim()||text.length>500||!(audio instanceof Blob))fail('Проверь текст и WAV-образец.');const bytes=new Uint8Array(await audio.arrayBuffer());checkReference(bytes);
 const headers=token?{Authorization:'Bearer '+token}:{},upload=new FormData();upload.append('files',new Blob([bytes],{type:'audio/wav'}),'reference.wav');
 const uploaded=await upstream(space.url+'/gradio_api/upload',{method:'POST',headers,body:upload,signal});const paths=await uploaded.json();if(!Array.isArray(paths)||typeof paths[0]!=='string')throw new Error('Облачный сервер не принял образец.');
 const info=await upstream(space.url+'/gradio_api/info',{headers,signal});const schema=JSON.parse(new TextDecoder().decode(await body(info,limits.info))).named_endpoints?.['/'+space.endpoint]?.parameters;
 const file={path:paths[0],orig_name:'reference.wav',meta:{_type:'gradio.FileData'}};
 const inputs=buildGradioInputs(schema,{file,referenceText,text,similarity:true});
 const start=await upstream(space.url+'/gradio_api/call/'+space.endpoint,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({data:inputs}),signal});const id=(await start.json()).event_id;if(typeof id!=='string'||! /^[\w-]{1,100}$/.test(id))throw new Error('Сервер не создал задание клонирования.');
 const stream=await upstream(space.url+'/gradio_api/call/'+space.endpoint+'/'+id,{headers,signal});const result=await readGradioEvents(stream,{signal});const fileResult=gradioFileResult(result);if(!fileResult)throw Object.assign(new Error('Сервер завершил задание без аудио.'),{retryable:true});
 const target=new URL(fileResult.url||space.url+'/gradio_api/file='+encodeURI(fileResult.path),space.url);if(target.origin!==new URL(space.url).origin)throw new Error('Сервер вернул неизвестный адрес аудио.');
 const audioReply=await upstream(target,{headers,signal});const output=await body(audioReply,limits.audio);if(!/^(audio\/|application\/octet-stream)/i.test(audioReply.headers.get('content-type')||''))throw new Error('Сервер не вернул аудиофайл.');if(output.length<44)throw Object.assign(new Error('Сервер вернул пустое аудио.'),{retryable:true});
 return new Response(output,{headers:{'Content-Type':audioReply.headers.get('content-type')||'audio/wav','Cache-Control':'no-store','X-Clone-Provider':space.id,'X-Clone-Language':'ru'}});
}
export async function reliableGradio(form,env,requestSignal){
 const inputAudio=form.get('audio');if(!(inputAudio instanceof Blob))fail('Нужен WAV-образец.');checkReference(new Uint8Array(await inputAudio.arrayBuffer()));const transcript=String(form.get('referenceText')||'');if(!/[а-яё]/i.test(transcript))fail('Добавь русский текст исходной записи в настройках клона.');
 const deadline=AbortSignal.timeout(90000),signal=AbortSignal.any([deadline,...(requestSignal?[requestSignal]:[])]),preferred=form.get('preset')||publicSpaces[0].id;
 if(!publicSpaces.some(space=>space.id===preferred))fail('Неизвестный сервер клонирования.');
 const presets=[preferred,...publicSpaces.map(p=>p.id).filter(id=>id!==preferred)],auth=form.get('hfToken')||env.HF_TOKEN||'';let last;if(auth&&!/^[!-~]{8,350}$/.test(auth))fail('Некорректный токен Hugging Face.');
 for(const preset of presets.slice(0,form.get('allowPool')==='yes'?2:1)){
  const health=await env.DB.prepare('SELECT failures,updated,error FROM clone_provider_health WHERE provider=?').bind(preset).first();if(health?.failures>=2&&Date.now()-health.updated<60000){last=new Error(health.error);continue;}
  try{let result;for(let attempt=0;attempt<2;attempt++){try{result=await gradioSynthesis(form,{signal,token:auth,preset});break;}catch(error){if(attempt||!error.retryable||signal.aborted)throw error;await new Promise((resolve,reject)=>{const abort=()=>{clearTimeout(timer);reject(signal.reason);};const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},2000);signal.addEventListener('abort',abort,{once:true});});}}await env.DB.prepare("INSERT INTO clone_provider_health (provider,failures,error,updated) VALUES (?,0,'',?) ON CONFLICT(provider) DO UPDATE SET failures=0,error='',updated=excluded.updated").bind(preset,Date.now()).run();return result;}
  catch(error){if(requestSignal?.aborted)throw requestSignal.reason;if(deadline.aborted)return json({error:'Облачный сервер не успел за 90 секунд. Исходный образец сохранён. Подключи стабильный HD-сервис в настройках клона.'},504);last=error;await env.DB.prepare('INSERT INTO clone_provider_health (provider,failures,error,updated) VALUES (?,1,?,?) ON CONFLICT(provider) DO UPDATE SET failures=failures+1,error=excluded.error,updated=excluded.updated').bind(preset,error.message.slice(0,500),Date.now()).run();if(/quota|ZeroGPU|лимит|переполн|429|401|403/i.test(error.message))break;}
 }
 return json({error:'Публичный сервер клонирования сейчас недоступен. '+(last?.message||'Нет свободного GPU.')+' Голос не заменён другим диктором. Выбери свой Fish Audio / Replicate в настройках клона.',code:'CLONE_PROVIDER_UNAVAILABLE'},503);
}
