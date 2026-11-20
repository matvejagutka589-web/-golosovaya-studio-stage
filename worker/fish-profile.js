import {sameOrigin,body,data,fail,json,throttle,ipKey} from './http.js';
import {checkReference} from './voice-reference.js';
import {fishModel,fishReferenceId} from '../web/fish-models.js';
export async function fishProfile(request,env,url){
 sameOrigin(request);if(request.method!=='POST')return json({error:'Используй POST.'},405,{Allow:'POST'});
 const authorization=request.headers.get('authorization')||'';if(!/^Bearer [!-~]{8,350}$/.test(authorization))fail('Добавь ключ Fish Audio в настройках облака.',401);
 const signal=AbortSignal.any([request.signal,AbortSignal.timeout(90000)]),headers={Authorization:authorization};
 async function upstream(path,options){const response=await fetch('https://api.fish.audio'+path,{...options,headers:{...headers,...options.headers},signal,redirect:'manual'});if(response.ok)return response;let message;try{const value=JSON.parse(new TextDecoder().decode(await body(response,8192)));message=value.message||value.error||value.detail;}catch{}if(typeof message!=='string')message=response.status===402?'Пополнить API-баланс нужно для выбранной платной модели.':response.status===401?'Fish Audio отклонил ключ.':response.status===429?'Fish Audio ограничил число одновременных запросов.':'Fish Audio не выполнил запрос.';fail(message.slice(0,350),[400,401,402,403,404,429].includes(response.status)?response.status:502);}
 if(url.pathname.endsWith('/profile')){
  if(env.DB)await throttle(env,'fish-profile:'+await ipKey(request),10,86400);
  const type=request.headers.get('content-type')||'';if(!type.startsWith('multipart/form-data;'))fail('Нужен WAV-образец.');
  const form=await new Response(await body(request,750000),{headers:{'Content-Type':type}}).formData();
  const audio=form.get('audio'),title=form.get('title'),transcript=form.get('referenceText');
  if(form.get('consent')!=='fish-private-profile-v1')fail('Подтверди создание приватного профиля Fish Audio.');
  if(!(audio instanceof Blob)||typeof title!=='string'||title.trim().length<2||title.length>80||typeof transcript!=='string'||!transcript.trim()||transcript.length>1800)fail('Нужны название, WAV и точная расшифровка образца.');
  checkReference(new Uint8Array(await audio.arrayBuffer()));
  const upload=new FormData();upload.set('type','tts');upload.set('title',title.trim());upload.set('train_mode','fast');upload.set('visibility','private');upload.set('voices',audio,'reference.wav');upload.set('texts',transcript.trim());upload.set('enhance_audio_quality','false');upload.set('generate_sample','false');
  const result=JSON.parse(new TextDecoder().decode(await body(await upstream('/model',{method:'POST',body:upload}),65536)));const id=result._id||result.id;if(!fishReferenceId(id))fail('Fish Audio не вернул корректный ID профиля.',502);
  return json({referenceId:id,state:result.state||'created',visibility:'private'});
 }
 const input=await data(request,8192),model=fishModel(input.model);if(!fishReferenceId(input.referenceId)||typeof input.text!=='string'||!input.text.trim()||input.text.length>500)fail('Проверь ID Fish-профиля и текст.');
 const response=await upstream('/v1/tts',{method:'POST',headers:{'Content-Type':'application/json',model},body:JSON.stringify({text:input.text,reference_id:input.referenceId,format:'wav',sample_rate:24000,language:'ru',normalize:true,latency:'normal',temperature:.7,top_p:.7,prosody:{speed:1,volume:0,normalize_loudness:false},condition_on_previous_chunks:true})});
 const contentType=response.headers.get('content-type')||'';if(!/^(audio\/|application\/octet-stream)/i.test(contentType))fail('Fish Audio не вернул аудиофайл.',502);
 return new Response(response.body,{headers:{'Content-Type':'audio/wav','Cache-Control':'no-store','X-Fish-Model':model}});
}
