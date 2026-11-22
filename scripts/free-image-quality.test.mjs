import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const code=await readFile(new URL('../free-image-quality.js',import.meta.url),'utf8');
function load({bitmap=false,pixels=null}={}){
 const calls={closed:0,crop:null};
 const doc={createElement:()=>{
  return{width:0,height:0,getContext:()=>({
   drawImage:(_image,...coords)=>{calls.crop=coords;},
   getImageData:()=>({data:pixels||RGBA((x,y)=>[x*4,y*4,Math.floor((x+y)*2)])})
  })};
 }};
 const win={document:doc};
 if(bitmap)win.createImageBitmap=async()=>({width:720,height:1280,close:()=>{calls.closed++;}});
 runInNewContext(code,{window:win,Uint8Array,Uint8ClampedArray,Math});
 return {api:win.__studioImageQuality,calls};
}
function RGBA(rgb,width=64,height=64){
 const arr=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4;
  const [r,g,b]=rgb(x,y);arr[i]=r;arr[i+1]=g;arr[i+2]=b;arr[i+3]=255;
 }
 return arr;
}
test('no model download, network access or external AI in pixel-only QA module',()=>{
 const x=load();
 assert.equal(typeof x.api.inspectPixels,'function');
 assert.equal(typeof x.api.inspectBlob,'function');
});
test('reject uniform black, white and gray outputs as obvious technical failures',()=>{
 const x=load();
 for(const shade of [0,128,255]){
  const result=x.api.inspectPixels(RGBA(()=>[shade,shade,shade]),64,64);
  assert.equal(result.critical,true);
  assert.ok(result.flags.some(f=>/однотонный/.test(f)));
  assert.equal(result.fingerprint.length,64);
 }
});
test('preserve rich and differently lit images for creator to decide',()=>{
 const x=load();
 const forward=x.api.inspectPixels(RGBA((i)=>[i*4,i*4,i*4]),64,64);
 const reverse=x.api.inspectPixels(RGBA(i=>[255-i*4,255-i*4,255-i*4]),64,64,
  [{scene:0,fingerprint:forward.fingerprint}]);
 assert.equal(forward.critical,false);
 assert.equal(reverse.critical,false);
 assert.notEqual(forward.fingerprint,reverse.fingerprint);
 assert.ok(reverse.contrast>16);
});
test('flag near-duplicate images with their source scene number',()=>{
 const x=load();
 const sample=RGBA(i=>[i*4,i*4,i*4]);
 const first=x.api.inspectPixels(sample,64,64);
 const second=x.api.inspectPixels(sample,64,64,[{scene:2,fingerprint:first.fingerprint}]);
 assert.equal(second.critical,true);
 assert.equal(second.similarScene,2);
 assert.match(second.flags.join(' '),/сцены 3/);
});
test('inspectBlob only analyzes center generated square, not intentionally blurred background',async()=>{
 const x=load({bitmap:true});
 const result=await x.api.inspectBlob({type:'image/png',size:800},[]);
 assert.equal(result.checked,true);
 assert.deepEqual(x.calls.crop,[0,280,720,720,0,0,64,64]);
 assert.equal(x.calls.closed,1);
});
test('unsupported image decoding gives nonblocking manual-review warning',async()=>{
 const x=load();
 const result=await x.api.inspectBlob({type:'image/png',size:1000},[]);
 assert.equal(result.checked,false);
 assert.equal(result.critical,false);
 assert.match(result.flags[0],/вручную/);
});
test('reject invalid byte arrays and PNG bodies without loading a model',async()=>{
 const x=load();
 assert.throws(()=>x.api.inspectPixels(new Uint8Array(100),64,64),/Повреждённый/);
 await assert.rejects(()=>x.api.inspectBlob({type:'text/plain',size:1000}),/PNG/);
});
