/* Private one-time transfer of a WAV from free TTS to the montage editor.
   IndexedDB stays within this origin; there are no network requests or APIs. */
(function(root){
'use strict';
const DB='golosovaya-transfer-v1', STORE='pending', KEY='next-voice';
const MAX_BYTES=35*1024*1024, TTL_MS=2*60*60*1000;
function connect(){
 return new Promise((resolve,reject)=>{
  if(!root.indexedDB){reject(Error('Локальное хранилище недоступно'));return;}
  const req=root.indexedDB.open(DB,1);
  req.onupgradeneeded=()=>{req.result.createObjectStore(STORE);};
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error||Error('Не удалось открыть хранилище'));
 });
}
async function request(mode,action){
 const db=await connect();
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction(STORE,mode);
   const req=action(tx.objectStore(STORE));
   let value;
   if(req){req.onsuccess=()=>{value=req.result;};}
   tx.oncomplete=()=>resolve(value);
   tx.onerror=()=>reject(tx.error||Error('Ошибка сохранения'));
   tx.onabort=()=>reject(tx.error||Error('Операция отменена'));
  });
 }finally{db.close();}
}
async function save(blob,filename,text){
 if(!(blob instanceof Blob)||blob.size<128||blob.size>MAX_BYTES)
  throw Error('Аудио слишком большое или пустое');
 if(!/^golosovaya-(denis|dmitri)\.wav$/.test(filename))
  throw Error('Некорректное имя озвучки');
 const payload={blob,filename,text:String(text||'').replace(/\s+/g,' ').slice(0,2500),created:Date.now()};
 await request('readwrite',store=>store.put(payload,KEY));
}
async function remove(){await request('readwrite',store=>store.delete(KEY));}
async function load(){return request('readonly',store=>store.get(KEY));}
async function transfer(){
 const status=document.getElementById('voice-transfer-status');
 const voice=document.getElementById('voice');
 if(!voice||!status)return false;
 try{
  const entry=await load();
  if(!entry){status.textContent='Нет подготовленной озвучки. Создай её в разделе «Озвучка».';return false;}
  if(!entry.created||Date.now()-entry.created>TTL_MS){
   await remove();status.textContent='Прошлая озвучка устарела. Создай новую.';return false;
  }
  if(!(entry.blob instanceof Blob)||entry.blob.size>MAX_BYTES||
     !/^golosovaya-(denis|dmitri)\.wav$/.test(entry.filename))
   throw Error('Данные файла не прошли проверку');
  if(typeof DataTransfer!=='function'||typeof File!=='function')
   throw Error('Автоподстановка не поддерживается браузером');
  const dt=new DataTransfer();
  dt.items.add(new File([entry.blob],entry.filename,{type:'audio/wav'}));
  voice.files=dt.files;
  if(!voice.files||voice.files.length!==1)throw Error('Файл не добавился');
  voice.dispatchEvent(new Event('change',{bubbles:true}));
  const script=document.getElementById('script-text');
  if(script&&!script.value.trim()&&entry.text)script.value=entry.text;
  await remove();
  status.textContent='✓ WAV подставлен. Добавь изображения и создай видео.';
  return true;
 }catch(error){
  status.textContent='Не получилось передать WAV: '+String(error.message||error).slice(0,160)+'. Скачай его и выбери вручную.';
  return false;
 }
}
root.__golosovayaVoiceTransfer=Object.freeze({save,transfer});
document.addEventListener('DOMContentLoaded',()=>{
 const button=document.getElementById('voice-transfer-retry');
 if(button)button.addEventListener('click',transfer);
 if(button&&new URL(root.location.href).searchParams.get('importVoice')==='1')transfer();
});
})(window);
