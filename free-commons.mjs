// Public-domain/CC0 photo discovery for Studio. This uses Wikimedia's
// anonymous Action API; it is NOT an AI generator and no API key is required.
// Always validate media licenses and the upload URL on the server.
const API='https://commons.wikimedia.org/w/api.php';
const USER_AGENT='GolosovayaStudio/0.3 (+https://studio-ffmpeg-production.up.railway.app/video.html)';
const cache=new Map();
const CACHE_MS=10*60*1000;
const MAX_BYTES=4*1024*1024;

const meta=(info,key)=>String(info?.extmetadata?.[key]?.value??'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,300);
const validFileName=title=>typeof title==='string'&&/^File:[^\\/?#<>\x00-\x1f]{3,165}\.(?:jpg|jpeg|png)$/i.test(title)&&!title.includes('..');
const validVideoName=title=>typeof title==='string'&&/^File:[^\\/?#<>\x00-\x1f]{3,170}\.(?:ogv|webm)$/i.test(title)&&!title.includes('..');
const publicDomainLicense=license=>/^(?:CC0(?:\s*1\.0)?|Public domain|Public Domain Mark(?:\s*1\.0)?|PDM(?:\s*1\.0)?)$/i.test(license);
const attributionLicense=license=>/^CC BY (?:2\.0|2\.5|3\.0|4\.0)(?: (?:[a-z]{2}(?:-[a-z]{2})?|unported))?$/i.test(license);
const permittedLicense=license=>publicDomainLicense(license)||attributionLicense(license);
const safeThumb=url=>{
 try{const u=new URL(url);return u.protocol==='https:'&&['upload.wikimedia.org','thumb.wikimedia.org'].includes(u.hostname)&&!u.port&&!u.username&&!u.password&&u.pathname.startsWith('/wikipedia/commons/')?u.href:null;}
 catch{return null;}
};
const sourceUrl=title=>'https://commons.wikimedia.org/wiki/'+encodeURIComponent(title.replace(/ /g,'_')).replace(/%3A/i,':');
function parsePage(page){
 const info=page?.imageinfo?.[0],license=meta(info,'LicenseShortName');
 if(!validFileName(page?.title)||!info||!permittedLicense(license))return null;
 if(info.mime!=='image/jpeg'&&info.mime!=='image/png')return null;
 if(info.width<320||info.height<320)return null;
 const url=safeThumb(info.thumburl||info.url);
 if(!url)return null;
 return {
  title:page.title,thumbUrl:url,pageUrl:sourceUrl(page.title),
  license,licenseUrl:meta(info,'LicenseUrl')||null,attributionRequired:attributionLicense(license),
  creator:meta(info,'Artist')||meta(info,'Credit')||'Wikimedia Commons',
  width:info.width,height:info.height
 };
}
export function selectCommonsMedia(payload,{limit=12}={}){
 const pages=payload?.query?.pages;
 if(!Array.isArray(pages))return [];
 const found=[],seen=new Set();
 for(const page of pages){
  const item=parsePage(page);
  if(!item||seen.has(item.title))continue;
  seen.add(item.title);
  found.push(item);
  if(found.length>=limit)break;
 }
 return found;
}
function validateTerm(term){
 const value=String(term||'').replace(/\s+/g,' ').trim();
 if(value.length<3||value.length>130||/[<>\x00-\x1f]/.test(value))throw Error('Поиск: введите от 3 до 130 символов');
 return value;
}
async function wikiRequest(params,fetchImpl=fetch){
 const url=new URL(API);
 for(const [key,value] of Object.entries(params))url.searchParams.set(key,String(value));
 url.searchParams.set('action','query');url.searchParams.set('format','json');url.searchParams.set('formatversion','2');
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),15000);
 try{
  const response=await fetchImpl(url.href,{
   headers:{'User-Agent':USER_AGENT,'Accept':'application/json'},redirect:'error',signal:ctrl.signal
  });
  if(response.status===429||response.status===503)throw Error('Wikimedia ограничила запросы — попробуйте позже');
  if(!response.ok)throw Error('Wikimedia API: HTTP '+response.status);
  const length=Number(response.headers?.get?.('content-length')||0);
  if(length>180000)throw Error('Слишком большой ответ архива');
  const text=await response.text();
  if(text.length>180000)throw Error('Слишком большой ответ архива');
  const data=JSON.parse(text);
  if(data.error)throw Error('Wikimedia: '+String(data.error.info||data.error.code).slice(0,100));
  return data;
 }finally{clearTimeout(timeout);}
}
const IMAGE_PROPERTIES={prop:'imageinfo',iiprop:'url|mime|size|extmetadata',iiurlwidth:'900',iiextmetadatafilter:'LicenseShortName|LicenseUrl|Artist|Credit'};
export async function searchCommons(term,{fetchImpl=fetch}={}){
 const query=validateTerm(term),key=query.toLowerCase(),now=Date.now();
 const hit=cache.get(key);
 if(hit&&now-hit.at<CACHE_MS)return hit.items;
 const request={generator:'search',gsrsearch:query,gsrnamespace:'6',gsrlimit:'25',...IMAGE_PROPERTIES};
 const first=await wikiRequest(request,fetchImpl);
 let items=selectCommonsMedia(first);
 const next=Number(first?.continue?.gsroffset);
 if(items.length<4&&Number.isSafeInteger(next)&&next>0&&next<=150){
  // One additional page on sparse results, still strictly bounded and cached.
  try{
   const second=await wikiRequest({...request,gsroffset:String(next)},fetchImpl);
   const seen=new Set(items.map(x=>x.title));
   for(const item of selectCommonsMedia(second)){
    if(!seen.has(item.title)){items.push(item);seen.add(item.title);}
    if(items.length>=12)break;
   }
  }catch(error){
   // Do not throw away already licensed photos because pagination failed.
   if(!items.length)throw error;
  }
 }
 cache.set(key,{items,at:now});
 if(cache.size>36)cache.delete(cache.keys().next().value);
 return items;
}
// Read-only one-shot diagnostics used only by explicitly enabled staging QA.
export async function inspectCommonsSearch(term,{fetchImpl=fetch}={}){
 const query=validateTerm(term);
 const result=await wikiRequest({
  generator:'search',gsrsearch:query,gsrnamespace:'6',gsrlimit:'12',...IMAGE_PROPERTIES
 },fetchImpl);
 const pages=Array.isArray(result?.query?.pages)?result.query.pages:[];
 const licenseCounts={};let imageInfo=0,urls=0,geometry=0;
 for(const page of pages){
  const info=page?.imageinfo?.[0];
  if(!info)continue;
  imageInfo++;
  const licence=meta(info,'LicenseShortName')||'(missing)';
  licenseCounts[licence]=(licenseCounts[licence]||0)+1;
  if(info.thumburl||info.url)urls++;
  if(Number(info.width)>0&&Number(info.height)>0)geometry++;
 }
 return {query,pageCount:pages.length,imageInfo,urls,geometry,licenseCounts,approved:selectCommonsMedia(result).length};
}
export async function resolveCommonsPhoto(title,{fetchImpl=fetch}={}){
 if(!validFileName(title))throw Error('Недопустимое имя файла Wikimedia Commons');
 const json=await wikiRequest({titles:title,...IMAGE_PROPERTIES},fetchImpl);
 const item=selectCommonsMedia(json,{limit:1})[0];
 if(!item||item.title.toLowerCase().replaceAll('_',' ')!==title.toLowerCase().replaceAll('_',' '))
  throw Error('Архивный кадр не найден или лицензия не разрешена для этого проекта');
 return item;
}
export function validateImageBytes(bytes){
 const value=Buffer.from(bytes);
 if(value.length<500||value.length>MAX_BYTES)throw Error('Архивное изображение слишком большое или пустое');
 const jpg=value[0]===0xff&&value[1]===0xd8&&value[2]===0xff;
 const png=value.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 if(!jpg&&!png)throw Error('Wikimedia вернула не JPEG/PNG');
 return jpg?'jpg':'png';
}
export async function downloadCommonsPhoto(item,{fetchImpl=fetch}={}){
 const url=safeThumb(item?.thumbUrl);
 if(!url)throw Error('Недопустимый адрес изображения');
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),20000);
 try{
  const response=await fetchImpl(url,{
   headers:{'User-Agent':USER_AGENT,'Accept':'image/jpeg,image/png'},redirect:'error',signal:ctrl.signal
  });
  if(!response.ok)throw Error('Не удалось скачать кадр Wikimedia: HTTP '+response.status);
  const length=Number(response.headers?.get?.('content-length')||0);
  if(length>MAX_BYTES)throw Error('Размер архивного кадра превышает 4 МБ');
  const chunks=[];let size=0;
  for await(const part of response.body){
   size+=part.byteLength;
   if(size>MAX_BYTES)throw Error('Размер архивного кадра превышает 4 МБ');
   chunks.push(Buffer.from(part));
  }
  const bytes=Buffer.concat(chunks);
  return {bytes,extension:validateImageBytes(bytes)};
 }finally{clearTimeout(timeout);}
}
export function commonsCredits(clips){
 const result=[];
 for(const [slot,clip] of Object.entries(clips||{})){
  if(!(clip?.source==='commons'||clip?.source==='commons-video'||clip?.source==='parallax'&&clip?.originSource==='commons')||!(validFileName(clip.sourceTitle)||validVideoName(clip.sourceTitle))||!clip.sourcePage)continue;
  result.push({
   scene:slot,title:clip.sourceTitle,sourcePage:clip.sourcePage,
   medium:clip.source==='commons-video'?'genuine-video':'archival-photograph',
   license:clip.license,licenseUrl:clip.licenseUrl||null,attributionRequired:attributionLicense(clip.license),creator:clip.creator||'Wikimedia Commons'
  });
 }
 return result.sort((a,b)=>a.scene.localeCompare(b.scene,undefined,{numeric:true}));
}
