// Opt-in one-shot production smoke, at most 1 second of billable Vidu 720p (~$0.06).
// Never runs unless STUDIO_RUN_VIDEO_LIVE_QA=1. Does not expose secrets or generated media.
import {spawn} from 'node:child_process';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {videoConfigured,callVideoProvider,downloadVideo} from './video-provider.mjs';
function ffmpeg(args,timeout=30000){
 return new Promise((resolve,reject)=>{
  const p=spawn('ffmpeg',['-hide_banner','-loglevel','error','-nostdin',...args],{stdio:['ignore','ignore','pipe']});
  let err='';const timer=setTimeout(()=>p.kill('SIGKILL'),timeout);
  p.stderr.on('data',x=>err=(err+x.toString()).slice(-250));
  p.once('error',e=>{clearTimeout(timer);reject(e)});
  p.once('close',c=>{clearTimeout(timer);c===0?resolve():reject(Error('ffmpeg exited '+c+' '+err))});
 });
}
export async function verifyLiveVideo(){
 if(!videoConfigured()){console.log('[studio-video-live-qa] FINAL SKIPPED disabled');return;}
 const dir=await mkdtemp(path.join(os.tmpdir(),'gstudio-video-one-shot-'));
 try{
  const image=path.join(dir,'reference.jpg');
  await ffmpeg(['-y','-f','lavfi','-i','color=c=0x213c58:s=720x1280:r=1','-frames:v','1','-update','1',image]);
  const result=await callVideoProvider({
   referenceFile:image,duration:1,
   prompt:'Vertical cinematic shot of a quiet midnight laboratory, the camera slowly pushes forward towards the center of the room, subtle atmospheric haze and soft lighting.'
  });
  const mp4=await downloadVideo(result.url);
  const target=path.join(dir,'test.mp4');await writeFile(target,mp4);
  const header=mp4.subarray(4,8).toString('ascii');
  if(header!=='ftyp'||mp4.length<1000)throw Error('Invalid MP4');
  console.log('[studio-video-live-qa] FINAL PASS real video, downloaded '+mp4.length+' bytes, estimated billing <=$0.06');
 }catch(error){
  const detail=String(error?.message||error).replace(/Bearer\s+\S+/gi,'[redacted]').replace(/[a-f0-9]{32,}/gi,'[redacted-id]').slice(0,200);
  console.error('[studio-video-live-qa] FINAL FAIL '+detail);
 }finally{await rm(dir,{recursive:true,force:true}).catch(()=>{});}
}
