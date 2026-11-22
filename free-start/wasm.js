// Rebuild split static FFmpeg WebAssembly only when user requests MP4.
// No user audio/images/video are uploaded to any host. Chunks are first-party.
(function(root){
'use strict';
const HEX=/^[0-9a-f]{64}$/;
const PART=/^part-\d{2}\.wasmchunk$/;
function validateManifest(m){
 if(!m||m.schema!=='golosovaya-free-wasm-chunks-v1'||
   m.package!=='@ffmpeg/core@0.12.10'||!HEX.test(m.sha256||'')||
   !Number.isSafeInteger(m.sizeBytes)||m.sizeBytes<1024*1024||
   m.sizeBytes>70*1024*1024||
   !Array.isArray(m.chunks)||m.chunks.length<2||m.chunks.length>5)
  throw Error('Некорректный манифест бесплатного FFmpeg.wasm.');
 let total=0;const seen=new Set();
 for(const ch of m.chunks){
  if(!ch||!PART.test(ch.file||'')||seen.has(ch.file)||
   !Number.isSafeInteger(ch.sizeBytes)||ch.sizeBytes<10000||
   ch.sizeBytes>16*1024*1024)
   throw Error('Некорректная часть FFmpeg.wasm.');
  total+=ch.sizeBytes;seen.add(ch.file);
 }
 if(total!==m.sizeBytes)
  throw Error('Размер частей FFmpeg не совпадает с заявленным.');
 return true;
}
async function assemble(m,loadPart,{cryptoImpl=crypto,onProgress=()=>{}}={}){
 validateManifest(m);
 if(typeof loadPart!=='function')throw Error('Нужен локальный загрузчик частей WASM.');
 const bytes=new Uint8Array(m.sizeBytes);
 let offset=0;
 for(const [i,part] of m.chunks.entries()){
  const data=await loadPart(part.file);
  const chunk=data instanceof Uint8Array?data:new Uint8Array(data);
  if(chunk.length!==part.sizeBytes)
   throw Error('Часть '+part.file+' FFmpeg.wasm загружена не полностью.');
  bytes.set(chunk,offset);offset+=chunk.length;
  onProgress((i+1)/m.chunks.length);
 }
 if(!cryptoImpl?.subtle?.digest)
  throw Error('Этот браузер не может проверить хеш FFmpeg.wasm.');
 const hash=new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',bytes));
 const actual=Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('');
 if(actual!==m.sha256)
  throw Error('Хеш FFmpeg.wasm не совпал. Конвертация остановлена.');
 return bytes;
}
async function loadLocalWasm({
 baseURL=new URL('./vendor/core/',location.href).href,
 fetcher=fetch,
 cryptoImpl=crypto,
 onProgress=()=>{}
}={}){
 const base=new URL(baseURL,location.href);
 if(base.origin!==location.origin)
  throw Error('FFmpeg.wasm должен загружаться с этого же сайта.');
 const r=await fetcher(new URL('chunks.json',base),{cache:'force-cache'});
 if(!r.ok)throw Error('Локальный FFmpeg.wasm ещё не установлен на этом хостинге. WebM можно скачать без конвертации.');
 const m=await r.json();
 return assemble(m,async name=>{
  const part=await fetcher(new URL(name,base),{cache:'force-cache'});
  if(!part.ok)throw Error('Не удалось загрузить бесплатный FFmpeg.wasm: '+name);
  return new Uint8Array(await part.arrayBuffer());
 },{cryptoImpl,onProgress});
}
root.__studioFreeWasm=Object.freeze({validateManifest,assemble,loadLocalWasm});
})(typeof window==='object'?window:globalThis);
