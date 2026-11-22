// Same-origin IndexedDB inbox shared with voice-share-sw.js.
// Audio never leaves this device until Studio uploads through X-Video-Access.
(() => {
 'use strict';
 const DB='golosovaya-studio-voice-inbox-v1', STORE='audio', LIMIT=40*1024*1024;
 let openPromise=null, installPrompt=null;
 const copy=(value)=>String(value||'').slice(0,140);
 function open(){
  if(openPromise)return openPromise;
  openPromise=new Promise(resolve=>{
   if(!('indexedDB' in window)){resolve(null);return;}
   let req;try{req=indexedDB.open(DB,1);}catch{resolve(null);return;}
   req.onupgradeneeded=()=>{
    if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE);
   };
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>resolve(null);req.onblocked=()=>resolve(null);
  });
  return openPromise;
 }
 async function read(key){
  const db=await open();if(!db)return null;
  return new Promise(resolve=>{
   try{const req=db.transaction(STORE,'readonly').objectStore(STORE).get(key);
    req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>resolve(null);
   }catch{resolve(null);}
  });
 }
 async function transact(task){
  const db=await open();if(!db)return false;
  return new Promise(resolve=>{
   try{
    const tx=db.transaction(STORE,'readwrite');
    task(tx.objectStore(STORE));
    tx.oncomplete=()=>resolve(true);
    tx.onerror=()=>resolve(false);
    tx.onabort=()=>resolve(false);
   }catch{resolve(false);}
  });
 }
 const keyFor=(project)=>'backup:'+String(project||'').slice(0,80);
 function valid(record){
  const blob=record?.blob;
  return !!(blob&&typeof blob.size==='number'&&blob.size>=80&&blob.size<=LIMIT
   &&record?.filename&&typeof record.filename==='string');
 }
 async function pending(){const entry=await read('pending');return valid(entry)?entry:null;}
 async function backup(projectId){const entry=await read(keyFor(projectId));return valid(entry)?entry:null;}
 async function remember(projectId,file){
  if(!projectId||!file||!file.size||file.size>LIMIT)return false;
  const record={
   blob:file,filename:copy(file.name||'golosovaya-voice.wav'),type:copy(file.type),
   size:file.size,createdAt:Date.now(),source:'backup'
  };
  return transact(store=>store.put(record,keyFor(projectId)));
 }
 async function promote(projectId){
  const entry=await pending();
  if(!entry)return false;
  return transact(store=>{
   store.put({...entry,source:'backup'},keyFor(projectId));
   store.delete('pending');
  });
 }
 async function clearPending(){return transact(store=>store.delete('pending'));}
 async function clearBackup(projectId){return transact(store=>store.delete(keyFor(projectId)));}
 async function register(){
  if(!('serviceWorker' in navigator)||location.protocol!=='https:')return false;
  try{await navigator.serviceWorker.register('/voice-share-sw.js',{scope:'/',updateViaCache:'none'});return true;}
  catch{return false;}
 }
 async function install(){
  if(!installPrompt)return false;
  const event=installPrompt;installPrompt=null;
  try{await event.prompt();await event.userChoice;return true;}catch{return false;}
 }
 window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();installPrompt=event;
  const button=document.getElementById('render-install-pwa');
  if(button)button.hidden=false;
 });
 window.addEventListener('appinstalled',()=>{
  installPrompt=null;
  const button=document.getElementById('render-install-pwa');if(button)button.hidden=true;
 });
 window.__studioVoiceInbox={
  pending,backup,remember,promote,clearPending,clearBackup,register,install,
  get canInstall(){return !!installPrompt;}
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{register();},{once:true});
 else register();
})();
