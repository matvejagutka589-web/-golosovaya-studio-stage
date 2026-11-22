import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../free-local-image.js',import.meta.url),'utf8');
function setup({webgpu=true,f16=true,imageSize=384,deviceMemory=null,quota=null,usage=0}={}){
 const trace={loads:0,models:0,generations:0,downloads:0,device:null,options:null,requestedTokens:null,
  pixels:0,canvas:null};
 class ImageDataFake{constructor(data,width,height){this.data=data;this.width=width;this.height=height;}}
 const doc={createElement:()=>({
  width:0,height:0,getContext:()=>({
   putImageData:img=>{trace.pixels=img.data.length;},
   drawImage:()=>{},fillRect:()=>{},set filter(value){},
   set fillStyle(value){}
  }),
  toBlob:fn=>fn({size:1200,type:'image/png'})
 })};
 const win={
  document:doc,isSecureContext:true,
  navigator:{gpu:webgpu?{requestAdapter:async()=>({features:new Set(f16?['shader-f16']:[])})}:null,
   deviceMemory,
   storage:quota===null?undefined:{estimate:async()=>({quota,usage})}}
 };
 const raw={width:imageSize,height:imageSize,channels:3,data:new Uint8Array(imageSize*imageSize*3)};
 win.__loadLibrary=async url=>{
  trace.loads++;
  assert.ok(url.includes('@huggingface/transformers@4.3.2'));
  return {
   AutoProcessor:{from_pretrained:async model=>{
    assert.equal(model,'onnx-community/Janus-Pro-1B-ONNX');
    const process=async(messages,{chat_template})=>{
     assert.equal(chat_template,'text_to_image');
     assert.equal(messages[0].role,'<|User|>');
     return {input_ids:'fake'};
    };
    process.num_image_tokens=576;
    return process;
   }},
   MultiModalityCausalLM:{from_pretrained:async(model,options)=>{
    trace.models++;trace.options=options;
    return {generate_images:async opts=>{
     trace.generations++;trace.requestedTokens=opts.max_new_tokens;
     return [raw];
    }};
   }}
  };
 };
 const executable=source.replace('await import(RUNTIME)','await global.__loadLibrary(RUNTIME)');
 assert.notEqual(executable,source);
 runInNewContext(executable,{window:win,ImageData:ImageDataFake,Uint8ClampedArray,Uint8Array,Promise,console});
 return {win,trace};
}
test('compatible GPUs report no API key requirements or downloads until the user generates',async()=>{
 const {win,trace}=setup();
 const check=await win.__studioLocalImage.compatible();
 assert.equal(check.supported,true);
 assert.equal(check.modelBytesApprox,2400000000);
 assert.equal(win.__studioLocalImage.status(),'not_loaded');
 assert.equal(trace.loads,0);
});
test('incompatible Android/WebGPU devices never download weights',async()=>{
 for(const settings of [{webgpu:false},{f16:false}]){
  const {win,trace}=setup(settings);
  const caps=await win.__studioLocalImage.compatible();
  assert.equal(caps.supported,false);
  await assert.rejects(win.__studioLocalImage.generate({prompt:'A documentary archive railway station scene'}),/WebGPU|shader-f16/);
  assert.equal(trace.loads,0);
 }
});
test('real Janus API is invoked and an actual 720x1280 frame is returned for montage',async()=>{
 const {win,trace}=setup();
 const progress=[];
 const result=await win.__studioLocalImage.generate({
  prompt:'A worried stationmaster stands in a train station beneath dramatic natural lighting',
  onProgress:s=>progress.push(s)
 });
 assert.equal(trace.loads,1);
 assert.equal(trace.models,1);
 assert.equal(trace.generations,1);
 assert.equal(trace.requestedTokens,576);
 assert.equal(trace.options.device,'webgpu');
 assert.equal(trace.options.dtype.language_model,'q4');
 assert.equal(trace.options.dtype.lm_head,'fp32');
 assert.equal(trace.options.dtype.gen_head,'fp32');
 assert.equal(trace.options.dtype.gen_img_embeds,'fp32');
 assert.equal(trace.options.dtype.image_decode,'fp32');
 assert.equal(trace.pixels,384*384*4);
 assert.equal(result.source,'local-ai');
 assert.equal(result.width,720);assert.equal(result.height,1280);
 assert.equal(result.externalAIRequests,0);
 assert.equal(result.blob.type,'image/png');
 assert.ok(progress.some(x=>x.includes('Готово')));
 await win.__studioLocalImage.generate({prompt:'Another documentary film shot with two historical characters'});
 assert.equal(trace.loads,1,'Weights should not be re-downloaded for every scene');
});
test('bad Janus outputs are rejected instead of silently producing images',async()=>{
 const {win}=setup();
 assert.throws(()=>win.__studioLocalImage.toVerticalCanvas({width:20,height:20,channels:3,data:new Uint8Array(3)}),/повреждённое/);
 await assert.rejects(win.__studioLocalImage.generate({prompt:'short'}),/подробное описание/);
});

test('weak Android memory estimate prevents multi-GB Janus model download',async()=>{
 const {win,trace}=setup({deviceMemory:2});
 const caps=await win.__studioLocalImage.compatible();
 assert.equal(caps.supported,false);
 assert.equal(caps.recommendedBatchSize,0);
 await assert.rejects(()=>win.__studioLocalImage.generate({
  prompt:'A documentary story in a crowded historical train station'
 }),/памяти/);
 assert.equal(trace.loads,0);
});
test('moderately constrained Android uses one draft per generation approval with warning',async()=>{
 const {win,trace}=setup({deviceMemory:4,quota:3_000_000_000,usage:500_000_000});
 const caps=await win.__studioLocalImage.compatible();
 assert.equal(caps.supported,true);
 assert.equal(caps.recommendedBatchSize,1);
 assert.match(caps.warning,/памяти/);
 assert.match(caps.warning,/квоту/);
 assert.equal(trace.loads,0);
});
test('unknown RAM is not treated as missing GPU and never claims sufficient memory',async()=>{
 const {win}=setup({quota:6_000_000_000,usage:200_000_000});
 const caps=await win.__studioLocalImage.compatible();
 assert.equal(caps.supported,true);
 assert.equal(caps.deviceMemory,null);
 assert.equal(caps.recommendedBatchSize,4);
 assert.equal(caps.availableCacheBytes,5_800_000_000);
});
