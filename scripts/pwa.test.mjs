import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inflateSync} from 'node:zlib';
import vm from 'node:vm';
import {createPwaIcon} from '../pwa-icon.mjs';
const cwd=new URL('../',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('manifest.webmanifest',cwd),'utf8'));
test('manifest is installable and the Android share target accepts audio files only',()=>{
 assert.equal(manifest.display,'standalone');
 assert.equal(manifest.scope,'/');
 assert.equal(manifest.share_target.method,'POST');
 assert.equal(manifest.share_target.enctype,'multipart/form-data');
 assert.equal(manifest.share_target.action,'/share-voice');
 assert.deepEqual(manifest.share_target.params.files.map(x=>x.name),['audio']);
 assert.ok(manifest.share_target.params.files[0].accept.includes('audio/*'));
 for(const size of [192,512]){
  assert.ok(manifest.icons.some(icon=>icon.sizes===size+'x'+size));
 }
});
test('PWA PNGs are real RGBA icons with correct dimensions',()=>{
 for(const size of [192,512]){
  const data=createPwaIcon(size);
  assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(data.subarray(12,16).toString('ascii'),'IHDR');
  assert.equal(data.readUInt32BE(16),size);
  assert.equal(data.readUInt32BE(20),size);
  const chunks=[];let offset=8;
  while(offset<data.length){
   const length=data.readUInt32BE(offset);const type=data.subarray(offset+4,offset+8).toString('ascii');
   if(type==='IDAT')chunks.push(data.subarray(offset+8,offset+8+length));
   offset+=12+length;
  }
  assert.equal(inflateSync(Buffer.concat(chunks)).length,size*(size*4+1));
 }
});
function emulateWorker(){
 const script=readFile(new URL('voice-share-sw.js',cwd),'utf8');
 const stored=new Map(),handlers=new Map(),scope='https://studio.example.test/';
 const listeners={};
 const db={
  objectStoreNames:{contains:()=>true},
  close(){},
  transaction(){
   const transaction={
    objectStore:()=>({
     put:(value,key)=>{
      stored.set(key,value);
      queueMicrotask(()=>transaction.oncomplete?.());
     }
    })
   };
   return transaction;
  }
 };
 const indexedDB={open:()=>{
  const request={result:db};
  queueMicrotask(()=>request.onsuccess?.());
  return request;
 }};
 const self={
  location:{origin:'https://studio.example.test'},
  registration:{scope},
  addEventListener:(key,fn)=>{listeners[key]=fn},
  skipWaiting:()=>Promise.resolve(),
  clients:{claim:()=>Promise.resolve()}
 };
 const context={self,indexedDB,URL,Response,queueMicrotask};
 return {execute:async()=>{
  vm.runInNewContext(await script,context,{timeout:1500});
  return listeners;
 },stored,listeners};
}
test('share target stores one voice file in local IndexedDB and redirects same origin',async()=>{
 const {execute,stored}=emulateWorker();
 const listeners=await execute();
 const file={name:'narration.wav',size:4000,type:'audio/wav'};
 let reply;
 listeners.fetch({
  request:{method:'POST',url:'https://studio.example.test/share-voice',
   formData:async()=>({get:(name)=>name==='audio'?file:null})},
  respondWith(p){reply=p}
 });
 const response=await reply;
 assert.equal(response.status,303);
 assert.equal(response.headers.get('location'),'https://studio.example.test/video.html?voiceShare=received');
 assert.equal(stored.get('pending').filename,'narration.wav');
 assert.equal(stored.get('pending').size,4000);
});
test('share target rejects non-audio and oversized shares',async()=>{
 const {execute,stored}=emulateWorker();const listeners=await execute();
 for(const file of [{name:'malware.exe',type:'application/octet-stream',size:1000},{name:'giant.wav',type:'audio/wav',size:50*1024*1024}]){
  let promise;
  listeners.fetch({request:{method:'POST',url:'https://studio.example.test/share-voice',
   formData:async()=>({get:()=>file})},respondWith(p){promise=p}});
  const res=await promise;
  assert.equal(res.status,303);
  assert.ok(res.headers.get('location').includes('voiceShare='));
  assert.equal(stored.has('pending'),false);
 }
});
