import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../free-image-batch-ui.js',import.meta.url),'utf8');
function setup({compatible=true,existing=[],confirmResult=true,prompts=null,conflict=false,networkError=false,recommendedBatchSize=null,criticalAt=[],upscaleSupported=true,upscaleError=false}={}){
 const nodes=new Map(),requests=[],trace={modelDownloads:0,images:0,confirms:0,revoke:0,assets:0,uploaded:0,refresh:0,created:0,upscales:0},
  checkedBoxes=[];
 function elt(tag='div'){
  const events={};
  const e={
   type:tag==='input'?'checkbox':tag,tagName:tag.toUpperCase(),
   style:{},value:'',id:'',checked:false,hidden:false,disabled:false,src:'',textContent:'',
   children:[],events,loading:'', 
   addEventListener(type,fn){events[type]=fn;},
   append(...items){this.children.push(...items);},
   replaceChildren(){this.children=[];}
  };
  if(tag==='input')checkedBoxes.push(e);
  return e;
 }
 function node(id){
  if(!nodes.has(id)){const e=elt();e.id=id;nodes.set(id,e);}return nodes.get(id);
 }
 for(const id of ['local-image-batch-status','local-image-batch-gallery','local-image-batch-start',
  'local-image-batch-stop','local-image-batch-accept','local-image-batch-clear'])node(id);
 const model={id:'janus-project-2026',director:0,topic:'Secret old railway station',
  concepts:[{scenes:Array.from({length:6},(_,i)=>({
   prompt:prompts?.[i]||'Cinematic reconstruction of an old railway station, scene '+(i+1)+', camera motion and people'
  }))}]};
 const blobs=()=>({type:'image/png',size:2400});
 const win={
  URL:{createObjectURL:()=>{trace.created++;return 'blob:image-'+trace.created;},
   revokeObjectURL:()=>{trace.revoke++;}},
  __studioImageQuality:{
   inspectBlob:async()=>{
    const k=trace.images-1;
    const critical=criticalAt.includes(k);
    return{checked:true,critical,flags:critical?['Почти однотонный кадр']:[],fingerprint:String(k).padStart(64,'0')};
   }
  },
  __studioImageUpscale:{
   available:()=>upscaleSupported,
   enhance:async(blob,{onProgress})=>{
    trace.upscales++;
    if(upscaleError)throw Error('Simulated Swin2SR GPU failure');
    onProgress('Refining image');
    return {blob:{type:'image/png',size:3000},source:'local-upscale',
     externalAIRequests:0,nativeWidth:768,width:720,height:1280};
   }
  },
  __studioLocalImage:{
   compatible:async()=>({supported:compatible,reason:'No WebGPU on Android',recommendedBatchSize}),
   status:()=>trace.images?'ready':'not_loaded',
   generate:async({prompt,onProgress})=>{
    trace.images++;trace.modelDownloads=1;
    onProgress('GPU ready, '+prompt.slice(0,12));
    return {source:'local-ai',externalAIRequests:0,blob:blobs(),
     nativeWidth:384,nativeHeight:384};
   }
  }
 };
 const fetch=async(url,options={})=>{
  requests.push({url:String(url),options});
  if(String(url).includes('/render/assets?')){
   trace.assets++;
   return {ok:true,status:200,json:async()=>({clips:existing})};
  }
  if(String(url).includes('/render/upload?')){
   assert.equal(options.headers['X-Video-Access'],'private-studio');
   assert.equal(options.headers['Content-Type'],'image/png');
   assert.match(url,/ifAbsent=1/);
   if(conflict)return{ok:false,status:409,json:async()=>({error:'Occupied slot'})};
   if(networkError)throw Error('Upload failed');
   trace.uploaded++;
   return {ok:true,status:200,json:async()=>({ok:true})};
  }
  throw Error('Unexpected request '+url);
 };
 const confirm=()=>{trace.confirms++;return confirmResult;};
 runInNewContext(source,{window:win,document:{getElementById:node,createElement:elt},
  fetch,confirm,URLSearchParams,Promise,console});
 win.__studioImageBatch.init({
  getModel:()=>model,
  getCode:()=> 'private-studio',
  askCode:()=>{throw Error('unexpected owner login')},
  refreshAssets:async()=>{trace.refresh++;},
  flash:()=>{}
 });
 return {win,model,node,requests,trace,checkedBoxes};
}
test('no inference or server calls on page load; batch starts idle',()=>{
 const x=setup();
 assert.equal(x.requests.length,0);
 assert.equal(x.trace.images,0);
 assert.equal(x.trace.modelDownloads,0);
 assert.equal(x.node('local-image-batch-start').disabled,false);
 assert.equal(x.node('local-image-batch-accept').disabled,true);
});
test('one consent generates at most four missing images locally, never uploads them automatically',async()=>{
 const x=setup({existing:['0-1','0-4']});
 const result=await x.win.__studioImageBatch.start();
 assert.equal(result.generated,4);
 assert.equal(result.awaitingReview,true);
 assert.equal(x.trace.confirms,1);
 assert.equal(x.trace.images,4);
 assert.equal(x.node('local-image-batch-gallery').children.length,4);
 assert.equal(x.requests.filter(x=>x.url.includes('/upload?')).length,0);
 assert.equal(x.node('local-image-batch-accept').disabled,false);
 // Scene 2 (index 1) and Scene 5 (index 4) are not draft slots.
 assert.ok(x.requests.every(c=>!c.url.includes('/music')&&!c.url.includes('/video/script')));
});
test('one gallery approval uploads only selected drafts into empty slots with server-side ifAbsent',async()=>{
 const x=setup({existing:['0-1','0-4']});
 await x.win.__studioImageBatch.start();
 // Reject the first draft; keep three accepted.
 const checkbox=x.checkedBoxes[0];checkbox.checked=false;checkbox.events.change();
 const result=await x.win.__studioImageBatch.accept();
 assert.equal(result.uploaded,3);
 assert.equal(x.trace.confirms,2);
 assert.equal(x.trace.uploaded,3);
 assert.equal(x.trace.refresh,1);
 assert.equal(x.requests.filter(r=>r.url.includes('/upload?')).length,3);
 for(const request of x.requests.filter(r=>r.url.includes('/upload?'))) {
  assert.match(request.url,/ifAbsent=1/);
  assert.ok(!request.url.includes('index=1&')&&!request.url.includes('index=4&'));
 }
 assert.equal(x.node('local-image-batch-gallery').children.length,0);
 assert.equal(x.trace.revoke,4,'discard all previews after final upload');
});
test('server 409 collision leaves existing clip untouched without retry or forced overwrite',async()=>{
 const x=setup({conflict:true});
 await x.win.__studioImageBatch.start();
 const result=await x.win.__studioImageBatch.accept();
 assert.equal(result.uploaded,0);
 assert.equal(result.skipped,4);
 assert.equal(x.trace.refresh,0);
 assert.ok(x.requests.filter(r=>r.url.includes('/upload?')).every(r=>r.url.includes('ifAbsent=1')));
});
test('incompatible GPU never loads model or starts generation',async()=>{
 const x=setup({compatible:false});
 const result=await x.win.__studioImageBatch.start();
 assert.equal(result.blocked,'incompatible');
 assert.equal(x.trace.images,0);
 assert.equal(x.trace.modelDownloads,0);
 assert.equal(x.trace.confirms,0);
 assert.equal(x.requests.length,0);
 assert.match(x.node('local-image-batch-status').textContent,/WebGPU/);
});
test('refusing model download or gallery upload must not send clips',async()=>{
 const x=setup({confirmResult:false});
 assert.equal((await x.win.__studioImageBatch.start()).blocked,'not-approved');
 assert.equal(x.trace.images,0);
 assert.equal(x.requests.filter(r=>r.url.includes('/upload?')).length,0);
});
test('project switching mid-review blocks upload to another project',async()=>{
 const x=setup();
 await x.win.__studioImageBatch.start();
 x.model.id='different-project-999';
 const result=await x.win.__studioImageBatch.accept();
 assert.equal(result.blocked,'project-switch');
 assert.equal(x.trace.uploaded,0);
});
test('storyboard edits invalidate generated drafts and block the wrong frame',async()=>{
 const x=setup();
 await x.win.__studioImageBatch.start();
 x.model.concepts[0].scenes[0].prompt='A completely different scene of an unrelated person';
 const result=await x.win.__studioImageBatch.accept();
 assert.ok(result.error.includes('Раскадровка изменилась'));
 assert.equal(x.trace.uploaded,0);
});
test('clearing drafts releases preview URLs without uploads or server effects',async()=>{
 const x=setup();
 await x.win.__studioImageBatch.start();
 assert.equal(x.win.__studioImageBatch.clear(),true);
 assert.equal(x.trace.revoke,4);
 assert.equal(x.requests.filter(r=>r.url.includes('/upload?')).length,0);
 assert.equal(x.node('local-image-batch-accept').disabled,true);
});

test('low-memory device is conservatively limited to one AI image despite four gaps',async()=>{
 const x=setup({recommendedBatchSize:1});
 const result=await x.win.__studioImageBatch.start();
 assert.equal(result.generated,1);
 assert.equal(x.trace.images,1);
 assert.equal(x.node('local-image-batch-gallery').children.length,1);
 assert.equal(x.trace.uploaded,0);
});
test('technical image QA deselects obvious defects before user review',async()=>{
 const x=setup({criticalAt:[1,3]});
 const outcome=await x.win.__studioImageBatch.start();
 assert.equal(outcome.generated,4);
 // draw() rebuilds the gallery after each generated image. Only the
 // last four checkbox instances are attached to the current visible cards.
 const visibleChecks=x.checkedBoxes.slice(-4);
 assert.equal(visibleChecks[0].checked,true);
 assert.equal(visibleChecks[1].checked,false);
 assert.equal(visibleChecks[2].checked,true);
 assert.equal(visibleChecks[3].checked,false);
 assert.match(x.node('local-image-batch-status').textContent,/2 сомнительных/);
 const done=await x.win.__studioImageBatch.accept();
 assert.equal(done.uploaded,2);
 assert.equal(x.trace.uploaded,2);
});

test('failed first draft can be rerolled locally without any server upload',async()=>{
 const x=setup({criticalAt:[0]});
 await x.win.__studioImageBatch.start();
 const before=x.trace.created;
 const result=await x.win.__studioImageBatch.reroll(0);
 assert.equal(result.replaced,true);
 assert.equal(result.critical,false);
 assert.equal(x.trace.images,5);
 assert.equal(x.trace.uploaded,0);
 assert.equal(x.requests.filter(z=>z.url.includes('/upload?')).length,0);
 assert.equal(x.trace.created,before+1);
 assert.equal(x.trace.revoke,1,'replaced local preview must be released');
 assert.equal(x.node('local-image-batch-gallery').children.length,4);
});
test('only two additional Janus generations are permitted for each batch',async()=>{
 const x=setup();
 await x.win.__studioImageBatch.start();
 assert.equal((await x.win.__studioImageBatch.reroll(0)).replaced,true);
 assert.equal((await x.win.__studioImageBatch.reroll(1)).replaced,true);
 assert.equal((await x.win.__studioImageBatch.reroll(2)).blocked,'limit');
 assert.equal(x.trace.images,6);
 assert.equal(x.trace.uploaded,0);
});
test('worse retry is discarded and previously accepted AI draft stays intact',async()=>{
 const x=setup({criticalAt:[4]});
 await x.win.__studioImageBatch.start();
 const prior=x.trace.created;
 const result=await x.win.__studioImageBatch.reroll(0);
 assert.equal(result.replaced,false);
 assert.equal(result.blocked,'quality');
 assert.equal(x.trace.created,prior);
 assert.equal(x.trace.revoke,0);
 assert.equal(x.checkedBoxes.slice(-4)[0].checked,true);
});
test('GPU failure on reroll preserves original gallery and selected state',async()=>{
 const x=setup();
 await x.win.__studioImageBatch.start();
 x.win.__studioLocalImage.generate=async()=>{throw Error('Out of GPU memory');};
 const result=await x.win.__studioImageBatch.reroll(0);
 assert.equal(result.replaced,false);
 assert.equal(result.blocked,'generation-error');
 assert.equal(x.node('local-image-batch-gallery').children.length,4);
 assert.equal(x.trace.uploaded,0);
 assert.equal(x.trace.revoke,0);
});
test('reroll requires explicit approval, and stale storyboard is rejected',async()=>{
 const x=setup({confirmResult:false});
 // First start must be approved, so use another setup for stale check.
 assert.equal((await x.win.__studioImageBatch.start()).blocked,'not-approved');
 const y=setup();
 await y.win.__studioImageBatch.start();
 y.model.concepts[0].scenes[0].prompt='New scene about an unrelated urban bridge';
 assert.equal((await y.win.__studioImageBatch.reroll(0)).blocked,'storyboard-changed');
 assert.equal(y.trace.images,4);
 assert.equal(y.trace.uploaded,0);
});

test('optional local Swin2SR refinements never upload before manual gallery approval',async()=>{
 const x=setup();
 await x.win.__studioImageBatch.start();
 assert.equal(x.trace.upscales,0,'no new model loaded before click');
 const before=x.trace.created;
 const result=await x.win.__studioImageBatch.upscale(0);
 assert.equal(result.enhanced,true);
 assert.equal(x.trace.upscales,1);
 assert.equal(x.trace.created,before+1);
 assert.equal(x.trace.revoke,1,'old URL released after replacement');
 assert.equal(x.trace.uploaded,0);
 assert.equal(x.requests.filter(r=>r.url.includes('/upload?')).length,0);
 assert.equal(x.trace.confirms,2,'batch creation and optional 2x require separate opt-ins');
 assert.equal(x.node('local-image-batch-gallery').children.length,4);
});
test('refinement has a strict two-frames-per-batch cap and is not double-applied',async()=>{
 const x=setup();
 await x.win.__studioImageBatch.start();
 assert.equal((await x.win.__studioImageBatch.upscale(0)).enhanced,true);
 assert.equal((await x.win.__studioImageBatch.upscale(0)).blocked,'already-upscaled');
 assert.equal((await x.win.__studioImageBatch.upscale(1)).enhanced,true);
 assert.equal((await x.win.__studioImageBatch.upscale(2)).blocked,'limit');
 assert.equal(x.trace.upscales,2);
 assert.equal(x.trace.uploaded,0);
});
test('unsupported on-device upscale never loads the additional model',async()=>{
 const x=setup({upscaleSupported:false});
 await x.win.__studioImageBatch.start();
 const response=await x.win.__studioImageBatch.upscale(0);
 assert.equal(response.blocked,'device');
 assert.equal(x.trace.upscales,0);
 assert.equal(x.trace.confirms,1);
});
test('failing super-resolution preserves original draft and allows manual choice',async()=>{
 const x=setup({upscaleError:true});
 await x.win.__studioImageBatch.start();
 const old=x.trace.created;
 const response=await x.win.__studioImageBatch.upscale(0);
 assert.equal(response.blocked,'error');
 assert.equal(x.trace.upscales,1);
 assert.equal(x.trace.created,old);
 assert.equal(x.trace.revoke,0);
 assert.equal(x.node('local-image-batch-gallery').children.length,4);
 assert.equal(x.checkedBoxes.slice(-4)[0].checked,true);
});
test('stale scene cannot be enhanced and no other project receives the result',async()=>{
 const x=setup();
 await x.win.__studioImageBatch.start();
 x.model.concepts[0].scenes[0].prompt='Entirely different scene about a new building';
 assert.equal((await x.win.__studioImageBatch.upscale(0)).blocked,'storyboard-changed');
 assert.equal(x.trace.upscales,0);
 x.model.id='different-project-2026';
 assert.equal((await x.win.__studioImageBatch.upscale(1)).blocked,'project');
 assert.equal(x.trace.uploaded,0);
});
