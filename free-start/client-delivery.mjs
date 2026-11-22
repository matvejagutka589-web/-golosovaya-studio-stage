// Self-contained, offline order handoff as a standards-compliant STORE-only ZIP.
// Intentionally no accounts, payments, email delivery, external APIs or storage.
const MAX_WAV=35*1024*1024;
const MAX_SCRIPT=2500;
const encoder=new TextEncoder();
const crcTable=Array.from({length:256},(_,i)=>{
 let c=i;
 for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;
 return c>>>0;
});
export function crc32(bytes){
 let crc=0xffffffff;
 for(const b of bytes)crc=crcTable[(crc^b)&255]^(crc>>>8);
 return (crc^0xffffffff)>>>0;
}
const tag=(view,offset,word)=>{
 if(view.byteLength<offset+word.length)return false;
 for(let i=0;i<word.length;i++)if(view.getUint8(offset+i)!==word.charCodeAt(i))return false;
 return true;
};
export function getWavDuration(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<44)
  throw Error('Пустой WAV.');
 const v=new DataView(buffer);
 if(!tag(v,0,'RIFF')||!tag(v,8,'WAVE')||!tag(v,12,'fmt ')||!tag(v,36,'data'))
  throw Error('Требуется стандартный WAV PCM.');
 const channels=v.getUint16(22,true),rate=v.getUint32(24,true);
 const bits=v.getUint16(34,true),size=v.getUint32(40,true),format=v.getUint16(20,true);
 if(format!==1||bits!==16||channels!==1||rate<8000||rate>48000
    ||size+44!==buffer.byteLength||size%2!==0)
  throw Error('Неверный WAV PCM16.');
 const seconds=size/(rate*channels*(bits/8));
 if(!Number.isFinite(seconds)||seconds<=0||seconds>360)
  throw Error('Слишком длинное или пустое аудио.');
 return seconds;
}
export function safeOrderName(value){
 const name=String(value??'').normalize('NFC')
   .replace(/[^\p{L}\p{N} _-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,45);
 return name.trim()||'zakaz';
}
const u16=(view,i,x)=>view.setUint16(i,x,true);
const u32=(view,i,x)=>view.setUint32(i,x>>>0,true);
function fileEntries(files){
 if(!Array.isArray(files)||files.length<1||files.length>8)
  throw Error('Недопустимый состав ZIP.');
 const names=new Set();
 return files.map(f=>{
  if(typeof f.name!=='string'||!/^[A-Za-z0-9._-]{1,60}$/.test(f.name)
     ||f.name==='.'||f.name==='..'||names.has(f.name))
   throw Error('Недопустимое имя файла в архиве.');
  names.add(f.name);
  if(!(f.data instanceof Uint8Array)||f.data.byteLength>MAX_WAV)
   throw Error('Некорректный файл ZIP.');
  return {name:encoder.encode(f.name),data:f.data,crc:crc32(f.data)};
 });
}
export function createZip(files){
 const entries=fileEntries(files);
 let localSize=0,centralSize=0;
 for(const f of entries){
  localSize+=30+f.name.length+f.data.length;
  centralSize+=46+f.name.length;
 }
 if(localSize+centralSize+22>42*1024*1024)
  throw Error('Пакет превышает допустимый размер.');
 const buf=new ArrayBuffer(localSize+centralSize+22);
 const v=new DataView(buf),u=new Uint8Array(buf);
 let at=0,central=localSize;
 for(const f of entries){
  const start=at;
  u32(v,at,0x04034b50);u16(v,at+4,20);u16(v,at+6,0);
  u16(v,at+8,0);u16(v,at+10,0);u16(v,at+12,0);
  u32(v,at+14,f.crc);u32(v,at+18,f.data.length);
  u32(v,at+22,f.data.length);u16(v,at+26,f.name.length);u16(v,at+28,0);
  u.set(f.name,at+30);u.set(f.data,at+30+f.name.length);
  at+=30+f.name.length+f.data.length;

  u32(v,central,0x02014b50);u16(v,central+4,20);u16(v,central+6,20);
  u16(v,central+8,0);u16(v,central+10,0);
  u16(v,central+12,0);u16(v,central+14,0);
  u32(v,central+16,f.crc);u32(v,central+20,f.data.length);
  u32(v,central+24,f.data.length);u16(v,central+28,f.name.length);
  u16(v,central+30,0);u16(v,central+32,0);u16(v,central+34,0);
  u16(v,central+36,0);u32(v,central+38,0);
  u32(v,central+42,start);u.set(f.name,central+46);
  central+=46+f.name.length;
 }
 if(at!==localSize||central!==localSize+centralSize)
  throw Error('Ошибка записи архива.');
 const end=localSize+centralSize;
 u32(v,end,0x06054b50);u16(v,end+4,0);u16(v,end+6,0);
 u16(v,end+8,entries.length);u16(v,end+10,entries.length);
 u32(v,end+12,centralSize);u32(v,end+16,localSize);u16(v,end+20,0);
 return buf;
}
export async function makeClientPackage({
 wav,script,voiceId,title='',normalize=true,createdAt=new Date().toISOString()
}={}){
 if(!(wav instanceof Blob)||wav.size<128||wav.size>MAX_WAV)
  throw Error('Сначала создай корректную озвучку.');
 const raw=await wav.arrayBuffer();
 const seconds=getWavDuration(raw);
 const words=String(script||'').replace(/\s+/g,' ').trim();
 if(!words||words.length>MAX_SCRIPT)
  throw Error('Текст заказа отсутствует или слишком длинный.');
 const voices={'ru_RU-denis-medium':'Денис','ru_RU-dmitri-medium':'Дмитрий'};
 if(!Object.hasOwn(voices,voiceId))throw Error('Неизвестный голос.');
 if(typeof createdAt!=='string'||!Number.isFinite(Date.parse(createdAt)))
  throw Error('Неверная дата документа.');
 const name=safeOrderName(title);
 const metadata={
  schema:'golosovaya-client-delivery-v1',
  project:name,
  voice:voices[voiceId],
  voiceId,
  durationSeconds:Math.round(seconds*100)/100,
  normalized:Boolean(normalize),
  createdAt:new Date(createdAt).toISOString(),
  files:['voice.wav','script.txt','README.txt','manifest.json'],
  paymentVerified:false,
  commercialRightsVerified:false
 };
 const note=[
  'ГОЛОСОВАЯ STUDIO — МАТЕРИАЛЫ ЗАКАЗА',
  'Проект: '+name,
  'Озвучка: '+voices[voiceId],
  'Длительность: '+metadata.durationSeconds+' сек.',
  '',
  'voice.wav — готовое аудио; script.txt — текст озвучки.',
  'Пакет сформирован локально и автоматически никому не отправлялся.',
  'Оплата и коммерческие права голосовой модели этим ZIP не подтверждаются.',
  'Проверь качество, лицензии и соответствие заказа перед выдачей клиенту.'
 ].join('\n')+'\n';
 const zip=createZip([
  {name:'voice.wav',data:new Uint8Array(raw)},
  {name:'script.txt',data:encoder.encode(words+'\n')},
  {name:'README.txt',data:encoder.encode(note)},
  {name:'manifest.json',data:encoder.encode(JSON.stringify(metadata,null,2)+'\n')}
 ]);
 return {
  blob:new Blob([zip],{type:'application/zip'}),
  filename:'golosovaya-'+name.replace(/ /g,'-')+'.zip',
  metadata
 };
}
