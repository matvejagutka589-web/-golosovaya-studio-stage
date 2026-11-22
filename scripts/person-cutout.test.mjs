import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../free-person-cutout.js',import.meta.url),'utf8');
function fakeEnvironment({available=true,fallback=false}={}){
 const trace={imported:0,inference:0,alpha:null,revoked:0};
 const document={
  createElement:()=>({
   width:0,height:0,
   getContext:()=>({
    drawImage:()=>{},
    getImageData:(x,y,w,h)=>({data:Uint8ClampedArray.from({length:w*h*4},(_,i)=>i%4===3?255:150)}),
    putImageData:obj=>{trace.alpha=obj.data;},
   }),
   toBlob:fn=>fn({size:2300,type:'image/png'})
  })
 };
 const window={document,ImageData:class {constructor(data,w,h){this.data=data;this.width=w;this.height=h;}},
  createImageBitmap:available&&!fallback?async()=>({width:720,height:1280,close(){}}):null,fetch:available?async()=>{}:null};
 if(fallback){
  window.URL={createObjectURL:()=> 'blob:portrait-android',revokeObjectURL:()=>{trace.revoked++;}};
  window.Image=class {
   naturalWidth=540;naturalHeight=960;
   set src(_url){this.onload();}
  };
 }
 const fakeMask=new Float32Array(360*640);
 for(let y=150;y<510;y++)for(let x=130;x<245;x++)fakeMask[y*360+x]=0.92;
 window.__load=async()=>({
  FilesetResolver:{forVisionTasks:async()=>({})},
  ImageSegmenter:{createFromOptions:async(_,options)=>{
   assert.equal(options.baseOptions.delegate,'CPU');
   assert.equal(options.runningMode,'IMAGE');
   assert.equal(options.outputConfidenceMasks,true);
   trace.imported++;
   return {segment:()=>{trace.inference++;return {
    confidenceMasks:[{width:360,height:640,getAsFloat32Array:()=>fakeMask,close(){}}]
   };}};
  }}
 });
 const executable=source.replace('await import(SDK)','await global.__load(SDK)');
 assert.notEqual(executable,source);
 runInNewContext(executable,{window,Uint8ClampedArray,Float32Array,Number,Promise,console});
 return {engine:window.__studioPersonCutout,trace,document};
}
test('MediaPipe only loads when a portrait is explicitly processed',async()=>{
 const {engine,trace}=fakeEnvironment();
 assert.equal(engine.supported(),true);
 assert.equal(engine.status(),'idle');
 assert.equal(trace.imported,0);
 const result=await engine.cutout({size:3000});
 assert.equal(trace.imported,1);
 assert.equal(trace.inference,1);
 assert.equal(result.source,'on-device-cpu');
 assert.equal(result.outputWidth,720);
 assert.equal(result.outputHeight,1280);
 assert.equal(result.originalWidth,720);
 assert.equal(result.originalHeight,1280);
 assert.equal(result.externalAIRequests,0);
 assert.ok(result.subjectPercent>10&&result.subjectPercent<30);
 assert.equal(result.blob.type,'image/png');
 await engine.cutout({size:3000});
 assert.equal(trace.imported,1,'The tiny model is reused');
});
test('Android portrait fallback uses HTMLImageElement without paid inference',async()=>{
 const {engine,trace}=fakeEnvironment({fallback:true});
 assert.equal(engine.supported(),true);
 const result=await engine.cutout({size:3000});
 assert.equal(result.originalWidth,540);
 assert.equal(result.originalHeight,960);
 assert.equal(result.externalAIRequests,0);
 assert.equal(trace.revoked,1,'Object URL must be released after image decoding');
 assert.equal(trace.inference,1);
});
test('unsupported devices refuse segmentation without model/network calls',async()=>{
 const {engine,trace}=fakeEnvironment({available:false});
 assert.equal(engine.supported(),false);
 await assert.rejects(engine.cutout({size:3000}),/Chrome|Canvas|Браузер/);
 assert.equal(trace.imported,0);
});
test('invalid / missing human masks are not silently accepted',()=>{
 const {engine,document}=fakeEnvironment();
 const canvas=document.createElement('canvas');
 const empty=new Float32Array(360*640);
 assert.throws(()=>engine.isolateMask(empty,canvas,document,FakeImageData),/Человек не выделен/);
 const full=new Float32Array(360*640).fill(1);
 assert.throws(()=>engine.isolateMask(full,canvas,document,FakeImageData),/Человек не выделен/);
});
class FakeImageData{constructor(data,width,height){this.data=data;this.width=width;this.height=height;}}
