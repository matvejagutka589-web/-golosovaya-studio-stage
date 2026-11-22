import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../free-parallax-ui.js',import.meta.url),'utf8');

function start({allow=true,stopAfterFirst=false,formats={'0-0':'jpg','0-1':'mp4','0-2':'png'}}={}){
 const registry=new Map(),calls=[],messages=[],counts={segment:0,refresh:0,confirms:0};
 function element(tag='div'){
  const events={};
  const e={type:'button',tagName:tag.toUpperCase(),hidden:false,disabled:false,textContent:'',value:'',src:'',children:[],
   style:{},className:'',events,
   addEventListener(kind,fn){events[kind]=fn;},
   append(...children){for(const c of children){this.children.push(c);if(tag==='select'&&!this.value)this.value=c.value;}},
   replaceChildren(){this.children=[];this.value='';},
   insertAdjacentElement(_where,newElement){this.children.push(newElement);}
  };
  let id='';
  Object.defineProperty(e,'id',{get:()=>id,set(v){id=v;registry.set(v,e);}});
  return e;
 }
 const ids=['parallax-scene','parallax-duration','parallax-status','parallax-isolate',
  'parallax-cutout','parallax-video','parallax-save','parallax-revert'];
 for(const id of ids){const n=element(id==='parallax-scene'?'select':'div');n.id=id;}
 registry.get('parallax-duration').value='3';
 const document={getElementById:id=>registry.get(id)||null,createElement:element};
 const model={id:'batch-project-123',director:0,concepts:[{scenes:[{},{},{}]}]};
 const window={__studioPersonCutout:{
  supported:()=>true,
  cutout:async (_source,{progress})=>{
   counts.segment++;progress('Человек выделен на Android');
   return {blob:{size:2400,type:'image/png'},subjectPercent:19,externalAIRequests:0};
  }
 }};
 const fetch=async(input,options={})=>{
  const url=String(input);calls.push({url,options});
  if(url.includes('parallax-status'))return {ok:true,json:async()=>({hasOriginal:false})};
  if(url.includes('/assets?'))return {ok:true,json:async()=>({clipFormats:formats})};
  if(url.includes('parallax-source'))return {ok:true,blob:async()=>({size:6000,type:'image/jpeg'})};
  if(url.includes('parallax-submit')){
   if(stopAfterFirst&&calls.filter(c=>c.url.includes('parallax-submit')).length===1)
    registry.get('parallax-batch-stop').events.click();
   return {ok:true,json:async()=>({ok:true,seconds:3,bytes:30000})};
  }
  throw Error('Unexpected endpoint '+url);
 };
 const confirm=()=>{counts.confirms++;return allow;};
 const URLfake={createObjectURL:()=> 'blob:fake',revokeObjectURL:()=>{}};
 runInNewContext(source,{window,document,URL:URLfake,URLSearchParams,fetch,confirm,console});
 window.__studioParallaxUI.init({
  getModel:()=>model,getCode:()=> 'private-access',
  refreshAssets:async()=>{counts.refresh++;},
  flash:s=>messages.push(s),askCode:()=>{throw Error('Owner code must exist');}
 });
 return {registry,calls,messages,counts,window};
}

test('batch mode does not load the model or submit an MP4 before explicit click',()=>{
 const x=start();
 assert.equal(x.counts.segment,0);
 assert.equal(x.calls.filter(c=>c.url.includes('parallax-submit')).length,0);
 assert.equal(x.registry.get('parallax-batch').disabled,false);
 assert.equal(x.registry.get('parallax-batch-stop').disabled,true);
});

test('one click sequentially animates only JPG/PNG, never overwriting MP4',async()=>{
 const x=start();
 const summary=await x.window.__studioParallaxUI.runBatch();
 assert.equal(summary.done,2);
 assert.equal(summary.skipped,1);
 const uploaded=x.calls.filter(c=>c.url.includes('parallax-submit'));
 assert.equal(uploaded.length,2);
 assert.equal(x.counts.segment,2);
 assert.equal(x.counts.confirms,1);
 assert.equal(x.counts.refresh,1);
 assert.match(uploaded[0].url,/sceneIndex=0/);
 assert.match(uploaded[1].url,/sceneIndex=2/);
 assert.ok(uploaded.every(c=>c.options.headers['X-Video-Access']==='private-access'));
 assert.ok(uploaded.every(c=>c.options.headers['Content-Type']==='image/png'));
 assert.match(x.registry.get('parallax-status').textContent,/2 MP4, пропущено 1, ошибок 0/);
 assert.equal(x.registry.get('parallax-batch').disabled,false);
});

test('stop button interrupts before the next scene without canceling current FFmpeg',async()=>{
 const x=start({stopAfterFirst:true,formats:{'0-0':'jpg','0-1':'jpg','0-2':'jpg'}});
 await x.registry.get('parallax-batch').events.click();
 assert.equal(x.calls.filter(c=>c.url.includes('parallax-submit')).length,1);
 assert.equal(x.counts.segment,1);
 assert.match(x.registry.get('parallax-status').textContent,/Остановлено/);
});

test('refused confirmation never runs inference or uploads content',async()=>{
 const x=start({allow:false});
 await x.window.__studioParallaxUI.runBatch();
 assert.equal(x.counts.segment,0);
 assert.equal(x.calls.filter(c=>c.url.includes('parallax-submit')).length,0);
});

test('explicitly pre-approved pipeline may run one batch without double confirmation',async()=>{
 const x=start({allow:false,formats:{'0-0':'jpg','0-1':'mp4','0-2':'png'}});
 const summary=await x.window.__studioParallaxUI.runBatch({alreadyApproved:true});
 assert.equal(x.counts.confirms,0,'Pipeline already obtained separate explicit opt-in');
 assert.equal(summary.done,2);
 assert.equal(summary.skipped,1);
 assert.equal(summary.failed,0);
 assert.equal(x.calls.filter(c=>c.url.includes('parallax-submit')).length,2);
});
test('video-only assets cannot be replaced by automatic 2.5D',async()=>{
 const x=start({formats:{'0-0':'mp4','0-1':'mp4','0-2':'mp4'}});
 const summary=await x.window.__studioParallaxUI.runBatch({alreadyApproved:true});
 assert.equal(summary.done,0);
 assert.equal(summary.skipped,3);
 assert.equal(summary.blocked,'no-eligible');
 assert.equal(x.counts.segment,0);
 assert.equal(x.calls.filter(c=>c.url.includes('parallax-submit')).length,0);
});
