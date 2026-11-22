// PNG icons for Android installability, generated in memory without external assets.
import {deflateSync} from 'node:zlib';
function crc32(buffer){
 let crc=0xffffffff;
 for(const byte of buffer){
  crc^=byte;
  for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 }
 return (crc^0xffffffff)>>>0;
}
function pngChunk(type,data){
 const name=Buffer.from(type,'ascii'),size=Buffer.alloc(4),checksum=Buffer.alloc(4);
 size.writeUInt32BE(data.length);checksum.writeUInt32BE(crc32(Buffer.concat([name,data])));
 return Buffer.concat([size,name,data,checksum]);
}
function insideRoundRect(x,y,left,top,right,bottom,radius){
 if(x<left||x>=right||y<top||y>=bottom)return false;
 const cx=Math.max(left+radius,Math.min(x,right-radius));
 const cy=Math.max(top+radius,Math.min(y,bottom-radius));
 return (x-cx)**2+(y-cy)**2<=radius**2;
}
export function createPwaIcon(size){
 if(size!==192&&size!==512)throw Error('Unsupported PWA icon dimensions');
 const raw=Buffer.alloc(size*(size*4+1));const s=size/192;
 const fill=(x,y)=> {
  const waveBars=[[45,74,53,118],[64,60,72,131],[83,48,91,145],[102,65,110,132],[121,82,129,118],[139,73,147,122]];
  if(waveBars.some(([a,b,c,d])=>insideRoundRect(x,y,a*s,b*s,c*s,d*s,4*s)))return [193,239,170,255];
  const outer=insideRoundRect(x,y,24*s,24*s,168*s,168*s,35*s);
  const inner=insideRoundRect(x,y,29*s,29*s,163*s,163*s,30*s);
  if(outer&&!inner)return [167,213,146,255];
  return [17,34,30,255];
 };
 for(let y=0;y<size;y++){
  let row=y*(size*4+1);raw[row]=0;
  for(let x=0;x<size;x++){const color=fill(x,y);let at=row+1+x*4;for(let k=0;k<4;k++)raw[at+k]=color[k];}
 }
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
  pngChunk('IHDR',ihdr),pngChunk('IDAT',deflateSync(raw,{level:9})),pngChunk('IEND',Buffer.alloc(0))]);
}
