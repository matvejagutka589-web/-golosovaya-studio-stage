import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../free-local-image-ui.js',import.meta.url),'utf8');
const photo={size:840,type:'image/png'};
function app({compatible=true,consent=true}={}){
 const nodes=new Map(),uploaded=[],messages=[],flags={generated:0,reads:0,confirms:0};
 function elem(id){
  if(nodes.has(id))return nodes.get(id);
  const el={id,disabled:false,hidden:false,value:'',textContent:'',src:'',children:[],listeners:{},
   addEventListener(type,fn){this.listeners[type]=fn;},append(v){this.children.push(v)},
   replaceChildren(){this.children=[];},setAttribute(){},removeAttribute(){}};
  nodes.set(id,el);return el;
 }
 const document={getElementById:elem,createElement:elem};
 const scene={prompt:'A dramatic documentary portrait in a historic library with old books'};
 const model={id:'project-test-123',director:0,concepts:[{scenes:[scene]}]};
 const window={
  __studioLocalImage:{
   model:'onnx-community/Janus-Pro-1B-ONNX',
   compatible:async()=>({supported:compatible}),
   status:()=> 'not_loaded',
   generate:async ({prompt,onProgress})=>{
    flags.generated++;assert.ok(prompt.length>=15);onProgress('Render ready');
    return{blob:photo,source:'local-ai',nativeWidth:384,nativeHeight:384,externalAIRequests:0};
   }
  }
 };
 const URLfake={createObjectURL:()=> 'blob:fake',revokeObjectURL:()=>{}};
 const confirm=()=>{flags.confirms++;return consent;};
 const fetch=async(url,init)=>{
  uploaded.push({url:String(url),method:init.method,headers:init.headers,size:init.body.size});
  return {ok:true,json:async()=>({ok:true})};
 };
 runInNewContext(source,{window,document,URL:URLfake,URLSearchParams,fetch,confirm,setTimeout,console});
 window.__studioLocalImageUI.init({
  getModel:()=>model,getCode:()=> 'secret-code',
  refreshAssets:async()=>{flags.reads++;},
  flash:x=>messages.push(x),askCode:()=>{throw Error('Unexpected auth prompt');}
 });
 return{nodes,uploaded,messages,flags,window,elem};
}
test('no download or upload occurs on initial UI initialization',async()=>{
 const result=app();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(result.flags.generated,0);
 assert.equal(result.uploaded.length,0);
 assert.equal(result.elem('local-image-apply').disabled,true);
});
test('mock Janus result is never uploaded without a second user approval',async()=>{
 const result=app();
 await new Promise(resolve=>setImmediate(resolve));
 result.elem('local-image-prompt').value='A cinematic old railway station with characters and rich physical details';
 await result.elem('local-image-generate').listeners.click();
 assert.equal(result.flags.generated,1);
 assert.equal(result.uploaded.length,0);
 assert.equal(result.elem('local-image-apply').disabled,false);
 await result.elem('local-image-apply').listeners.click();
 assert.equal(result.uploaded.length,1);
 assert.match(result.uploaded[0].url,/kind=clip/);
 assert.match(result.uploaded[0].url,/index=0/);
 assert.equal(result.uploaded[0].headers['Content-Type'],'image/png');
 assert.equal(result.flags.reads,1);
});
test('without WebGPU even manual buttons cannot trigger model or upload',async()=>{
 const x=app({compatible:false});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(x.elem('local-image-generate').disabled,true);
 await x.elem('local-image-generate').listeners.click();
 assert.equal(x.flags.generated,0);
 assert.equal(x.uploaded.length,0);
});
