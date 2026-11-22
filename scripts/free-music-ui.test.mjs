import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../free-music-ui.js',import.meta.url),'utf8');
function setup({confirmReplace=true,authorized=true}={}){
 const nodes=new Map(),requests=[],alerts=[],trace={refreshed:0,confirms:0,objects:0};
 function node(id){
  if(!nodes.has(id))nodes.set(id,{
   id,value:'',hidden:false,disabled:false,textContent:'',src:'',listeners:{},
   addEventListener(type,fn){this.listeners[type]=fn;},
   removeAttribute(name){if(name==='src')this.src='';},
   load(){}
  });
  return nodes.get(id);
 }
 for(const id of ['free-music-mood','free-music-duration','free-music-variant',
  'free-music-generate','free-music-preview','free-music-player','free-music-state',
  'render-music-source'])node(id);
 node('free-music-mood').value='tension';
 node('free-music-variant').value='17';
 const model={id:'music-qa-project',duration:35,renderOptions:{}};
 const window={URL:{
  createObjectURL:()=>{trace.objects++;return 'blob:procedural-music';},
  revokeObjectURL:()=>{}
 }};
 async function fetch(url,options){
  requests.push({url:String(url),options});
  if(options.method==='POST')return {ok:true,json:async()=>({
   ok:true,musicReady:true,remainingProjectAttempts:3,engine:'procedural-cpu'
  })};
  return {ok:true,blob:async()=>({type:'audio/wav',size:1234})};
 }
 const confirm=()=>{trace.confirms++;return confirmReplace;};
 runInNewContext(source,{window,document:{getElementById:node},
  URLSearchParams,fetch,confirm,console});
 window.__studioFreeMusicUI.init({
  getModel:()=>model,getCode:()=>authorized?'owner-only-secret':'',
  refreshAssets:async()=>{
   trace.refreshed++;
   window.__studioFreeMusicUI.sync({music:true,musicKind:'procedural'});
  },flash:m=>alerts.push(m),askCode:()=>alerts.push('access-required')
 });
 return {model,nodes,node,requests,alerts,trace,api:window.__studioFreeMusicUI};
}

test('music UI loads without inference or any network request',()=>{
 const x=setup();
 assert.equal(x.requests.length,0);
 assert.equal(x.node('free-music-duration').value,'35');
 assert.equal(x.node('free-music-preview').disabled,true);
 assert.equal(x.node('free-music-generate').disabled,false);
});
test('one action saves an original track to only current project and selects FFmpeg',async()=>{
 const x=setup();
 await x.node('free-music-generate').listeners.click();
 assert.equal(x.requests.length,1);
 const req=x.requests[0];
 assert.match(req.url,/projectId=music-qa-project/);
 assert.equal(req.options.headers['X-Video-Access'],'owner-only-secret');
 const body=JSON.parse(req.options.body);
 assert.deepEqual(body,{mood:'tension',duration:35,seed:17,replace:false});
 assert.equal(x.node('render-music-source').value,'uploaded');
 assert.equal(x.trace.refreshed,1);
 assert.equal(x.node('free-music-preview').disabled,false);
 await x.node('free-music-preview').listeners.click();
 assert.equal(x.requests.length,2);
 assert.match(x.requests[1].url,/music-file/);
 assert.equal(x.node('free-music-player').hidden,false);
 assert.equal(x.trace.objects,1);
});
test('existing uploaded music cannot be replaced without explicit confirmation',async()=>{
 const x=setup({confirmReplace:false});
 x.api.sync({music:true,musicKind:'uploaded'});
 await x.node('free-music-generate').listeners.click();
 assert.equal(x.trace.confirms,1);
 assert.equal(x.requests.length,0);
 assert.equal(x.node('free-music-preview').disabled,true);
});
test('missing owner code never sends a soundtrack request',async()=>{
 const x=setup({authorized:false});
 await x.node('free-music-generate').listeners.click();
 assert.equal(x.requests.length,0);
 assert.ok(x.alerts.includes('access-required'));
});
test('switching projects drops previously generated preview ownership',async()=>{
 const x=setup();
 x.api.sync({music:true,musicKind:'procedural'});
 assert.equal(x.node('free-music-preview').disabled,false);
 x.model.id='another-project-777';
 x.api.sync();
 assert.equal(x.node('free-music-preview').disabled,true);
});
