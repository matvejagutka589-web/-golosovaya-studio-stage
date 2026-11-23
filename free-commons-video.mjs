// Genuine public-domain/CC BY moving footage from Wikimedia Commons.
// Zero paid APIs. Downloads are bounded, host-locked, and transcode to MP4
// so the Studio's existing per-scene FFmpeg renderer can use actual motion.
// A clip's metadata DOES NOT prove it shows the described historical scene.
import {spawn} from 'node:child_process';
import {readFile,stat} from 'node:fs/promises';

const API='https://commons.wikimedia.org/w/api.php';
const USER_AGENT='GolosovayaStudio/0.5 (archival-video; https://studio-ffmpeg-production.up.railway.app/video.html)';
const MAX_DOWNLOAD=36*1024*1024;
const CACHE_MS=10*60*1000;
const cache=new Map();
const strip=value=>String(value||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,250);
const infoValue=(image,key)=>strip(image?.extmetadata?.[key]?.value);
const validTitle=title=>typeof title==='string'&&title.length<185&&
 /^File:[^\\/?#<>\x00-\x1f]{3,170}\.(?:webm|ogv)$/i.test(title)&&!title.includes('..');
const legal=license=>/^(?:Public domain|CC0(?:\s*1\.0)?|Public Domain Mark(?:\s*1\.0)?|PDM(?:\s*1\.0)?|CC BY (?:2\.0|2\.5|3\.0|4\.0)(?: (?:[a-z]{2}(?:-[a-z]{2})?|unported))?)$/i.test(license);
const uploader=url=>{
 try{
  const u=new URL(url);
  return u.protocol==='https:'&&u.hostname==='upload.wikimedia.org'&&
   u.pathname.startsWith('/wikipedia/commons/')&&!u.username&&!u.password&&
   /\.(?:webm|ogv)$/i.test(decodeURIComponent(u.pathname))?u.href:null;
 }catch{return null;}
};
const pageUrl=title=>'https://commons.wikimedia.org/wiki/'+encodeURIComponent(title.replaceAll(' ','_')).replace(/%3A/i,':');
function parsePage(page){
 const ii=page?.imageinfo?.[0],license=infoValue(ii,'LicenseShortName');
 if(!validTitle(page?.title)||!ii||!legal(license))return null;
 if(!['video/webm','video/ogg','application/ogg'].includes(ii.mime))return null;
 if(Number(ii.size)<2500||Number(ii.size)>MAX_DOWNLOAD)return null;
 const url=uploader(ii.url);
 if(!url)return null;
 return {title:page.title,sourceUrl:pageUrl(page.title),downloadUrl:url,
  creator:infoValue(ii,'Artist')||infoValue(ii,'Credit')||'Wikimedia Commons',
  license,licenseUrl:infoValue(ii,'LicenseUrl'),attributionRequired:/^CC BY /i.test(license),
  format:/\.webm$/i.test(page.title)?'webm':'ogv',
  sizeBytes:ii.size,width:Number(ii.width)||null,height:Number(ii.height)||null,
  description:infoValue(ii,'ImageDescription')};
}
export function selectCommonsVideos(payload,{limit=9}={}){
 const pages=payload?.query?.pages;
 if(!Array.isArray(pages))return [];
 const items=[],seen=new Set();
 for(const page of pages){
  const video=parsePage(page);
  if(!video||seen.has(video.title))continue;
  seen.add(video.title);items.push(video);
  if(items.length>=limit)break;
 }
 return items;
}
function validateTerm(term){
 const query=String(term||'').replace(/\s+/g,' ').trim();
 if(query.length<3||query.length>125||/[<>\x00-\x1f]/.test(query))
  throw Error('Запрос видео должен содержать от 3 до 125 символов');
 return query;
}
async function mediaWiki(params,fetchImpl=fetch){
 const url=new URL(API);
 for(const [k,v] of Object.entries(params))url.searchParams.set(k,String(v));
 for(const [k,v] of Object.entries({action:'query',format:'json',formatversion:2,
  prop:'imageinfo',iiprop:'url|mime|size|extmetadata',
  iiextmetadatafilter:'LicenseShortName|LicenseUrl|Artist|Credit|ImageDescription'}))
   url.searchParams.set(k,v);
 const ctrl=new AbortController();
 const timer=setTimeout(()=>ctrl.abort(),16000);
 try{
  const res=await fetchImpl(url.href,{headers:{'User-Agent':USER_AGENT,
   'Accept':'application/json'},redirect:'error',signal:ctrl.signal});
  if(res.status===429||res.status===503)throw Error('Wikimedia ограничила загрузку хроники');
  if(!res.ok)throw Error('Wikimedia HTTP '+res.status);
  if(Number(res.headers?.get?.('content-length')||0)>220000)throw Error('Большой ответ Wikimedia');
  const raw=await res.text();
  if(raw.length>220000)throw Error('Большой ответ Wikimedia');
  const json=JSON.parse(raw);
  if(json.error)throw Error('Wikimedia API '+strip(json.error.info||json.error.code));
  return json;
 }finally{clearTimeout(timer);}
}
export async function searchCommonsVideos(term,{fetchImpl=fetch}={}){
 const q=validateTerm(term),key=q.toLowerCase(),now=Date.now();
 if(cache.has(key)&&now-cache.get(key).time<CACHE_MS)return cache.get(key).items;
 const params={generator:'search',gsrsearch:q+' filetype:video',gsrnamespace:6,gsrlimit:35};
 const response=await mediaWiki(params,fetchImpl);
 const items=selectCommonsVideos(response);
 cache.set(key,{time:now,items});
 if(cache.size>18)cache.delete(cache.keys().next().value);
 return items;
}
export async function resolveCommonsVideo(title,{fetchImpl=fetch}={}){
 if(!validTitle(title))throw Error('Недопустимое имя видеофайла архива');
 const res=await mediaWiki({titles:title},fetchImpl);
 const found=selectCommonsVideos(res,{limit:1})[0];
 if(!found||found.title.replaceAll('_',' ').toLowerCase()!==title.replaceAll('_',' ').toLowerCase())
  throw Error('Хроника отсутствует или лицензия/формат не подходят');
 return found;
}
export async function downloadCommonsVideo(item,{fetchImpl=fetch}={}){
 const url=uploader(item?.downloadUrl);
 if(!url||!validTitle(item?.title)||!legal(item.license))throw Error('Недостоверный источник видео');
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),36000);
 try{
  const response=await fetchImpl(url,{headers:{'User-Agent':USER_AGENT,
   Accept:'video/webm,video/ogg,application/ogg'},redirect:'error',signal:ctl.signal});
  if(!response.ok)throw Error('Ошибка скачивания хроники: HTTP '+response.status);
  if(Number(response.headers?.get?.('content-length')||0)>MAX_DOWNLOAD)
   throw Error('Видео Commons больше безопасного лимита 36 МБ');
  const buffers=[];let total=0;
  for await(const chunk of response.body){
   total+=chunk.byteLength;
   if(total>MAX_DOWNLOAD)throw Error('Архивное видео превышает лимит 36 МБ');
   buffers.push(Buffer.from(chunk));
  }
  const bytes=Buffer.concat(buffers);
  const ogg=bytes.subarray(0,4).toString('ascii')==='OggS';
  const webm=bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
  if(bytes.length<2500||!((item.format==='webm'&&webm)||(item.format==='ogv'&&ogg)))
   throw Error('Wikimedia вернула не видеоконтейнер WebM/OGV');
  return bytes;
 }finally{clearTimeout(timer);}
}
export function validateExtractWindow(startSeconds,clipSeconds){
 const start=Number(startSeconds),duration=Number(clipSeconds);
 if(!Number.isFinite(start)||start<0||start>100||!Number.isFinite(duration)||
  duration<2||duration>7)throw Error('Фрагмент хроники: начало 0–100 секунд, длина 2–7 секунд');
 return {start,duration};
}
export async function transcodeCommonsExcerpt(source,destination,
 {startSeconds=0,clipSeconds=4,spawnImpl=spawn,timeoutMs=90000}={}){
 const w=validateExtractWindow(startSeconds,clipSeconds);
 if(typeof source!=='string'||typeof destination!=='string'||!source||!destination||source===destination)
  throw Error('Неверные пути для безопасного транскодирования');
 const args=['-hide_banner','-loglevel','error','-y','-nostdin','-ss',String(w.start),
  '-i',source,'-t',String(w.duration),'-an',
  '-vf','fps=30,scale=-2:480:flags=bicubic,setsar=1',
  '-c:v','libx264','-preset','veryfast','-crf','23','-threads','2',
  '-pix_fmt','yuv420p','-movflags','+faststart',destination];
 await new Promise((resolve,reject)=>{
  let child;let finished=false;let message='';
  const settle=error=>{if(finished)return;finished=true;clearTimeout(timer);error?reject(error):resolve()};
  const timer=setTimeout(()=>{child?.kill('SIGKILL');settle(Error('Время перекодирования хроники истекло'));},timeoutMs);
  try{
   child=spawnImpl('ffmpeg',args,{stdio:['ignore','ignore','pipe']});
   child.stderr.on('data',data=>message=(message+String(data)).slice(-480));
   child.once('error',e=>settle(e));
   child.once('close',code=>settle(code===0?null:Error('FFmpeg: '+message)));
  }catch(error){settle(error);}
 });
 const content=await readFile(destination);
 const st=await stat(destination);
 if(st.size<2500||st.size>12*1024*1024||content.subarray(4,8).toString('ascii')!=='ftyp')
  throw Error('Не удалось проверить выходной MP4');
 return {bytes:st.size,format:'mp4',startSeconds:w.start,clipSeconds:w.duration,
  originalSoundRemoved:true,aiCalls:0};
}
