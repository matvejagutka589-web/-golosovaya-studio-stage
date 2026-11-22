// Owner-uploaded final MP4 delivery only; no GPU API, worker secret,
// external URL, public bucket or automatic client-side project access.
import path from 'node:path';
import {mkdir,writeFile,link,rm,stat,readFile} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';

export class DeliveryError extends Error {
 constructor(statusCode,message){super(message);this.name='DeliveryError';this.statusCode=statusCode;}
}
const fail=(code,message)=>{throw new DeliveryError(code,message);};
const ORDER=/^ord_[0-9a-f]{24}$/;
const MAX_BYTES=40*1024*1024;

export function validateVideoBytes(buffer){
 if(!Buffer.isBuffer(buffer)||buffer.length<4096||buffer.length>MAX_BYTES)
  fail(413,'Готовое MP4 должно занимать от 4 КБ до 40 МБ.');
 // ISO Base Media: ftyp at offset 4, length at byte 0.
 if(buffer.toString('ascii',4,8)!=='ftyp'||
  buffer.readUInt32BE(0)<16||buffer.readUInt32BE(0)>256)
  fail(415,'Неверная сигнатура MP4 (ftyp).');
 return true;
}
export async function probeMp4(file,{timeoutMs=9000}={}){
 const args=[
  '-v','error','-show_entries',
  'format=duration:stream=codec_type,codec_name,width,height,r_frame_rate',
  '-of','json',file
 ];
 const p=spawn('ffprobe',args,{stdio:['ignore','pipe','pipe']});
 let output='',error='',killed=false;
 const timer=setTimeout(()=>{killed=true;p.kill('SIGKILL');},timeoutMs);
 try{
  await new Promise((resolve,reject)=>{
   p.stdout.on('data',x=>{output+=x;if(output.length>50000)p.kill('SIGKILL');});
   p.stderr.on('data',x=>{error+=x;if(error.length>12000)p.kill('SIGKILL');});
   p.on('error',reject);
   p.on('close',code=>code===0?resolve():reject(Error('ffprobe failed: '+String(error).slice(0,100))));
  });
 }catch{
  fail(422,killed?'Видео слишком долго проверялось.':'FFprobe не смог разобрать MP4.');
 }finally{clearTimeout(timer);}
 let data;try{data=JSON.parse(output);}catch{fail(422,'Повреждённый ответ FFprobe.');}
 const video=(data?.streams||[]).find(x=>x.codec_type==='video');
 const hasAudio=(data?.streams||[]).some(x=>x.codec_type==='audio');
 const durationSeconds=Number(data?.format?.duration);
 const fpsValue=String(video?.r_frame_rate||'');
 const pair=/^(\d+)\/(\d+)$/.exec(fpsValue);
 const fps=pair&&Number(pair[2])>0?Number(pair[1])/Number(pair[2]):NaN;
 return {width:video?.width,height:video?.height,
  codec:video?.codec_name,hasAudio,durationSeconds,fps};
}
export function validateVideoMedia(media,expectedSeconds){
 if(!media||media.width!==720||media.height!==1280||
  media.codec!=='h264'||media.hasAudio!==true||
  !Number.isFinite(media.fps)||media.fps<20||media.fps>61||
  !Number.isFinite(media.durationSeconds)||media.durationSeconds<8||
  media.durationSeconds>90||Math.abs(media.durationSeconds-Number(expectedSeconds))>12)
  fail(422,'MP4 должен иметь 720×1280, H.264, аудио, 20–60 FPS и длительность заказа (±12 сек).');
 return media;
}
export async function createClientDeliverables({root,probe=probeMp4}={}){
 if(typeof root!=='string'||!path.isAbsolute(root))throw Error('Private absolute root required');
 const folder=path.join(root,'customer-deliveries');
 await mkdir(folder,{recursive:true,mode:0o700});
 const busy=new Set();
 const filename=orderId=>{
  if(typeof orderId!=='string'||!ORDER.test(orderId))fail(400,'Неверный ID клиентского заказа.');
  return path.join(folder,'golosovaya-'+orderId+'.mp4');
 };
 const publish=async({orderId,buffer,expectedSeconds,preflight,onCommitted}={})=>{
  const file=filename(orderId);
  if(busy.has(orderId))fail(409,'Для заказа уже идёт загрузка MP4.');
  if(typeof preflight!=='function'||typeof onCommitted!=='function')
   throw Error('Owner and ledger authorization are required');
  busy.add(orderId);
  let staged=null,created=false;
  try{
   await preflight();
   validateVideoBytes(buffer);
   const check=await stat(file).catch(error=>{
    if(error?.code==='ENOENT')return null;
    throw error;
   });
   if(check)fail(409,'MP4 уже загружен — перезапись запрещена.');
   staged=path.join(folder,'.'+orderId+'-'+randomBytes(8).toString('hex')+'.pending');
   await writeFile(staged,buffer,{mode:0o600,flag:'wx'});
   const media=validateVideoMedia(await probe(staged),expectedSeconds);
   const sha256=createHash('sha256').update(buffer).digest('hex');
   // Hard link is atomic and fails with EEXIST, unlike rename() which
   // replaces a pre-existing owner/client artifact on POSIX filesystems.
   try{await link(staged,file);created=true;}
   catch(error){if(error?.code==='EEXIST')fail(409,'MP4 уже загружен.');throw error;}
   const result=await onCommitted({
    orderId,sha256,bytes:buffer.length,
    width:media.width,height:media.height,codec:media.codec,
    durationSeconds:media.durationSeconds
   });
   return {orderId,sha256,bytes:buffer.length,
    verified:{width:media.width,height:media.height,codec:media.codec,
     durationSeconds:media.durationSeconds,hasAudio:true},result};
  }catch(error){
   if(created)await rm(file,{force:true}).catch(()=>{});
   throw error;
  }finally{
   if(staged)await rm(staged,{force:true}).catch(()=>{});
   busy.delete(orderId);
  }
 };
 const verifiedFile=async({orderId,expectedHash,expectedBytes}={})=>{
  const file=filename(orderId);
  if(!/^[0-9a-f]{64}$/.test(expectedHash||'')||
   !Number.isSafeInteger(expectedBytes)||expectedBytes<4096||expectedBytes>MAX_BYTES)
   fail(404,'Не найдена подтверждённая запись о готовом MP4.');
  const st=await stat(file).catch(()=>null);
  if(!st||!st.isFile()||st.size!==expectedBytes)
   fail(404,'Файл заказа недоступен или изменён.');
  // Detect bitrot or tampering before sharing a private customer result.
  const digest=createHash('sha256');
  for await(const chunk of createReadStream(file))digest.update(chunk);
  if(digest.digest('hex')!==expectedHash)
   fail(409,'Контрольная сумма результата не совпала с записью заказа.');
  return {file,bytes:st.size};
 };
 return Object.freeze({publish,verifiedFile});
}
