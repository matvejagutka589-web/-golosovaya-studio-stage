// Experimental, fully browser-local text-to-image using Janus-Pro-1B.
// No paid inference or API key. Weights (~2.4 GB) downloaded only after
// an explicit user opt-in; no fallback to any metered AI provider.
(function(global){
'use strict';
const MODEL='onnx-community/Janus-Pro-1B-ONNX';
const RUNTIME='https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
let active=null,initializing=null,producing=false;
const explanation='Нужен WebGPU c shader-f16 и достаточно памяти для ~2.4 ГБ модели. На телефонах может не работать.';
async function compatible(){
 if(global.isSecureContext===false||!global.navigator?.gpu?.requestAdapter)
  return {supported:false,reason:'Браузер не поддерживает WebGPU. Используй архивные фото.'};
 const adapter=await global.navigator.gpu.requestAdapter();
 if(!adapter)return {supported:false,reason:'GPU не разрешил WebGPU. Используй архивные фото.'};
 if(!adapter.features?.has('shader-f16'))
  return {supported:false,reason:'GPU не поддерживает shader-f16. '+explanation};
 // Device Memory API is a coarse privacy-preserving estimate (not real free
 // RAM); do not advertise this as a guaranteed capacity or image-quality test.
 const rawMemory=Number(global.navigator.deviceMemory);
 const deviceMemory=Number.isFinite(rawMemory)&&rawMemory>0?rawMemory:null;
 let availableCacheBytes=null;
 try{
  const storage=await global.navigator.storage?.estimate?.();
  if(Number.isFinite(storage?.quota)&&Number.isFinite(storage?.usage))
   availableCacheBytes=Math.max(0,storage.quota-storage.usage);
 }catch{}
 if(deviceMemory!==null&&deviceMemory<=2)return {
  supported:false,reason:'Браузер сообщает лишь около '+deviceMemory+
   ' ГБ памяти. Janus может закрыть вкладку при загрузке. Выбери архивные фото вместо модели.',
  deviceMemory,availableCacheBytes,modelBytesApprox:2400000000,recommendedBatchSize:0
 };
 const warnings=[];
 if(deviceMemory!==null&&deviceMemory<=4)
  warnings.push('На устройстве оценочно '+deviceMemory+' ГБ памяти — высокий риск завершения вкладки.');
 if(availableCacheBytes!==null&&availableCacheBytes<3200000000)
  warnings.push('Браузер оценивает доступную квоту хранилища как ограниченную; кэш модели может не поместиться.');
 return {
  supported:true,deviceMemory,availableCacheBytes,modelBytesApprox:2400000000,
  // Sequential generation means 1-4 drafts, not parallel resident models.
  recommendedBatchSize:deviceMemory!==null&&deviceMemory<=4?1:4,
  warning:warnings.join(' ')
 };
}
const clean=(text,max)=>String(text||'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
async function initialize(onProgress=()=>{}){
 if(active)return active;
 if(initializing)return initializing;
 initializing=(async()=>{
  const caps=await compatible();
  if(!caps.supported)throw Error(caps.reason);
  onProgress('Скачиваем Janus-Pro-1B в браузер (~2.4 ГБ). Не закрывай страницу…');
  const lib=await import(RUNTIME);
  if(typeof lib.AutoProcessor?.from_pretrained!=='function'||typeof lib.MultiModalityCausalLM?.from_pretrained!=='function')
   throw Error('Библиотека Transformers.js недоступна на устройстве');
  // Follow the model card's available ONNX variants. It currently specifies
  // fp32 for the image components and q4 for the language model. Requesting
  // fp16 for gen_head/image_decode caused missing-model downloads.
  const options={device:'webgpu',dtype:{
   prepare_inputs_embeds:'fp32',
   language_model:'q4',
   lm_head:'fp32',
   gen_head:'fp32',
   gen_img_embeds:'fp32',
   image_decode:'fp32'
  },progress_callback:event=>{
   if(event?.status==='progress'){
    const percent=Number(event.progress);
    if(Number.isFinite(percent))onProgress('Загружаем модель: '+Math.max(0,Math.min(100,Math.round(percent)))+'%');
   }
  }};
  const processor=await lib.AutoProcessor.from_pretrained(MODEL);
  const model=await lib.MultiModalityCausalLM.from_pretrained(MODEL,options);
  active={processor,model};
  onProgress('Модель Janus готова на этом устройстве.');
  return active;
 })().catch(error=>{initializing=null;throw error;});
 return initializing;
}
function toVerticalCanvas(raw,documentLike=global.document){
 if(!raw||!Number.isInteger(raw.width)||!Number.isInteger(raw.height)||raw.width<64||raw.height<64||
    ![3,4].includes(raw.channels))throw Error('Janus вернула повреждённое изображение');
 const expected=raw.width*raw.height*raw.channels;
 if(!raw.data||raw.data.length!==expected||expected>30*1024*1024)
  throw Error('Janus вернула неверный массив пикселей');
 const source=documentLike.createElement('canvas');source.width=raw.width;source.height=raw.height;
 const s=source.getContext('2d',{willReadFrequently:false});
 if(!s)throw Error('Canvas 2D недоступен');
 const rgba=new Uint8ClampedArray(raw.width*raw.height*4);
 for(let i=0;i<raw.width*raw.height;i++){
  const a=i*raw.channels,b=i*4;
  rgba[b]=raw.data[a];rgba[b+1]=raw.data[a+1];rgba[b+2]=raw.data[a+2];rgba[b+3]=raw.channels===4?raw.data[a+3]:255;
 }
 s.putImageData(new ImageData(rgba,raw.width,raw.height),0,0);
 const output=documentLike.createElement('canvas');output.width=720;output.height=1280;
 const c=output.getContext('2d');
 if(!c)throw Error('Canvas 2D недоступен');
 // Preserve the 384px native framing instead of hard-cropping the source.
 // Blurred background is explicitly a design treatment, not extra AI detail.
 const bgScale=Math.max(720/raw.width,1280/raw.height);
 c.filter='blur(48px) brightness(0.48)';
 c.drawImage(source,(720-raw.width*bgScale)/2-60,(1280-raw.height*bgScale)/2-60,
  raw.width*bgScale+120,raw.height*bgScale+120);
 c.filter='none';
 const fgScale=720/raw.width,fgH=raw.height*fgScale;
 c.drawImage(source,0,(1280-fgH)/2,720,fgH);
 c.fillStyle='rgba(0,0,0,.08)';
 c.fillRect(0,0,720,1280);
 return output;
}
function canvasToBlob(canvas){
 return new Promise((resolve,reject)=>{
  canvas.toBlob(blob=>blob?.size>300?resolve(blob):reject(Error('Не удалось сохранить AI-кадр')),'image/png');
 });
}
async function generate({prompt,onProgress=()=>{}}={}){
 const visual=clean(prompt,450);
 if(visual.length<15)throw Error('Для Janus нужно подробное описание изображения (15+ символов)');
 if(producing)throw Error('Janus уже генерирует другой кадр');
 producing=true;
 try{
  const {processor,model}=await initialize(onProgress);
  onProgress('Janus создаёт 576 токенов изображения на GPU…');
  const inputs=await processor([{role:'<|User|>',content:visual}],{chat_template:'text_to_image'});
  const tokens=Number(processor.num_image_tokens);
  if(!Number.isInteger(tokens)||tokens<64||tokens>2048)throw Error('Janus вернула неожиданные параметры токенизатора');
  const output=await model.generate_images({
   ...inputs,min_new_tokens:tokens,max_new_tokens:tokens,do_sample:true
  });
  if(!Array.isArray(output)||!output[0])throw Error('Janus не создала изображение');
  const canvas=toVerticalCanvas(output[0]);
  const blob=await canvasToBlob(canvas);
  onProgress('Готово: AI-изображение 720×1280. Осталось подтвердить загрузку в Studio.');
  return {blob,model:MODEL,source:'local-ai',width:720,height:1280,nativeWidth:output[0].width,nativeHeight:output[0].height,externalAIRequests:0};
 }finally{producing=false;}
}
global.__studioLocalImage=Object.freeze({model:MODEL,compatible,initialize,generate,toVerticalCanvas,status:()=>active?'ready':initializing?'loading':'not_loaded'});
})(window);
