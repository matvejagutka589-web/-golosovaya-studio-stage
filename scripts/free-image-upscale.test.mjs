import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../free-image-upscale.js',import.meta.url),'utf8');
function setup({webgpu=true,valid=true,error=null}={}){
 const t={downloads:0,loads:0,calls:0,created:0,cropped:null,closes:0,composed:0};
 const window={
  isSecureContext:true,navigator:{gpu:webgpu?{requestAdapter:async()=>({})}:null},
  document:{createElement:()=>{
   t.created++;
   return {
    width:0,height:0,
    getContext:()=>({drawImage:(_bitmap,...args)=>{t.cropped=args;}}),
    toBlob:fn=>fn({type:'image/png',size:1800})
   };
  }},
  createImageBitmap:async()=>({width:720,height:1280,close:()=>{t.closes++;}}),
  __studioLocalImage:{toVerticalCanvas:raw=>{
   t.composed++;
   assert.equal(raw.width,768);assert.equal(raw.height,768);
   return window.document.createElement('canvas');
  }},
  __loadLibrary:async url=>{
   t.downloads++;
   assert.match(url,/@huggingface\/transformers@4\.3\.2/);
   return{pipeline:async(kind,model,options)=>{
    t.loads++;
    assert.equal(kind,'image-to-image');
    assert.equal(model,'Xenova/swin2SR-lightweight-x2-64');
    assert.equal(options.device,'webgpu');
    assert.equal(options.dtype,'fp32');
    return async canvas=>{
     t.calls++;
     assert.equal(canvas.width,384);assert.equal(canvas.height,384);
     if(error)throw Error(error);
     const width=valid?768:384;
     return {width,height:width,channels:3,data:new Uint8Array(width*width*3)};
    };
   }};
  }
 };
 const executable=source.replace('await import(RUNTIME)','await global.__loadLibrary(RUNTIME)');
 assert.notEqual(executable,source);
 runInNewContext(executable,{window,console,Promise,Uint8Array});
 return{api:window.__studioImageUpscale,window,t};
}
const sourceBlob=()=>({type:'image/png',size:1700});
test('upsampling module does not download, render or call AI without explicit enhancement',()=>{
 const x=setup();
 assert.equal(x.api.available(),true);
 assert.equal(x.api.status(),'idle');
 assert.equal(x.t.downloads,0);assert.equal(x.t.calls,0);
});
test('genuine local 2x pipeline crops native square and produces uploadable vertical PNG',async()=>{
 const x=setup();
 const progress=[];
 const output=await x.api.enhance(sourceBlob(),{onProgress:v=>progress.push(v)});
 assert.equal(output.source,'local-upscale');
 assert.equal(output.externalAIRequests,0);
 assert.equal(output.model,'Xenova/swin2SR-lightweight-x2-64');
 assert.equal(output.width,720);assert.equal(output.height,1280);
 assert.equal(output.nativeWidth,768);assert.equal(output.nativeHeight,768);
 assert.equal(output.blob.type,'image/png');
 assert.deepEqual(x.t.cropped,[0,280,720,720,0,0,384,384]);
 assert.equal(x.t.closes,1);
 assert.equal(x.t.downloads,1);
 assert.equal(x.t.loads,1);
 assert.equal(x.t.calls,1);
 assert.equal(x.t.composed,1);
 assert.ok(progress.some(v=>v.includes('×2')));
 await x.api.enhance(sourceBlob());
 assert.equal(x.t.downloads,1,'same lightweight weights reused on the device');
 assert.equal(x.t.calls,2);
});
test('GPU incompatibility causes no multi-MB download and no output',async()=>{
 const x=setup({webgpu:false});
 assert.equal(x.api.available(),false);
 await assert.rejects(()=>x.api.enhance(sourceBlob()),/WebGPU/);
 assert.equal(x.t.downloads,0);
});
test('invalid model shape is rejected instead of fabricating super-resolution pixels',async()=>{
 const x=setup({valid:false});
 await assert.rejects(()=>x.api.enhance(sourceBlob()),/неожиданное изображение/);
 assert.equal(x.t.composed,0);
 assert.equal(x.api.status(),'ready');
});
test('model runtime failure does not lock the module busy forever',async()=>{
 const x=setup({error:'WebGPU out of memory'});
 await assert.rejects(()=>x.api.enhance(sourceBlob()),/out of memory/);
 await assert.rejects(()=>x.api.enhance(sourceBlob()),/out of memory/);
 assert.equal(x.t.calls,2);
});
test('invalid input is never passed to the model',async()=>{
 const x=setup();
 await assert.rejects(()=>x.api.enhance({type:'text/plain',size:999}),/Janus PNG/);
 assert.equal(x.t.downloads,0);
});
