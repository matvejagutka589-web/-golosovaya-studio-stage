// Browser/Node pure functions for one-piece Russian WAV narration.
// No model invocation, network requests, paid APIs, or media uploads.
export const MAX_NARRATION_CHARS=2500;
export function normalizeNarration(value){
 return String(value??'').replace(/\s+/g,' ').trim();
}
export function splitNarration(value,{maxChars=370}={}){
 const text=normalizeNarration(value);
 if(!text)throw Error('Добавь текст озвучки.');
 if(text.length>MAX_NARRATION_CHARS)throw Error('Максимум 2500 символов.');
 if(!Number.isInteger(maxChars)||maxChars<120||maxChars>480)
  throw Error('Недопустимая длина фрагмента.');
 const parts=[];
 let rest=text;
 while(rest.length>maxChars){
  const min=Math.floor(maxChars*0.55);
  let cut=0;
  // Prefer natural sentence boundaries, then a word boundary.
  for(let i=maxChars-1;i>=min;i--){
   if(/[.!?;:]/.test(rest[i])&&(i+1===rest.length||/\s/.test(rest[i+1]))){
    cut=i+1;break;
   }
  }
  if(!cut){
   for(let i=maxChars;i>=min;i--){
    if(/\s/.test(rest[i])){cut=i;break;}
   }
  }
  if(!cut)cut=maxChars;
  const chunk=rest.slice(0,cut).trim();
  if(!chunk)throw Error('Не получилось разделить текст.');
  parts.push(chunk);
  rest=rest.slice(cut).trim();
 }
 if(rest)parts.push(rest);
 if(!parts.length||parts.some(p=>p.length>maxChars))
  throw Error('Ошибка разбиения озвучки.');
 return parts;
}
const tag=(view,offset,text)=>[...text].every((ch,i)=>view.getUint8(offset+i)===ch.charCodeAt(0));
function parseWav(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<44)
  throw Error('Пустой или неверный WAV.');
 const view=new DataView(buffer);
 if(!tag(view,0,'RIFF')||!tag(view,8,'WAVE'))
  throw Error('Не найден заголовок WAV.');
 let pos=12,format=null,data=null;
 while(pos+8<=view.byteLength){
  const bytes=view.getUint32(pos+4,true);
  const start=pos+8;
  if(start+bytes>view.byteLength)throw Error('Повреждён WAV.');
  if(tag(view,pos,'fmt ')){
   if(bytes<16)throw Error('Некорректный формат WAV.');
   format={
    type:view.getUint16(start,true),
    channels:view.getUint16(start+2,true),
    rate:view.getUint32(start+4,true),
    bits:view.getUint16(start+14,true)
   };
  }
  if(tag(view,pos,'data'))data={start,bytes};
  pos=start+bytes+(bytes%2);
 }
 if(!format||!data||format.type!==1||format.channels!==1||
    format.bits!==16||format.rate<8000||format.rate>48000||data.bytes%2)
  throw Error('Поддерживается только моно WAV PCM16.');
 if(data.bytes<64)throw Error('В WAV нет аудио.');
 return {view,rate:format.rate,start:data.start,count:data.bytes/2};
}
function amplitude(part,i){return part.view.getInt16(part.start+i*2,true);}
function trim(part){
 const pad=Math.round(part.rate*0.065),threshold=220;
 let first=0,last=part.count-1;
 while(first<part.count&&Math.abs(amplitude(part,first))<threshold)first++;
 if(first===part.count)return {...part,first:0,last:part.count};
 while(last>first&&Math.abs(amplitude(part,last))<threshold)last--;
 return {...part,first:Math.max(0,first-pad),last:Math.min(part.count,last+1+pad)};
}
export function joinWavBuffers(buffers,{normalize=true,gapMs=85}={}){
 if(!Array.isArray(buffers)||buffers.length<1||buffers.length>16)
  throw Error('Некорректное число аудиофрагментов.');
 if(!Number.isFinite(gapMs)||gapMs<0||gapMs>400)
  throw Error('Недопустимая пауза.');
 const parts=buffers.map(b=>trim(parseWav(b)));
 const rate=parts[0].rate;
 if(parts.some(p=>p.rate!==rate))throw Error('Частота WAV-фрагментов не совпадает.');
 const gap=Math.round(rate*gapMs/1000);
 const count=parts.reduce((a,p)=>a+(p.last-p.first),0)+gap*(parts.length-1);
 if(!Number.isSafeInteger(count)||count<=0||count/rate>360||44+count*2>35*1024*1024)
  throw Error('Готовое аудио превышает лимит. Сократи текст.');
 let peak=0;
 for(const p of parts){
  for(let i=p.first;i<p.last;i++)peak=Math.max(peak,Math.abs(amplitude(p,i)));
 }
 // Avoid promoting a nearly silent signal/noise.
 const gain=normalize&&peak>500?Math.min(2.2,29100/peak):1;
 const buffer=new ArrayBuffer(44+count*2);
 const w=new DataView(buffer);
 function bytes(offset,text){for(let i=0;i<text.length;i++)w.setUint8(offset+i,text.charCodeAt(i));}
 bytes(0,'RIFF');w.setUint32(4,buffer.byteLength-8,true);bytes(8,'WAVE');
 bytes(12,'fmt ');w.setUint32(16,16,true);w.setUint16(20,1,true);
 w.setUint16(22,1,true);w.setUint32(24,rate,true);
 w.setUint32(28,rate*2,true);w.setUint16(32,2,true);w.setUint16(34,16,true);
 bytes(36,'data');w.setUint32(40,count*2,true);
 let cursor=44, written=0;
 for(let j=0;j<parts.length;j++){
  const p=parts[j],n=p.last-p.first,fade=Math.min(Math.round(rate*.008),Math.floor(n/2));
  for(let i=0;i<n;i++){
   let amp=amplitude(p,p.first+i)*gain;
   if(fade&&i<fade)amp*=i/fade;
   if(fade&&n-i<=fade)amp*=(n-i-1)/fade;
   const limited=Math.max(-32768,Math.min(32767,Math.round(amp)));
   w.setInt16(cursor,limited,true);cursor+=2;written++;
  }
  if(j<parts.length-1){
   cursor+=gap*2;written+=gap;
  }
 }
 if(written!==count||cursor!==buffer.byteLength)throw Error('Ошибка сборки WAV.');
 return buffer;
}
