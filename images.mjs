// Cloudflare Workers AI FLUX.2 Klein 4B adapter.
// No request is sent until the owner explicitly enables image generation and sets
// CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN on the server.
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';

export const IMAGE_MODEL='@cf/black-forest-labs/flux-2-klein-4b';
// Native TikTok frame: exact 9:16 at the renderer's 720p resolution.
export const IMAGE_WIDTH=720,IMAGE_HEIGHT=1280;
const styles={
 cinematic:'premium cinematic film still, authentic wardrobe and materials, nuanced dramatic film lighting, physical sets, composition with subject in center, natural expressive faces',
 realistic:'photorealistic documentary still, believable real people and objects, accurate natural light, authentic camera optics, candid composition',
 pixel:'precise crisp high-end pixel art with consistent 16-bit pixel grid, well-designed scenery and readable silhouettes',
 anime:'premium hand-drawn anime scene, consistent precise line work, art-directed environment, atmospheric naturalistic light',
 threeD:'premium stylized 3D feature-animation frame, coherent character models, consistent physical materials, sophisticated global illumination',
 archive:'realistic archival historical film still, appropriate-era clothing and technology, subtle film grain, documentary composition',
};
export function imagesConfigured(env=process.env){
 return env.STUDIO_IMAGE_GENERATION_ENABLED==='1'
 && /^[0-9a-f]{32}$/i.test(String(env.CLOUDFLARE_ACCOUNT_ID||''))
 && String(env.CLOUDFLARE_API_TOKEN||'').length>=30;
}
function norm(text,max){return String(text||'').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,max);}
export function makeVisualPrompt({kind,topic,style,world,prompt}){
 if(kind!=='reference'&&kind!=='scene')throw Error('Unknown image kind');
 const topicText=norm(topic,350),worldText=norm(world,630),shotText=norm(prompt,750);
 if(topicText.length<3)throw Error('Укажи тему видео');
 if(kind==='scene'&&shotText.length<10)throw Error('Сцене нужен подробный визуальный промпт');
 const parts=[
  'Vertical 9:16 frame for a coherent short film. Single high-quality image, no collage, no split-screen.',
  'Story theme: '+topicText+'.',
  'Visual world bible: '+(worldText||'consistent costumes, location, recurring visual identity')+'.',
  'Art direction: '+(styles[style]||styles.cinematic)+'.',
  kind==='reference'
   ?'STYLE REFERENCE FRAME: Create the definitive key visual establishing recurring characters, costume and the main environment, clearly visible, convincing faces and lighting.'
   :'NEW SHOT, same world and recurring characters. Scene direction: '+shotText+'. Preserve exact recurring character traits, clothing design, architecture and color palette from input reference image 0; new shot angle and composition, not a replica.',
  'No written words, subtitles, captions, letters, watermarks, UI elements or brand logos. Full composition and hands visible. '
 ];
 const assembled=parts.join(' ');
 return assembled.length>2048?assembled.slice(0,2045)+'...':assembled;
}
export function imageFormat(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length<200||bytes.length>15*1024*1024)throw Error('Неверный размер ответа генератора');
 if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return {extension:'jpg',mime:'image/jpeg'};
 if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return {extension:'png',mime:'image/png'};
 throw Error('Генератор вернул неизвестный формат изображения');
}
export async function toReferencePng(file){
 return new Promise((resolve,reject)=>{
  const proc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-i',file,'-vf','scale=480:480:force_original_aspect_ratio=decrease','-frames:v','1','-f','image2pipe','-vcodec','png','pipe:1'],{stdio:['ignore','pipe','pipe']});
  let size=0,err='',done=false;const chunks=[];
  const timer=setTimeout(()=>proc.kill('SIGKILL'),12000);
  proc.stdout.on('data',chunk=>{size+=chunk.length;if(size>2*1024*1024)proc.kill('SIGKILL');else chunks.push(chunk)});
  proc.stderr.on('data',c=>err=(err+c.toString()).slice(-500));
  proc.on('error',e=>{if(!done){done=true;clearTimeout(timer);reject(e)}});
  proc.on('close',code=>{if(done)return;done=true;clearTimeout(timer);
    if(code===0&&size>100)resolve(Buffer.concat(chunks));
    else reject(Error('Не удалось подготовить эталон 480px: '+err.slice(-200)));
  });
 });
}
function limitedJson(resp,maxSize=22*1024*1024){
 const header=Number(resp.headers?.get?.('content-length')||0);
 if(header>maxSize)throw Error('Ответ генератора слишком большой');
 return resp.text().then(text=>{
  if(text.length>maxSize)throw Error('Ответ генератора слишком большой');
  try{return JSON.parse(text)}catch{throw Error('Генератор вернул некорректный JSON')};
 });
}
export async function callImageProvider({prompt,seed,referenceFile,env=process.env,fetcher=fetch}){
 if(!imagesConfigured(env))throw Error('Генерация изображений выключена — нет серверного ключа Cloudflare Workers AI');
 if(typeof prompt!=='string'||prompt.length<10||prompt.length>2048)throw Error('Неверная длина промпта');
 const form=new FormData();
 form.append('prompt',prompt);
 form.append('width',String(IMAGE_WIDTH));
 form.append('height',String(IMAGE_HEIGHT));
 form.append('seed',String(Math.abs(Number(seed)||1)%2147483647||1));
 if(referenceFile){
  const raw=await toReferencePng(referenceFile);
  form.append('input_image_0',new Blob([raw],{type:'image/png'}),'style-reference.png');
 }
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),80000);
 try{
  const url='https://api.cloudflare.com/client/v4/accounts/'+env.CLOUDFLARE_ACCOUNT_ID+'/ai/run/'+IMAGE_MODEL;
  const resp=await fetcher(url,{method:'POST',headers:{'Authorization':'Bearer '+env.CLOUDFLARE_API_TOKEN},body:form,signal:controller.signal});
  const body=await limitedJson(resp);
  if(!resp.ok||body.success===false){
   const code=resp.status;
   const msg=body.errors?.[0]?.message||body.error||'Provider request failed';
   throw Error('Cloudflare AI '+code+': '+String(msg).slice(0,150));
  }
  const encoded=body.result?.image;
  if(typeof encoded!=='string'||encoded.length<100)throw Error('Cloudflare не вернул изображение');
  const clean=encoded.replace(/^data:image\/(?:png|jpeg);base64,/,'');
  if(!/^[A-Za-z0-9+/\r\n]+=*$/.test(clean))throw Error('Некорректный Base64 от Cloudflare');
  const data=Buffer.from(clean,'base64');
  const format=imageFormat(data);
  return {bytes:data,format,model:IMAGE_MODEL};
 }catch(e){
  if(e.name==='AbortError')throw Error('Cloudflare AI не ответил за 80 секунд');
  throw e;
 }finally{clearTimeout(timer)}
}
