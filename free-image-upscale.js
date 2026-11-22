// Optional 2x local refinement of an existing Janus illustration.
// Apache-2.0 lightweight Swin2SR, via Transformers.js image-to-image.
// No provider requests, no artificial 4K claims, and no file upload here.
(function(global){
'use strict';
const MODEL='Xenova/swin2SR-lightweight-x2-64';
const RUNTIME='https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
let loaded=null,initializing=null,busy=false;
function available(){
 return global.isSecureContext!==false&&Boolean(global.navigator?.gpu?.requestAdapter)&&
  typeof global.createImageBitmap==='function'&&typeof global.document?.createElement==='function';
}
async function initialize(progress=()=>{}){
 if(loaded)return loaded;
 if(initializing)return initializing;
 if(!available())throw Error('Для локального 2×-улучшения нужен WebGPU и Canvas в защищённом браузере.');
 initializing=(async()=>{
  const adapter=await global.navigator.gpu.requestAdapter();
  if(!adapter)throw Error('Видеокарта не предоставила WebGPU.');
  progress('Загружаем отдельную лёгкую Swin2SR x2-модель в браузер. Никаких AI API…');
  const lib=await import(RUNTIME);
  if(typeof lib.pipeline!=='function')throw Error('Transformers.js не предоставила image-to-image pipeline.');
  const runner=await lib.pipeline('image-to-image',MODEL,{
   device:'webgpu',dtype:'fp32',
   progress_callback:event=>{
    if(event?.status==='progress'&&Number.isFinite(Number(event.progress)))
     progress('Загрузка 2× модели: '+Math.round(Number(event.progress))+'%');
   }
  });
  if(typeof runner!=='function')throw Error('Swin2SR недоступна на этом устройстве.');
  loaded=runner;
  progress('Локальная Swin2SR готова.');
  return runner;
 })().catch(error=>{initializing=null;throw error;});
 return initializing;
}
const png=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>
 blob?.type==='image/png'&&blob.size>300?resolve(blob):reject(Error('Не удалось сохранить улучшенный PNG')),'image/png'));
async function centerSquare(blob){
 const bitmap=await global.createImageBitmap(blob);
 try{
  if(bitmap.width!==720||bitmap.height!==1280)
   throw Error('Сначала нужен вертикальный Janus-кадр 720×1280.');
  const canvas=global.document.createElement('canvas');
  canvas.width=384;canvas.height=384;
  const context=canvas.getContext('2d');
  if(!context)throw Error('Canvas 2D недоступен.');
  // Janus 384x384 was scaled to a centered 720x720 square; don't run
  // super-resolution over blurred filler, which is not generated detail.
  context.drawImage(bitmap,0,280,720,720,0,0,384,384);
  return canvas;
 }finally{bitmap.close?.();}
}
async function enhance(blob,{onProgress=()=>{}}={}){
 if(busy)throw Error('Улучшение другого кадра ещё выполняется.');
 if(!blob||blob.type!=='image/png'||blob.size<300||blob.size>24*1024*1024)
  throw Error('Нужен локально созданный Janus PNG до 24 МБ.');
 busy=true;
 try{
  const source=await centerSquare(blob);
  const runner=await initialize(onProgress);
  onProgress('Swin2SR ×2 уточняет детали в браузере; это не новая фотореалистичная генерация…');
  const raw=await runner(source);
  if(!raw||raw.width!==768||raw.height!==768||![3,4].includes(raw.channels)||
   !raw.data||raw.data.length!==raw.width*raw.height*raw.channels)
   throw Error('Swin2SR вернула неожиданное изображение, исходный кадр сохранён.');
  const compose=global.__studioLocalImage?.toVerticalCanvas;
  if(typeof compose!=='function')throw Error('Форматирование Janus-кадра недоступно.');
  const canvas=compose(raw);
  const result=await png(canvas);
  onProgress('Готово: исходная квадратная область уточнена до 768×768 и помещена в 720×1280. Просмотри результат.');
  return {blob:result,source:'local-upscale',model:MODEL,
   nativeWidth:768,nativeHeight:768,width:720,height:1280,externalAIRequests:0};
 }finally{busy=false;}
}
global.__studioImageUpscale=Object.freeze({model:MODEL,available,initialize,enhance,status:()=>loaded?'ready':initializing?'loading':'idle'});
})(window);
