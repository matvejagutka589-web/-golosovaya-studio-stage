// Free on-device portrait segmentation using MediaPipe (Apache-2.0 model).
// This only cuts out whole people. It does NOT synthesize limbs/faces/gestures.
// Run on CPU; weights are ~250 KB, much smaller than Janus image generation.
(function(global){
'use strict';
const SDK='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/+esm';
const WASM='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm';
const MODEL='https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
let pending=null,segmenter=null;
const dimensions={width:360,height:640};
function supported(){
 return Boolean(global.document?.createElement&&global.fetch&&
   (typeof global.createImageBitmap==='function'||
   (typeof global.Image==='function'&&typeof global.URL?.createObjectURL==='function')));
}
async function initialize(progress=()=>{}){
 if(segmenter)return segmenter;
 if(pending)return pending;
 pending=(async()=>{
  if(!supported())throw Error('Браузер не поддерживает обработку кадров. Нужен Chrome на Android.');
  progress('Загружаем маленькую модель выделения людей (~250 КБ) и MediaPipe WASM…');
  const lib=await import(SDK);
  if(!lib.FilesetResolver?.forVisionTasks||!lib.ImageSegmenter?.createFromOptions)
   throw Error('Библиотека MediaPipe недоступна.');
  const vision=await lib.FilesetResolver.forVisionTasks(WASM);
  segmenter=await lib.ImageSegmenter.createFromOptions(vision,{
    baseOptions:{modelAssetPath:MODEL,delegate:'CPU'},
    runningMode:'IMAGE',outputCategoryMask:false,outputConfidenceMasks:true
  });
  progress('MediaPipe готов. Человек будет выделен локально на телефоне.');
  return segmenter;
 })().catch(error=>{pending=null;throw error;});
 return pending;
}
// Some Android browsers cannot decode blobs as ImageBitmap even though
// canvas drawing with HTMLImageElement works. Both paths remain on-device.
async function decodePortrait(blob){
 if(typeof global.createImageBitmap==='function'){
  try{
   const bitmap=await global.createImageBitmap(blob);
   if(bitmap?.width>0&&bitmap?.height>0)
    return {image:bitmap,width:bitmap.width,height:bitmap.height,dispose:()=>bitmap.close?.()};
  }catch{}
 }
 if(typeof global.Image!=='function'||typeof global.URL?.createObjectURL!=='function')
  throw Error('Браузер не смог открыть фото. Используй актуальный Chrome на Android.');
 const url=global.URL.createObjectURL(blob);
 try{
  const img=await new Promise((resolve,reject)=>{
   const element=new global.Image();
   element.onload=()=>resolve(element);
   element.onerror=()=>reject(Error('Не удалось открыть исходное фото.'));
   element.src=url;
  });
  const width=img.naturalWidth||img.width,height=img.naturalHeight||img.height;
  if(!width||!height)throw Error('Исходное фото не имеет размера.');
  return {image:img,width,height,dispose:()=>global.URL.revokeObjectURL(url)};
 }catch(error){global.URL.revokeObjectURL(url);throw error;}
}
const clamp=value=>Math.max(0,Math.min(1,value));
function isolateMask(personMask,image,documentLike=global.document,ImageDataLike=global.ImageData){
 const w=dimensions.width,h=dimensions.height;
 const count=w*h;
 if(!personMask||personMask.length!==count)throw Error('Маска человека имеет неверные размеры.');
 const rgba=new Uint8ClampedArray(count*4);
 const original=image.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
 let subjectPixels=0;
 for(let p=0;p<count;p++){
  const probability=Number(personMask[p]);
  if(!Number.isFinite(probability))throw Error('Модель вернула некорректную маску.');
  const opacity=clamp((probability-0.22)/0.57);
  if(probability>0.5)subjectPixels++;
  const k=p*4;
  rgba[k]=original[k];rgba[k+1]=original[k+1];rgba[k+2]=original[k+2];
  rgba[k+3]=Math.round(255*opacity);
 }
 const fraction=subjectPixels/count;
 if(fraction<0.035||fraction>0.77)
  throw Error('Человек не выделен достаточно точно (площадь '+Math.round(100*fraction)+'%). Возьми другой кадр или используй обычную камеру.');
 const small=documentLike.createElement('canvas');small.width=w;small.height=h;
 small.getContext('2d').putImageData(new ImageDataLike(rgba,w,h),0,0);
 const result=documentLike.createElement('canvas');result.width=720;result.height=1280;
 result.getContext('2d').drawImage(small,0,0,720,1280);
 return {canvas:result,subjectPercent:Math.round(100*fraction)};
}
const toBlob=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>
 blob&&blob.size>=1000?resolve(blob):reject(Error('Не удалось создать прозрачный PNG переднего плана')),'image/png'));
async function cutout(imageBlob,{progress=()=>{}}={}){
 if(!imageBlob||imageBlob.size<80||imageBlob.size>24*1024*1024)
  throw Error('Нужно исходное изображение JPG/PNG размером до 24 МБ.');
 const engine=await initialize(progress);
 const decoded=await decodePortrait(imageBlob);
 let result;
 try{
  const canvas=global.document.createElement('canvas');
  canvas.width=dimensions.width;canvas.height=dimensions.height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('Canvas 2D недоступен');
  const scale=Math.max(dimensions.width/decoded.width,dimensions.height/decoded.height);
  const dw=decoded.width*scale,dh=decoded.height*scale;
  ctx.drawImage(decoded.image,(dimensions.width-dw)/2,(dimensions.height-dh)/2,dw,dh);
  progress('Модель выделяет человека; генерация проходит на процессоре устройства…');
  const inference=engine.segment(canvas);
  try{
   const masks=inference.confidenceMasks;
   if(!Array.isArray(masks)||!masks.length)throw Error('Модель не вернула маску человека.');
   // The single-channel selfie model returns one class confidence mask.
   // Some MediaPipe builds report background + person; take the LAST class.
   const mask=masks[masks.length-1];
   const probabilities=mask.getAsFloat32Array();
   let values=probabilities;
   if(mask.width!==dimensions.width||mask.height!==dimensions.height){
    // The official ImageSegmenter output normally matches input size.
    // Reject incompatible runtime output rather than silently misalign layers.
    throw Error('Размер маски не совпал с исходным изображением.');
   }
   result=isolateMask(values,canvas);
  }finally{
   for(const mask of inference?.confidenceMasks||[])mask.close?.();
   inference?.categoryMask?.close?.();
   inference?.close?.();
  }
  }finally{decoded.dispose();}
 const blob=await toBlob(result.canvas);
 progress('Передний план вырезан ('+result.subjectPercent+'% кадра). Проверь края фигуры.');
 return {blob,subjectPercent:result.subjectPercent,originalWidth:decoded.width,originalHeight:decoded.height,
   outputWidth:720,outputHeight:1280,model:'MediaPipe SelfieSegmenter',source:'on-device-cpu',externalAIRequests:0};
}
global.__studioPersonCutout=Object.freeze({supported,initialize,cutout,isolateMask,status:()=>segmenter?'ready':pending?'loading':'idle',model:MODEL});
})(window);
