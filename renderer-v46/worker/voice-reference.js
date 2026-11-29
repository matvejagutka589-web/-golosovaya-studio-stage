import {fail} from './http.js';
export function checkReference(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<44||bytes.length>720044)fail('Нужен WAV до 15 секунд: 24 кГц, моно, PCM16.');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),ascii=(a,b)=>new TextDecoder().decode(bytes.subarray(a,b));
 if(ascii(0,4)!=='RIFF'||ascii(8,12)!=='WAVE'||ascii(12,16)!=='fmt '||v.getUint32(16,true)!==16||v.getUint16(20,true)!==1||v.getUint16(22,true)!==1||v.getUint32(24,true)!==24000||v.getUint16(34,true)!==16||ascii(36,40)!=='data'||v.getUint32(40,true)!==bytes.length-44||(bytes.length-44)%2)fail('Нужен стандартный WAV 24 кГц · моно · PCM16.');
 const duration=(bytes.length-44)/48000;if(duration<4)fail('Добавь минимум 4 секунды чистой речи.');let energy=0;for(let i=44;i<bytes.length;i+=2)energy+=(v.getInt16(i,true)/32768)**2;if(Math.sqrt(energy/((bytes.length-44)/2))<.001)fail('Образец слишком тихий или пустой.');return duration;
}
