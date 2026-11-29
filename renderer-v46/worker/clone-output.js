// Reject a model result that contains a long silent gap while words are pending.
// Inspect the PCM header only; compressed formats are left to the browser decoder.
export function cloneOutputProblem(bytes,text){
 if(bytes.length<44||String.fromCharCode(...bytes.subarray(0,4))!=='RIFF'||String.fromCharCode(...bytes.subarray(8,12))!=='WAVE')return null;
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let format=0,channels=0,rate=0,bits=0,dataOffset=-1,dataSize=0;
 for(let offset=12;offset+8<=bytes.length;){
  const size=view.getUint32(offset+4,true),end=offset+8+size;
  if(end>bytes.length)break;
  const tag=String.fromCharCode(...bytes.subarray(offset,offset+4));
  if(tag==='fmt '&&size>=16){format=view.getUint16(offset+8,true);channels=view.getUint16(offset+10,true);rate=view.getUint32(offset+12,true);bits=view.getUint16(offset+22,true);}
  if(tag==='data'){dataOffset=offset+8;dataSize=size;break;}
  offset=end+(size&1);
 }
 if(dataOffset<0||!rate||channels<1||channels>2||!((format===1&&bits===16)||(format===3&&bits===32)))return null;
 const frameBytes=channels*bits/8,totalFrames=Math.floor(dataSize/frameBytes),duration=totalFrames/rate;
 if(duration<.3)return 'Сервер вернул слишком короткий звук.';
 const words=(String(text).match(/[\p{L}\p{N}]+/gu)||[]).length;
 if(words<6||duration<5)return null;
 const windowFrames=Math.max(1,Math.floor(rate*.2));let silent=0,longest=0,active=0;
 for(let from=0;from<totalFrames;from+=windowFrames){
  let energy=0,n=0;
  for(let frame=from;frame<Math.min(from+windowFrames,totalFrames);frame+=Math.max(1,Math.floor(rate/12000))){
   const at=dataOffset+frame*frameBytes;
   const sample=format===1?view.getInt16(at,true)/32768:view.getFloat32(at,true);
   if(Number.isFinite(sample)){energy+=sample*sample;n++;}
  }
  if(n&&Math.sqrt(energy/n)>.001){active++;silent=0;}else{silent++;longest=Math.max(longest,silent);}
 }
 if(longest*.2>Math.max(2.8,duration*.32)&&active*.2<duration*.8)return 'Нейромодель вернула длинный пустой участок вместо речи.';
 return null;
}
