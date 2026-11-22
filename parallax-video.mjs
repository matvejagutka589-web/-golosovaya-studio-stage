// Deterministic CPU-only 2.5D person/background motion. NOT video diffusion,
// face animation, lip sync or articulated movement. Requires a PNG foreground
// cutout created by Google's small MediaPipe selfie segmentation model.
import {spawn} from 'node:child_process';
import {stat,rm} from 'node:fs/promises';
export const PARALLAX_DURATION_RANGE=Object.freeze([3,6]);
export function parallaxArgs({originalPath,foregroundPath,outputPath,duration=4}={}){
 if(![originalPath,foregroundPath,outputPath].every(x=>typeof x==='string'&&x.startsWith('/')&&x.length<500))
  throw Error('Некорректные входные файлы анимации');
 if(!Number.isInteger(duration)||duration<PARALLAX_DURATION_RANGE[0]||duration>PARALLAX_DURATION_RANGE[1])
  throw Error('Анимация должна длиться от 3 до 6 секунд');
 // Original photo is softened/darkened behind the foreground. Its silhouette
 // will still be faintly present: this is a stylized poster-like parallax,
 // not a generative reconstruction of occluded image regions.
 const filter=[
  '[0:v]scale=760:1350:force_original_aspect_ratio=increase',
  'crop=720:1280:20:35',
  'boxblur=luma_radius=12:luma_power=1',
  'eq=brightness=-0.09:saturation=0.78',
  'format=yuv420p[bg];',
  '[1:v]scale=720:1280,format=rgba[fg];',
  "[bg][fg]overlay=x='7*sin(2*PI*t/"+duration+")':y='5*sin(2*PI*t/2.1)':eval=frame:shortest=1,",
  'format=yuv420p[out]'
 ].join(',');
 // Remove commas mistakenly inserted around FFmpeg chain labels. Construct
 // using joins for readability, then normalize exact filter-link delimiters.
 const complex=filter.replace(',crop=',',crop=')
  .replace(',format=yuv420p[bg];,',' ,format=yuv420p[bg];') // no-op placeholder, see below
  .replace(';,',';')
  .replace(';,',';');
 return [
  '-hide_banner','-y','-nostdin','-loglevel','error',
  '-loop','1','-framerate','30','-t',String(duration),'-i',originalPath,
  '-loop','1','-framerate','30','-t',String(duration),'-i',foregroundPath,
  '-filter_complex',complex,'-map','[out]','-an',
  '-c:v','libx264','-preset','veryfast','-crf','25',
  '-pix_fmt','yuv420p','-r','30','-movflags','+faststart',
  '-t',String(duration),outputPath
 ];
}
export async function runParallaxVideo({originalPath,foregroundPath,outputPath,duration=4,timeoutMs=45000,spawnImpl=spawn}={}){
 const args=parallaxArgs({originalPath,foregroundPath,outputPath,duration});
 await new Promise((resolve,reject)=>{
  const child=spawnImpl('ffmpeg',args,{stdio:['ignore','ignore','pipe']});
  let stderr='',done=false;
  const finish=(error)=>{
   if(done)return;done=true;clearTimeout(timer);
   error?reject(error):resolve();
  };
  const timer=setTimeout(()=>{child.kill('SIGKILL');finish(Error('FFmpeg-анимация превысила лимит времени'));},timeoutMs);
  child.stderr?.on('data',chunk=>{stderr=(stderr+String(chunk)).slice(-1200);});
  child.on('error',finish);
  child.on('close',(code)=>finish(code===0?null:Error('FFmpeg-анимация: '+(stderr||'exit '+code))));
 }).catch(async error=>{await rm(outputPath,{force:true}).catch(()=>{});throw error;});
 const file=await stat(outputPath);
 if(!file.isFile()||file.size<1500||file.size>25*1024*1024){
  await rm(outputPath,{force:true});
  throw Error('Анимированное видео повреждено или слишком велико');
 }
 return {bytes:file.size,duration,frames:duration*30,width:720,height:1280,source:'parallax'};
}
export function validPng(bytes){
 const b=Buffer.from(bytes||[]);
 return b.length>=1000&&b.length<=6*1024*1024 &&
 b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
}
