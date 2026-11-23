import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const modelCode=await readFile(new URL('../free-gpu-kit.js',import.meta.url),'utf8');
const uiCode=await readFile(new URL('../free-gpu-kit-ui.js',import.meta.url),'utf8');
const runner=await readFile(new URL('../gpu-zimage-runner.py',import.meta.url),'utf8');
function sample(){
 return {id:'gpu-studio-owner-2026',director:0,topic:'Secret railway history',
  style:'cinematic',concepts:[{world:'Dusty train station with archive papers',scenes:[
  {shot:'A railway worker opens the dark wooden office door'},
  {shot:'The elderly attendant examines papers beneath dim light'},
  {shot:'A young archivist walks down a long empty corridor'}
  ]}]};
}
function pngFile(number,bad=false){
 const bytes=new Uint8Array(128);
 bytes.set([137,80,78,71,13,10,26,10],0);
 bytes.set([73,72,68,82],12);
 const dv=new DataView(bytes.buffer);dv.setUint32(16,bad?1280:720,false);dv.setUint32(20,1280,false);
 return {name:'scene_'+String(number).padStart(2,'0')+'.png',type:'image/png',size:bytes.length,
  slice:()=>({arrayBuffer:async()=>bytes.slice(0,24).buffer})};
}
function jsonFile(manifest){
 const body=JSON.stringify(manifest);
 return {name:'studio-gpu-manifest.json',type:'application/json',size:body.length,text:async()=>body};
}
function setup({approval=true,existing=[],conflict=false,imageQuality=null}={}){
 const elements=new Map(),events=[],trace={confirm:0,uploads:0,assets:0,refresh:0,runner:0,revoke:0,downloaded:0,downloadedBytes:0};
 function el(tag='div'){
  const ev={};
  return {
   tagName:tag.toUpperCase(),id:'',style:{},children:[],disabled:false,textContent:'',value:'',
   checked:false,type:tag,files:[],events:ev,src:'',
   addEventListener(k,fn){ev[k]=fn;},append(...kids){this.children.push(...kids);},
   replaceChildren(){this.children=[];},click(){trace.downloaded++;},
   remove(){},setAttribute(){}
  };
 }
 function get(id){if(!elements.has(id))elements.set(id,el());return elements.get(id);}
 for(const id of ['gpu-kit-export','gpu-kit-import-files','gpu-kit-import-review','gpu-kit-import-discard','gpu-kit-status','gpu-kit-gallery'])get(id);
 const project=sample();
 const win={URL:{
   createObjectURL:blob=>{
    if(blob?.type==='application/zip')trace.downloadedBytes=blob.size;
    return 'blob:mock-'+(trace.downloaded++);
   },
   revokeObjectURL:()=>{trace.revoke++;}
 }};
 if(imageQuality)win.__studioImageQuality={inspectBlob:imageQuality};
 const doc={getElementById:get,createElement:el,body:{append:()=>{}}};
 const fetch=async(url,options={})=>{
  events.push({url:String(url),options});
  if(url==='/gpu-zimage-runner.py'){
   trace.runner++;return {ok:true,text:async()=>runner};
  }
  if(String(url).includes('/render/assets?')){
   trace.assets++;return {ok:true,json:async()=>({clips:existing})};
  }
  if(String(url).includes('/render/upload?')){
   assert.equal(options.method,'POST');
   assert.equal(options.headers['X-Video-Access'],'staging-code');
   assert.match(String(url),/ifAbsent=1/);
   if(conflict)return {ok:false,status:409,json:async()=>({error:'Occupied'})};
   trace.uploads++;return {ok:true,status:200,json:async()=>({ok:true})};
  }
  throw Error('Unexpected request '+String(url));
 };
 const confirm=()=>{trace.confirm++;return approval;};
 const fakeTimeout=()=>{};
 runInNewContext(modelCode,{window:win,TextEncoder,Uint8Array,DataView});
 runInNewContext(uiCode,{window:win,document:doc,URLSearchParams,fetch,Blob,Uint8Array,DataView,console,confirm,setTimeout:fakeTimeout});
 win.__studioGpuKitUI.init({
  getModel:()=>project,getCode:()=> 'staging-code',flash:()=>{},
  askCode:()=>{throw Error('Owner key missing');},refreshAssets:async()=>{trace.refresh++;}
 });
 return {win,project,el:get,events,trace};
}
test('load has no AI, GPU, network, or upload side effects',()=>{
 const s=setup();
 assert.equal(s.events.length,0);
 assert.equal(s.trace.uploads,0);
 assert.equal(s.el('gpu-kit-import-review').disabled,true);
});
test('one approved click exports real ZIP via browser without triggering GPUs or uploads',async()=>{
 const s=setup();
 const answer=await s.win.__studioGpuKitUI.exportKit();
 assert.equal(answer.ok,true);
 assert.equal(answer.scenes,3);
 assert.equal(s.trace.runner,1);
 assert.ok(s.trace.downloadedBytes>1500);
 assert.equal(s.trace.uploads,0);
 assert.equal(s.trace.confirm,1);
 assert.equal(s.events.filter(x=>x.url.includes('/render/upload')).length,0);
});
test('no consent means no downloads or provider requests',async()=>{
 const s=setup({approval:false});
 const answer=await s.win.__studioGpuKitUI.exportKit();
 assert.equal(answer.blocked,'declined');
 assert.equal(s.events.length,0);
});
test('matching manifest + 2 PNG creates review gallery without uploading',async()=>{
 const s=setup();
 const manifest=s.win.__studioGpuKit.manifest(s.project);
 s.el('gpu-kit-import-files').files=[jsonFile(manifest),pngFile(1),pngFile(3)];
 const result=await s.win.__studioGpuKitUI.review();
 assert.equal(result.prepared,2);
 assert.equal(s.el('gpu-kit-gallery').children.length,2);
 assert.equal(s.el('gpu-kit-import-review').disabled,false);
 assert.equal(s.trace.uploads,0);
 assert.equal(s.trace.assets,0);
});
test('approved import fills vacant slots, skips existing MP4 and uses ifAbsent guard',async()=>{
 const s=setup({existing:['0-1']});
 s.el('gpu-kit-import-files').files=[jsonFile(s.win.__studioGpuKit.manifest(s.project)),pngFile(1),pngFile(2),pngFile(3)];
 assert.equal((await s.win.__studioGpuKitUI.review()).prepared,3);
 const output=await s.win.__studioGpuKitUI.accept();
 assert.equal(output.uploaded,2);
 assert.equal(output.skipped,1);
 assert.equal(s.trace.uploads,2);
 assert.equal(s.trace.refresh,1);
 assert.equal(s.trace.confirm,1);
 const writes=s.events.filter(x=>x.url.includes('/render/upload?'));
 assert.equal(writes.length,2);
 assert.ok(writes.every(x=>x.url.includes('ifAbsent=1')));
});
test('concurrent modification causes 409 skip and never overwrites existing image',async()=>{
 const s=setup({conflict:true});
 s.el('gpu-kit-import-files').files=[jsonFile(s.win.__studioGpuKit.manifest(s.project)),pngFile(1)];
 await s.win.__studioGpuKitUI.review();
 const output=await s.win.__studioGpuKitUI.accept();
 assert.equal(output.uploaded,0);
 assert.equal(output.skipped,1);
 assert.equal(s.trace.uploads,0);
});
test('mismatched project or modified storyboard blocks import before any uploads',async()=>{
 const s=setup();
 const original=s.win.__studioGpuKit.manifest(s.project);
 s.project.concepts[0].scenes[0].shot='A DIFFERENT scene about a mysterious rooftop in a city';
 s.el('gpu-kit-import-files').files=[jsonFile(original),pngFile(1)];
 const invalid=await s.win.__studioGpuKitUI.review();
 assert.equal(invalid.prepared,0);
 assert.equal(s.trace.uploads,0);
 const a=setup();
 a.el('gpu-kit-import-files').files=[jsonFile(a.win.__studioGpuKit.manifest(a.project)),pngFile(1)];
 await a.win.__studioGpuKitUI.review();
 a.project.id='another-project-for-2026';
 assert.equal((await a.win.__studioGpuKitUI.accept()).blocked,'no-valid-review');
 assert.equal(a.trace.uploads,0);
});
test('invalid PNG dimensions and filenames are rejected before upload',async()=>{
 const s=setup();
 s.el('gpu-kit-import-files').files=[jsonFile(s.win.__studioGpuKit.manifest(s.project)),pngFile(1,true)];
 const r=await s.win.__studioGpuKitUI.review();
 assert.equal(r.prepared,0);
 assert.equal(s.trace.uploads,0);
 assert.match(s.el('gpu-kit-status').textContent,/720×1280/);
});
test('no manifest means no untrusted batch import',async()=>{
 const s=setup();
 s.el('gpu-kit-import-files').files=[pngFile(1)];
 const r=await s.win.__studioGpuKitUI.review();
 assert.equal(r.blocked,'manifest');
 assert.equal(s.trace.uploads,0);
});

test('GPU image review blocks automatically detected blank or near-duplicate images instead of uploading them',async()=>{
 let inspected=0;
 const q=async(file,prior)=>{
  inspected++;
  if(file.name==='scene_02.png')return {
   checked:true,critical:true,flags:['Похож на AI-кадр сцены 1'],
   fingerprint:'1'.repeat(64),similarScene:0
  };
  return {checked:true,critical:false,flags:[],fingerprint:'0'.repeat(64)};
 };
 const s=setup({imageQuality:q});
 const manifest=s.win.__studioGpuKit.manifest(s.project);
 s.el('gpu-kit-import-files').files=[jsonFile(manifest),pngFile(1),pngFile(2)];
 const result=await s.win.__studioGpuKitUI.review();
 assert.equal(result.prepared,2);
 assert.equal(inspected,2);
 const cards=s.el('gpu-kit-gallery').children;
 assert.equal(cards.length,2);
 const badCard=cards[1];
 assert.ok(badCard.children.some(x=>x.textContent?.includes('Технический брак')));
 const badCheckbox=badCard.children.find(x=>x.tagName==='LABEL')?.children[0];
 assert.equal(badCheckbox?.disabled,true);
 const accept=await s.win.__studioGpuKitUI.accept();
 assert.equal(accept.uploaded,1);
 assert.equal(s.trace.uploads,1);
 assert.match(s.el('gpu-kit-status').textContent,/1 кадр/);
});
test('GPU image review requires genuine image inspect before auto-approval when browser supports image decoder',async()=>{
 const s=setup({imageQuality:async()=>({checked:true,critical:true,flags:['Почти однотонный кадр'],fingerprint:'0'.repeat(64)})});
 s.el('gpu-kit-import-files').files=[jsonFile(s.win.__studioGpuKit.manifest(s.project)),pngFile(1)];
 const r=await s.win.__studioGpuKitUI.review();
 assert.equal(r.prepared,1);
 assert.equal(s.el('gpu-kit-import-review').disabled,true);
 const result=await s.win.__studioGpuKitUI.accept();
 assert.equal(result.blocked,'nothing-selected');
 assert.equal(s.trace.uploads,0);
});
