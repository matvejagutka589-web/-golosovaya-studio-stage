// Tiny, dependency-free, on-device *technical* image checks.
// Not a creativity, identity, historical accuracy or copyright judge.
(function(global){
'use strict';
const MIN_SAMPLES=16*16;
function inspectPixels(pixels,width,height,previous=[]){
 if(!(pixels instanceof Uint8ClampedArray)&&!(pixels instanceof Uint8Array))
  throw Error('Неверные пиксели изображения');
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<16||height<16||pixels.length!==width*height*4)
  throw Error('Повреждённый массив RGBA');
 const get=(x,y)=>{
  const sx=Math.min(width-1,Math.max(0,x)),sy=Math.min(height-1,Math.max(0,y));
  const i=(sy*width+sx)*4;
  const alpha=pixels[i+3]/255;
  return Math.round((0.2126*pixels[i]+0.7152*pixels[i+1]+0.0722*pixels[i+2])*alpha+255*(1-alpha));
 };
 const luma=[];
 for(let y=0;y<16;y++)for(let x=0;x<16;x++)
  luma.push(get(Math.floor((x+0.5)*width/16),Math.floor((y+0.5)*height/16)));
 const mean=luma.reduce((a,b)=>a+b,0)/MIN_SAMPLES;
 const deviation=Math.sqrt(luma.reduce((a,b)=>a+(b-mean)**2,0)/MIN_SAMPLES);
 let edges=0,edgeCount=0,bright=0,dark=0;
 for(let y=0;y<16;y++)for(let x=0;x<16;x++){
  const p=luma[y*16+x];
  if(p>=248)bright++;
  if(p<=7)dark++;
  if(x<15){edges+=Math.abs(p-luma[y*16+x+1]);edgeCount++;}
  if(y<15){edges+=Math.abs(p-luma[(y+1)*16+x]);edgeCount++;}
 }
 const averageEdge=edges/edgeCount;
 // dHash on the 64x64 center-framed image, not the blurred background.
 let fingerprint='';
 for(let y=0;y<8;y++)for(let x=0;x<8;x++)
  fingerprint+=get(Math.floor((x+0.5)*width/9),Math.floor((y+0.5)*height/8))>
    get(Math.floor((x+1.5)*width/9),Math.floor((y+0.5)*height/8))?'1':'0';
 const distance=(a,b)=>{
  if(typeof b!=='string'||a.length!==b.length)return 65;
  let n=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;
  return n;
 };
 const prior=previous.filter(x=>typeof x?.fingerprint==='string');
 const matches=prior.map(x=>({scene:x.scene,distance:distance(fingerprint,x.fingerprint)}))
  .sort((a,b)=>a.distance-b.distance);
 const similar=deviation>=16&&averageEdge>=4&&
  matches.length>0&&matches[0].distance<=4?matches[0]:null;
 const flags=[];
 if(deviation<9||dark>245||bright>245)flags.push('Почти однотонный кадр');
 if(mean<20)flags.push('Очень тёмный кадр');
 if(mean>240)flags.push('Пересвеченный кадр');
 if(averageEdge<3&&deviation>=9)flags.push('Мало различимых деталей');
 if(similar)flags.push('Похож на AI-кадр сцены '+(similar.scene+1));
 // Only reject nearly uniform or obviously duplicate technical output.
 // Low sharpness alone is advisory: atmospheric scenes can be naturally soft.
 const critical=deviation<9||dark>245||bright>245||Boolean(similar);
 return {
  mean:Math.round(mean),contrast:Math.round(deviation*10)/10,
  edge:Math.round(averageEdge*10)/10,fingerprint,
  critical,similarScene:similar?.scene??null,flags,checked:true
 };
}
async function inspectBlob(blob,previous=[]){
 if(!blob||blob.type!=='image/png'||blob.size<300)
  throw Error('Нужен корректный PNG для проверки');
 const maker=global.createImageBitmap;
 if(typeof maker!=='function')return {checked:false,critical:false,flags:['Автоматическая проверка недоступна: оцени изображение вручную.'],fingerprint:null};
 const bitmap=await maker(blob);
 let canvas;
 try{
  if(!Number.isInteger(bitmap.width)||bitmap.width<64||!Number.isInteger(bitmap.height)||bitmap.height<64)
   throw Error('Недопустимые размеры AI-кадра');
  canvas=global.document.createElement('canvas');
  canvas.width=64;canvas.height=64;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('Нет Canvas 2D');
  // Janus creates a centred square with a blurred letterbox, so evaluate
  // the generated central content, rather than the deliberately blurred bars.
  const side=Math.min(bitmap.width,bitmap.height);
  ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,64,64);
  const rgba=ctx.getImageData(0,0,64,64).data;
  return inspectPixels(rgba,64,64,previous);
 }finally{bitmap.close?.();}
}
global.__studioImageQuality=Object.freeze({inspectBlob,inspectPixels});
})(window);
