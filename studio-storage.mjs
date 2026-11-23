// Persistent staging metadata. Files remain in the Railway-mounted folder.
 // Only the owner's existing access-code-protected routes can read a project.
import path from 'node:path';
import {existsSync,readFileSync} from 'node:fs';
import {writeFile,rename} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';

const active=new Set(['QUEUED','PROCESSING','CHECKING','TRANSCRIBING','SPEAKING','IN_QUEUE','IN_PROGRESS','SAVING']);
const safeId=id=>typeof id==='string' && /^[\w-]{10,80}$/.test(id);
const ownFile=(file,root)=>typeof file==='string' && path.dirname(file)===root && existsSync(file);
const object=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};
const recoverJob=(raw,label)=>{
 const job={...object(raw)};
 if(active.has(job.status)){
  job.status='FAILED';
  job.detail='Сервер перезапущен во время обработки '+label+'. Запусти обработку повторно.';
  job.error=job.detail;
  job.updatedAt=new Date().toISOString();
 }
 return job;
};

export function loadProjectState(id,root){
 if(!safeId(id))return null;
 try{
  const file=path.join(root,id+'-state.json');
  const st=readFileSync(file);
  if(st.length>1024*1024)return null;
  const saved=JSON.parse(st.toString('utf8'));
  if(saved?.version!==1||saved.id!==id)return null;
  const files={};
  for(const kind of ['voice','music','subtitle']){
   if(ownFile(saved.files?.[kind],root))files[kind]=saved.files[kind];
  }
  const clips={},formats={};
  for(const [key,clip] of Object.entries(object(saved.clips))){
   if(!/^[0-2]-(?:[0-9]|1[01])$/.test(key))continue;
   if(ownFile(clip?.path,root)&&['mp4','jpg','png'].includes(clip?.format)){
    clips[key]={...clip};formats[key]=clip.format;
   }
  }
  const images=new Map();
  for(const pair of Array.isArray(saved.images)?saved.images:[]){
   if(!Array.isArray(pair)||pair.length!==2)continue;
   const [key,item]=pair;
   if(typeof key==='string'&&key.startsWith('gstudio/v03/'+id+'/')&&
      ownFile(item?.path,root)&&['image/jpeg','image/png'].includes(item.mime)){
    images.set(key,{...item});
   }
  }
  const job=recoverJob(saved.job,'видео');
  const output=ownFile(saved.output,root)?saved.output:null;
  if(job.status==='COMPLETED'&&!output){
   job.status='FAILED';job.detail='Готовый файл отсутствует в хранилище';
  }
  const motionJobs={};
  for(const [key,raw] of Object.entries(object(saved.motionJobs))){
   if(!/^[0-2]-[0-9]$/.test(key))continue;
   const mj=recoverJob(raw,'анимации');
   if(mj.status==='COMPLETED'&&!ownFile(mj.path,root)){
    mj.status='FAILED';mj.error='Анимация отсутствует в хранилище';
   }
   motionJobs[key]=mj;
  }
  return {
   files,clips,formats,images,job,
   asrJob:recoverJob(saved.asrJob,'Whisper'),
   subtitleOrigin:saved.subtitleOrigin==='manual'?'manual':saved.subtitleOrigin==='whisper'?'whisper':null,
   voiceSource:files.voice?(saved.voiceSource==='espeak-ng'?'espeak-ng':'uploaded'):null,
   musicKind:files.music?(saved.musicKind==='procedural'?'procedural':'uploaded'):null,
   musicAttempts:Math.max(0,Math.min(4,Math.floor(Number(saved.musicAttempts)||0))),
   illustrationAttempts:Math.max(0,Math.min(18,Math.floor(Number(saved.illustrationAttempts)||0))),
   voiceUpdatedAt:files.voice&&typeof saved.voiceUpdatedAt==='string'?saved.voiceUpdatedAt:null,
   output,
   imageAttempts:object(saved.imageAttempts),
   imageTotal:Math.max(0,Number(saved.imageTotal)||0),
   motionJobs,motionTotal:Math.max(0,Number(saved.motionTotal)||0)
  };
 }catch{return null;}
}

export async function saveProjectState(project,root){
 if(!safeId(project?.id))throw Error('Invalid project ID');
 const snapshot={
  version:1,id:project.id,files:project.files,clips:project.clips,formats:project.formats,
  images:[...project.images],job:project.job,asrJob:project.asrJob,
  subtitleOrigin:project.subtitleOrigin||null,voiceSource:project.voiceSource||null,
  voiceUpdatedAt:project.voiceUpdatedAt||null,
  musicKind:project.musicKind||null,musicAttempts:project.musicAttempts||0,
  illustrationAttempts:project.illustrationAttempts||0,
  output:project.output||null,
  imageAttempts:project.imageAttempts,imageTotal:project.imageTotal,
  motionJobs:project.motionJobs,motionTotal:project.motionTotal
 };
 const target=path.join(root,project.id+'-state.json');
 const interim=target+'.'+randomBytes(6).toString('hex')+'.tmp';
 await writeFile(interim,JSON.stringify(snapshot),{mode:0o600});
 await rename(interim,target);
}
