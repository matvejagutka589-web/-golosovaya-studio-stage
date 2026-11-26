import {spawn} from 'node:child_process';
function requireMedia(ok,message){if(!ok)throw Error(message);}
export function validateMotionMedia(meta,{width,height,duration,frames=null,audio=false,output=true}){
 const videos=(meta?.streams||[]).filter(x=>x.codec_type==='video'),sounds=(meta?.streams||[]).filter(x=>x.codec_type==='audio'),v=videos[0],a=sounds[0],seconds=Number(meta?.format?.duration);
 requireMedia(videos.length===1&&v.width===width&&v.height===height,'Неверное разрешение или видеопоток');
 requireMedia(Number.isFinite(seconds)&&Math.abs(seconds-duration)<=.20,'Длительность видео не совпадает');
 const fps=String(v.avg_frame_rate||'').split('/').map(Number),rate=fps.length===2&&fps[1]>0?fps[0]/fps[1]:NaN;
 if(output||frames!==null)requireMedia(Math.abs(rate-30)<.001,'Неверная частота кадров');
 requireMedia(frames===null||Number(v.nb_read_frames)===frames,'Потеря или добавление кадров');
 if(output){requireMedia(v.codec_name==='h264'&&v.pix_fmt==='yuv420p','Неверный видеокодек MP4');requireMedia(Number(v.nb_read_frames)>=Math.round(duration*30)-6&&Number(v.nb_read_frames)<=Math.round(duration*30)+6,'Неполный видеопоток');}
 if(audio){requireMedia(sounds.length===1&&a.codec_name==='aac'&&Number(a.nb_read_frames)>0,'Отсутствует полноценная AAC-дорожка');const audioSeconds=Number(a.duration);requireMedia(Number.isFinite(audioSeconds)&&Math.abs(audioSeconds-duration)<=.20,'Звук не синхронизирован с видео');}
 return {width,height,frames:Number(v.nb_read_frames),fps:rate,duration:seconds,audio:!!a,codec:v.codec_name};
}
export async function inspectMotionMedia(file,{timeoutMs=40000}={}){
 const args=['-v','error','-protocol_whitelist','file,pipe','-count_frames','-show_entries','stream=codec_type,codec_name,pix_fmt,width,height,avg_frame_rate,nb_read_frames,duration:format=duration','-of','json',file];
 const child=spawn('ffprobe',args,{stdio:['ignore','pipe','pipe']});let out='',err='',timedOut=false;
 const timer=setTimeout(()=>{timedOut=true;child.kill('SIGKILL');},timeoutMs);
 try{await new Promise((resolve,reject)=>{child.stdout.on('data',b=>{out+=b;if(out.length>32000)child.kill('SIGKILL');});child.stderr.on('data',b=>{err=(err+String(b)).slice(-2000);});child.on('error',reject);child.on('close',code=>code===0&&!err.trim()?resolve():reject(Error(timedOut?'Проверка видео превысила лимит времени':'Ошибка декодирования видео')));});return JSON.parse(out);}
 finally{clearTimeout(timer);}
}

export function conversionProfiles(nativeFrames){
 const nativeClock=nativeFrames!==null;
 return [{name:'standard',preset:'veryfast',nativeClock},{name:'recovery',preset:'veryfast',nativeClock}];
}
export async function verifiedConversion({nativeFrames,encode,verify,reset,canRetry=()=>true}){
 const attempts=[];
 for(const profile of conversionProfiles(nativeFrames)){
  if(attempts.length&&!canRetry())break;
  try{if(attempts.length)await reset();await encode(profile);const media=await verify();return {media,attempts:attempts.length+1,profile:profile.name};}
  catch(error){attempts.push(String(error?.message||error).slice(0,160));}
 }
 throw Error('Проверенный MP4 не создан: '+attempts.join(' / ').slice(0,200));
}
