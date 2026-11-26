// Smart 9:16 reframing of historical stills: keep wide archival photos
// visible instead of cropping nearly every person out of the frame.
// This is compositing and camera movement, NOT AI-generated motion.
import {spawn} from 'node:child_process';
import {cameraFilter} from './camera-motion.mjs';

export function framingDecision(width,height){
 const w=Number(width),h=Number(height);
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<100||h<100||w>8192||h>8192)
  return {mode:'classic',aspect:null,reason:'unknown-image-dimensions'};
 const ratio=w/h;
 return ratio>=.83
  ?{mode:'preserve-wide',aspect:Number(ratio.toFixed(3)),reason:'protect-full-archival-photo'}
  :{mode:'classic',aspect:Number(ratio.toFixed(3)),reason:'portrait-fills-vertical-frame'};
}
export async function probeStillDimensions(file,{spawnImpl=spawn,timeoutMs=7000}={}){
 if(typeof file!=='string'||!file.startsWith('/')||file.length>500)return null;
 return await new Promise(resolve=>{
  let child,done=false,output='';
  const finish=value=>{if(done)return;done=true;clearTimeout(timer);resolve(value)};
  const timer=setTimeout(()=>{child?.kill('SIGKILL');finish(null);},timeoutMs);
  try{
   child=spawnImpl('ffprobe',['-v','error','-select_streams','v:0',
    '-show_entries','stream=width,height','-of','csv=s=x:p=0',file],
    {stdio:['ignore','pipe','ignore']});
   child.stdout?.on('data',chunk=>{output=(output+String(chunk)).slice(0,70);});
   child.once('error',()=>finish(null));
   child.once('close',code=>{
    if(code!==0)return finish(null);
    const [w,h]=output.trim().split('x').map(Number);
    const result=framingDecision(w,h);
    finish(result.aspect?{width:w,height:h,...result}:null);
   });
  }catch{finish(null);}
 });
}
export function buildStillSceneFilter({index,seconds,camera='cinematic',framing='classic'}={}){
 if(!Number.isInteger(index)||index<0||index>11)throw Error('Invalid still-scene index');
 if(!Number.isFinite(seconds)||seconds<.25||seconds>66)throw Error('Invalid still-scene length');
 if(!['none','push','pan','cinematic'].includes(camera))throw Error('Unknown camera mode');
 if(!['classic','preserve-wide'].includes(framing))throw Error('Unknown picture framing');
 const ending=seconds.toFixed(5);
 const tail='trim=duration='+ending+',setpts=PTS-STARTPTS,fps=30,format=yuv420p,settb=AVTB[v'+index+'];';
 const motion=camera==='none'?'scale=720:1280:flags=bicubic,'
  :cameraFilter(camera,index,Math.ceil(seconds*30)+4);
 if(framing==='classic'){
  if(camera==='none')
   return '['+index+':v]fps=30,scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1,'+tail;
  return '['+index+':v]scale=900:1600:force_original_aspect_ratio=increase,'+
   'crop=900:1600,setsar=1,'+motion+tail;
 }
 // Branch at source: soft dark background respects vertical 9:16; sharp
 // uncropped photo stays fully visible in centre for old landscape originals.
 const bg='bgs'+index,fg='fgs'+index,bgo='bg'+index,fgo='fg'+index;
 return '['+index+':v]fps=30,split=2['+bg+']['+fg+'];'+
  '['+bg+']scale=180:320:force_original_aspect_ratio=increase,'+
  'crop=180:320,boxblur=luma_radius=12:luma_power=1,'+
  'scale=900:1600:flags=bicubic,eq=brightness=-0.18:saturation=0.73['+bgo+'];'+
  '['+fg+']scale=900:1470:force_original_aspect_ratio=decrease,setsar=1['+fgo+'];'+
  '['+bgo+']['+fgo+']overlay=x=(W-w)/2:y=(H-h)/2:shortest=1,'+
  'format=yuv420p,setsar=1,'+motion+tail;
}


// Wide real footage is just as vulnerable as historic photos: the default
// vertical center crop could hide the subject for the entire moving clip.
// Preserve its original frame with a soft moving backdrop, no AI invention.
export function buildVideoSceneFilter({index,seconds,framing='classic',slowdown=1,grade='none'}={}){
 if(!Number.isInteger(index)||index<0||index>11)throw Error('Invalid video-scene index');
 if(!Number.isFinite(seconds)||seconds<.25||seconds>66)throw Error('Invalid video-scene length');
 if(!['classic','preserve-wide'].includes(framing))throw Error('Unknown video framing');
 if(!Number.isFinite(slowdown)||slowdown<1||slowdown>1.5)throw Error('Invalid video slowdown');
 const input='fps=30,setpts='+slowdown.toFixed(5)+'*(PTS-STARTPTS),fps=30,'+
  'tpad=stop_mode=clone:stop_duration='+seconds.toFixed(5)+',';
 if(!['none','wan-soft'].includes(grade))throw Error('Unknown video grade');
 // Subtle shared grade on synthetic reconstructions only. Not a measured shot match.
 const finish=grade==='wan-soft'?'eq=contrast=1.025:saturation=0.97,':'';
 const tail=finish+'trim=duration='+seconds.toFixed(5)+
  ',setpts=PTS-STARTPTS,fps=30,format=yuv420p,settb=AVTB[v'+index+'];';
 if(framing==='classic')
  return '['+index+':v]'+input+'scale=720:1280:force_original_aspect_ratio=increase,'+
   'crop=720:1280,setsar=1,'+tail;
 const bg='vbs'+index,fg='vfs'+index,bgo='vb'+index,fgo='vf'+index;
 return '['+index+':v]'+input+'split=2['+bg+']['+fg+'];'+
  '['+bg+']scale=180:320:force_original_aspect_ratio=increase,'+
   'crop=180:320,boxblur=luma_radius=12:luma_power=1,'+
   'scale=720:1280:flags=bicubic,eq=brightness=-0.16:saturation=0.74['+bgo+'];'+
  '['+fg+']scale=720:1170:force_original_aspect_ratio=decrease,setsar=1['+fgo+'];'+
  '['+bgo+']['+fgo+']overlay=x=(W-w)/2:y=(H-h)/2:shortest=1,'+
  'format=yuv420p,setsar=1,'+tail;
}
