import {publicSpaces,buildGradioInputs,readGradioEvents,gradioFileResult,qwenConditioning} from '../web/gradio-client.js';
import {body,fail,json,hash} from './http.js';
import {checkReference} from './voice-reference.js';
import {cloneOutputProblem} from './clone-output.js';
const limits={info:512*1024,audio:16*1024*1024};
async function upstream(url,options){let reply;try{reply=await fetch(url,{...options,redirect:'manual'});}catch(error){if(options.signal.aborted)throw options.signal.reason;console.error(JSON.stringify({service:'clone-gradio',stage:new URL(url).pathname.split('/').slice(1,3).join('/'),error:error.name,reason:String(error.message).replace(/https?:\/\/\S+/g,'[upstream]').slice(0,180)}));throw Object.assign(new Error('Сеть облачного сервера прервала запрос.'),{retryable:true});}if(reply.status>=300&&reply.status<400)throw Object.assign(new Error('Сервер изменил адрес API. Выбери другой сервер в настройках клона.'),{retryable:false});if(!reply.ok){let reason='HTTP '+reply.status;try{const raw=await body(reply,65536),value=JSON.parse(new TextDecoder().decode(raw));reason=value.error||value.detail||reason;}catch{}throw Object.assign(new Error(String(reason).slice(0,300)),{retryable:[502,503,504].includes(reply.status),status:reply.status});}return reply;}
export async function gradioSynthesis(form,{signal,token='',preset='chatterbox-v3'}={}){
 const space=publicSpaces.find(item=>item.id===preset);if(!space)fail('Неизвестный сервер клонирования.');
 const text=form.get('text'),referenceText=form.get('referenceText')||'',audio=form.get('audio');if(typeof text!=='string'||!text.trim()||text.length>500||!(audio instanceof Blob))fail('Проверь текст и WAV-образец.');if(space.provider==='qwen'&&(typeof referenceText!=='string'||!referenceText.trim()||!/[а-яё]/i.test(referenceText)))fail('Для Qwen добавь точный русский текст исходной записи.');const bytes=new Uint8Array(await audio.arrayBuffer()),duration=checkReference(bytes);
 const conditioning=space.provider==='qwen'?qwenConditioning(referenceText,duration):{xvectorOnly:false};
 let stage='upload';
 try{
 const headers=token?{Authorization:'Bearer '+token}:{},upload=new FormData();upload.append('files',new Blob([bytes],{type:'audio/wav'}),'reference.wav');
 const uploaded=await upstream(space.url+'/gradio_api/upload',{method:'POST',headers,body:upload,signal});const paths=await uploaded.json();if(!Array.isArray(paths)||typeof paths[0]!=='string')throw new Error('Облачный сервер не принял образец.');
 stage='schema';
 const info=await upstream(space.url+'/gradio_api/info',{headers,signal});const schema=JSON.parse(new TextDecoder().decode(await body(info,limits.info))).named_endpoints?.['/'+space.endpoint]?.parameters;
 const file={path:paths[0],orig_name:'reference.wav',meta:{_type:'gradio.FileData'}};
 const inputs=buildGradioInputs(schema,{file,referenceText,text,similarity:true,xvectorOnly:conditioning.xvectorOnly,modelSize:space.provider==='qwen'?'1.7B':'0.6B'});
 stage='submit';
 const start=await upstream(space.url+'/gradio_api/call/'+space.endpoint,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({data:inputs}),signal});const id=(await start.json()).event_id;if(typeof id!=='string'||! /^[\w-]{1,100}$/.test(id))throw new Error('Сервер не создал задание клонирования.');
 stage='inference';
 const stream=await upstream(space.url+'/gradio_api/call/'+space.endpoint+'/'+id,{headers,signal});const result=await readGradioEvents(stream,{signal});const fileResult=gradioFileResult(result);if(!fileResult){const reason=Array.isArray(result)?result.find(value=>typeof value==='string'&&value.startsWith('Error:')):null;throw Object.assign(new Error(reason||'Сервер завершил задание без аудио.'),{retryable:!reason});}
 const target=new URL(fileResult.url||space.url+'/gradio_api/file='+encodeURI(fileResult.path),space.url);if(target.origin!==new URL(space.url).origin)throw new Error('Сервер вернул неизвестный адрес аудио.');
 stage='download';
 const audioReply=await upstream(target,{headers,signal});const output=await body(audioReply,limits.audio);if(!/^(audio\/|application\/octet-stream)/i.test(audioReply.headers.get('content-type')||''))throw new Error('Сервер не вернул аудиофайл.');if(output.length<44)throw Object.assign(new Error('Сервер вернул пустое аудио.'),{retryable:true});
 const outputProblem=space.provider==='qwen'?cloneOutputProblem(output,text):null;
 if(outputProblem)throw Object.assign(new Error(outputProblem),{retryable:true,emptyProviderError:true,silentOutput:true});
 const wav=output.length>44&&new TextDecoder().decode(output.subarray(0,4))==='RIFF'&&new TextDecoder().decode(output.subarray(8,12))==='WAVE';
 const contentType=wav?'audio/wav':audioReply.headers.get('content-type');if(!contentType?.startsWith('audio/'))throw new Error('Сервис вернул неподдерживаемый формат аудио.');
 return new Response(output,{headers:{'Content-Type':contentType,'Cache-Control':'no-store','X-Clone-Provider':space.id,'X-Clone-Language':'ru','X-Clone-Conditioning':conditioning.xvectorOnly?'speaker-only':'transcript'}});
 }catch(error){
  if(!signal?.aborted){
   error.stage=stage;
   console.error(JSON.stringify({service:'clone-gradio',provider:space.id,stage,status:error.status||null,kind:error.emptyProviderError?'empty-provider-error':error.name,retryable:Boolean(error.retryable)}));
  }
  throw error;
 }
}
export async function reliableGradio(form,env,requestSignal){
 const inputAudio=form.get('audio');if(!(inputAudio instanceof Blob))fail('Нужен WAV-образец.');checkReference(new Uint8Array(await inputAudio.arrayBuffer()));const transcript=String(form.get('referenceText')||'');if(transcript.length>1800)fail('Текст образца длиннее 1800 символов.');
 const deadline=AbortSignal.timeout(90000),signal=AbortSignal.any([deadline,...(requestSignal?[requestSignal]:[])]),preferred=form.get('preset')||publicSpaces[0].id;
 if(!publicSpaces.some(space=>space.id===preferred))fail('Неизвестный сервер клонирования.');
 const selectedSpace=publicSpaces.find(space=>space.id===preferred);const presets=[preferred,...publicSpaces.filter(space=>space.provider===selectedSpace.provider&&space.id!==preferred).map(space=>space.id)],auth=form.get('hfToken')||env.HF_TOKEN||'';let last;if(auth&&!/^[!-~]{8,350}$/.test(auth))fail('Некорректный токен Hugging Face.');
 const scope=auth?':'+(await hash(auth)).slice(0,24):':anonymous';

 for(const preset of presets.slice(0,form.get('allowPool')==='yes'?2:1)){
  const healthKey='outage:'+preset+scope;
  const health=await env.DB.prepare('SELECT failures,updated,error FROM clone_provider_health WHERE provider=?').bind(healthKey).first();if(health?.failures>=2&&Date.now()-health.updated<60000){last=new Error(health.error);continue;}
  try{let result;for(let attempt=0;attempt<2;attempt++){try{result=await gradioSynthesis(form,{signal,token:auth,preset});break;}catch(error){if(attempt||!error.retryable||error.emptyProviderError||signal.aborted)throw error;await new Promise((resolve,reject)=>{const abort=()=>{clearTimeout(timer);reject(signal.reason);};const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},2000);signal.addEventListener('abort',abort,{once:true});});}}await env.DB.prepare("INSERT INTO clone_provider_health (provider,failures,error,updated) VALUES (?,0,'',?) ON CONFLICT(provider) DO UPDATE SET failures=0,error='',updated=excluded.updated").bind(healthKey,Date.now()).run();return result;}
  catch(error){if(requestSignal?.aborted)throw requestSignal.reason;if(deadline.aborted)return json({error:'Облачный сервер не успел за 90 секунд. Исходный образец сохранён. Подключи стабильный HD-сервис в настройках клона.'},504);last=error;if([502,503,504].includes(error.status)||error.message==='Сеть облачного сервера прервала запрос.')await env.DB.prepare('INSERT INTO clone_provider_health (provider,failures,error,updated) VALUES (?,1,?,?) ON CONFLICT(provider) DO UPDATE SET failures=failures+1,error=excluded.error,updated=excluded.updated').bind(healthKey,error.message.slice(0,500),Date.now()).run();if(/quota|лимит|переполн|429|401|403/i.test(error.message))break;}
 }
 const empty=Boolean(last?.emptyProviderError)||/без аудио|пустое аудио/i.test(last?.message||'');
 const stage=last?.stage||'unknown';
 const publicFailure=empty&&selectedSpace.provider==='qwen';
 const message=last?.silentOutput?'Нейромодель вернула длинную тишину вместо части речи. Этот результат отклонён, токены не списаны. Проверь точный текст и качество образца.':publicFailure?'Публичный Qwen прервал синтез без аудио (этап: '+({upload:'загрузка образца',schema:'проверка API',submit:'создание задания',inference:'вычисление ZeroGPU',download:'получение аудио'}[stage]||'сервер')+'). Образец сохранён, токены не списаны. Повтори позже.':'Сервер завершил задание без аудио. Образец сохранён, токены не списаны. Попробуй другой сервер клонирования.';
 return json({error:empty?message:(last?.message||'Сервер клонирования временно недоступен.'),code:empty?'CLONE_JOB_FAILED':'CLONE_PROVIDER_UNAVAILABLE',retryAfter:60},503,{'Retry-After':'60'});
}
