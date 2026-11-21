// Cloudflare AI Gateway Vidu Q3 Turbo image-to-video.
// Requests run server-side, only after an authenticated explicit user confirmation.
// No secret, signed asset URL or generated video is exposed publicly.
import {readFile} from 'node:fs/promises';
export const VIDEO_MODEL='vidu/q3-turbo';
export const VIDEO_DURATION=5;
export const VIDEO_RATE_USD=0.06; // Published 720p rate per second (2026-11).
export const VIDEO_ESTIMATED_COST_USD=Number((VIDEO_RATE_USD*VIDEO_DURATION).toFixed(2));
const MAX_INPUT=12*1024*1024,MAX_OUTPUT=32*1024*1024;
const clean=(value,max=1400)=>String(value??'').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
export function videoConfigured(env=process.env){
 return env.STUDIO_VIDEO_GENERATION_ENABLED==='1'
 && /^[a-f0-9]{32}$/i.test(String(env.CLOUDFLARE_ACCOUNT_ID||''))
 && String(env.CLOUDFLARE_API_TOKEN||'').length>=30;
}
export function imageDataUri(data){
 if(!Buffer.isBuffer(data)||data.length<200||data.length>MAX_INPUT)throw Error('Слишком большой или пустой исходный кадр');
 const jpeg=data[0]===255&&data[1]===216&&data[2]===255;
 const png=data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 if(!jpeg&&!png)throw Error('Для анимации нужны JPEG или PNG');
 return 'data:image/'+(jpeg?'jpeg':'png')+';base64,'+data.toString('base64');
}
export function makeVideoRequest({image,prompt,duration=VIDEO_DURATION}){
 const motion=clean(prompt,1200);
 if(motion.length<12)throw Error('Опиши движение персонажей и камеры');
 if(!Number.isInteger(duration)||duration<1||duration>16)throw Error('Недопустимая длительность видео');
 return {model:VIDEO_MODEL,input:{
  start_image:typeof image==='string'?image:imageDataUri(image),
  prompt:motion, duration,resolution:'720p',audio:false
 }};
}
export function safeVideoUrl(input){
 let url;try{url=new URL(input)}catch{throw Error('Видеопровайдер вернул неверный URL')}
 if(url.protocol!=='https:'||url.username||url.password||url.port&&url.port!=='443')throw Error('Небезопасная ссылка на видео');
 // The selected Vidu model returns a video.cf.vidu.com result.
 // Never fetch an arbitrary URL, even if provided by an upstream API response.
 if(!/^(?:[a-z0-9-]+\.)*vidu\.com$/i.test(url.hostname))throw Error('Неизвестный видеохост — скачивание заблокировано');
 if(url.toString().length>3000)throw Error('Слишком длинная ссылка на видео');
 return url.toString();
}
export async function callVideoProvider({referenceFile,prompt,duration=VIDEO_DURATION,env=process.env,fetcher=fetch}){
 if(!videoConfigured(env))throw Error('Видеомодель выключена на сервере');
 const bytes=await readFile(referenceFile);
 const request=makeVideoRequest({image:bytes,prompt,duration});
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),240000);
 try{
  const response=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+env.CLOUDFLARE_ACCOUNT_ID+'/ai/run',{
   method:'POST',headers:{Authorization:'Bearer '+env.CLOUDFLARE_API_TOKEN,'Content-Type':'application/json'},
   body:JSON.stringify(request),signal:controller.signal
  });
  const text=await response.text();
  if(text.length>100000)throw Error('Слишком большой ответ видеопровайдера');
  let parsed;try{parsed=JSON.parse(text)}catch{throw Error('Не удалось прочитать ответ видеопровайдера')}
  const body=(parsed?.result?.state&&parsed.result?.result)?parsed.result:parsed;
  if(!response.ok||parsed?.success===false||['Failed','Error'].includes(body?.state)){
   const msg=clean(parsed?.errors?.[0]?.message||body?.error?.message||body?.error||'запрос отклонён',120);
   throw Error('Cloudflare video HTTP '+response.status+': '+msg);
  }
  if(body?.state!=='Completed'||typeof body?.result?.video!=='string')
   throw Error('Видеомодель не вернула готовое видео; запрос мог завершиться без результата');
  return {url:safeVideoUrl(body.result.video),model:VIDEO_MODEL,estimatedCostUsd:Number((VIDEO_RATE_USD*duration).toFixed(2))};
 }catch(error){
  if(error?.name==='AbortError')throw Error('Генерация видео превысила 4 минуты');
  throw error;
 }finally{clearTimeout(timer);}
}
export async function downloadVideo(url,{fetcher=fetch}={}){
 safeVideoUrl(url);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);
 try{
  const response=await fetcher(url,{method:'GET',signal:controller.signal,redirect:'manual'});
  if(!response.ok||response.status>=300)throw Error('Не удалось безопасно скачать видеоклип: HTTP '+response.status);
  const declared=Number(response.headers?.get('content-length')||0);
  if(declared>MAX_OUTPUT)throw Error('Видеоклип превышает 32 МБ');
  if(!response.body)throw Error('Пустой ответ видеохоста');
  const reader=response.body.getReader(),chunks=[];let length=0;
  for(;;){
   const {value,done}=await reader.read();if(done)break;
   length+=value.byteLength;
   if(length>MAX_OUTPUT){await reader.cancel();throw Error('Видеоклип превышает 32 МБ');}
   chunks.push(Buffer.from(value));
  }
  const buf=Buffer.concat(chunks,length);
  if(buf.length<1000||buf.subarray(4,8).toString('ascii')!=='ftyp')throw Error('Видеопровайдер вернул не MP4');
  return buf;
 }catch(error){
  if(error?.name==='AbortError')throw Error('Скачивание видео превысило 90 секунд');
  throw error;
 }finally{clearTimeout(timer);}
}
