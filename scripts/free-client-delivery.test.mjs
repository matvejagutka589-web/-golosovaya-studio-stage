import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {crc32,getWavDuration,safeOrderName,createZip,makeClientPackage}
 from '../free-start/client-delivery.mjs';
const decoder=new TextDecoder();
function toneWav({rate=22050,seconds=1}={}){
 const samples=Math.floor(rate*seconds);
 const buffer=new ArrayBuffer(44+samples*2),v=new DataView(buffer),u=new Uint8Array(buffer);
 function tag(at,s){for(let i=0;i<s.length;i++)u[at+i]=s.charCodeAt(i);}
 tag(0,'RIFF');v.setUint32(4,buffer.byteLength-8,true);tag(8,'WAVE');
 tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);
 v.setUint16(22,1,true);v.setUint32(24,rate,true);
 v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
 tag(36,'data');v.setUint32(40,samples*2,true);
 for(let i=0;i<samples;i++)v.setInt16(44+i*2,Math.round(Math.sin(i*.05)*12000),true);
 return buffer;
}
function readZipStore(buffer){
 const view=new DataView(buffer),u=new Uint8Array(buffer),result=new Map();
 let at=0;
 while(at+4<buffer.byteLength&&view.getUint32(at,true)===0x04034b50){
  const method=view.getUint16(at+8,true),crc=view.getUint32(at+14,true);
  const packed=view.getUint32(at+18,true),size=view.getUint32(at+22,true);
  const nameBytes=view.getUint16(at+26,true),extras=view.getUint16(at+28,true);
  assert.equal(method,0);assert.equal(packed,size);assert.equal(extras,0);
  const filename=decoder.decode(u.subarray(at+30,at+30+nameBytes));
  const data=u.subarray(at+30+nameBytes,at+30+nameBytes+size);
  assert.equal(data.byteLength,size);
  assert.equal(crc32(data),crc);
  assert.equal(result.has(filename),false);
  result.set(filename,data);
  at+=30+nameBytes+size;
 }
 assert.equal(view.getUint32(at,true),0x02014b50);
 const endOffset=buffer.byteLength-22;
 assert.equal(view.getUint32(endOffset,true),0x06054b50);
 assert.equal(view.getUint16(endOffset+10,true),result.size);
 assert.equal(view.getUint32(endOffset+16,true),at);
 return result;
}
test('ZIP CRC32 matches standard test vector and no zip-slip paths',()=>{
 assert.equal(crc32(new TextEncoder().encode('123456789')),0xcbf43926);
 assert.throws(()=>createZip([{name:'../secret.txt',data:new Uint8Array([1])}]),/имя/);
 assert.throws(()=>createZip([
  {name:'a.txt',data:new Uint8Array([1])},
  {name:'a.txt',data:new Uint8Array([2])}
 ]),/имя/);
 assert.throws(()=>createZip([{name:'a.txt',data:new Uint8Array(1)},{name:'b/txt',data:new Uint8Array(1)}]),/имя/);
});
test('safe title excludes path traversal and secret file separators',()=>{
 assert.equal(safeOrderName('../Very\\Dangerous: File'), 'Very Dangerous File');
 assert.equal(safeOrderName('  '),'zakaz');
 assert.equal(safeOrderName('Сталин: фильм №1'),'Сталин фильм 1');
});
test('WAV duration valid and broken RIFF rejected',()=>{
 const buffer=toneWav({rate:22050,seconds:1.5});
 assert.ok(Math.abs(getWavDuration(buffer)-1.5)<0.01);
 assert.throws(()=>getWavDuration(new ArrayBuffer(5)),/WAV/);
 const broken=buffer.slice(0);
 new DataView(broken).setUint16(20,3,true);
 assert.throws(()=>getWavDuration(broken),/PCM16/);
 const short=buffer.slice(0,200);
 assert.throws(()=>getWavDuration(short),/PCM16/);
});
test('voice, Russian UTF-8 script, README, and JSON bundled with integrity',async()=>{
 const script='Привет, это тест работы Голосовой Studio. ';
 const wav=new Blob([toneWav({seconds:2})],{type:'audio/wav'});
 const pack=await makeClientPackage({
  wav,script,voiceId:'ru_RU-denis-medium',title:'Тестовый заказ 1',
  normalize:true,createdAt:'2026-11-22T12:00:00Z'
 });
 assert.match(pack.filename,/golosovaya-.+\.zip$/);
 assert.equal(pack.blob.type,'application/zip');
 const decoded=readZipStore(await pack.blob.arrayBuffer());
 assert.deepEqual(Array.from(decoded.keys()),['voice.wav','script.txt','README.txt','manifest.json']);
 assert.deepEqual(decoded.get('voice.wav'),new Uint8Array(await wav.arrayBuffer()));
 assert.equal(decoder.decode(decoded.get('script.txt')),script.trim()+'\n');
 assert.match(decoder.decode(decoded.get('README.txt')),/автоматически никому не отправлялся/);
 const manifest=JSON.parse(decoder.decode(decoded.get('manifest.json')));
 assert.equal(manifest.schema,'golosovaya-client-delivery-v1');
 assert.equal(manifest.voice,'Денис');
 assert.equal(manifest.durationSeconds,2);
 assert.equal(manifest.commercialRightsVerified,false);
 assert.equal(manifest.paymentVerified,false);
 assert.equal(manifest.project,'Тестовый заказ 1');
});
test('missing WAV, unknown voice, long transcript reject before delivery',async()=>{
 const wav=new Blob([toneWav()],{type:'audio/wav'});
 await assert.rejects(()=>makeClientPackage({script:'Есть текст',voiceId:'ru_RU-denis-medium'}),/озвучку/);
 await assert.rejects(()=>makeClientPackage({wav,script:'Есть текст',voiceId:'no-voice'}),/голос/);
 await assert.rejects(()=>makeClientPackage({wav,script:'  ',voiceId:'ru_RU-denis-medium'}),/Текст/);
 await assert.rejects(()=>makeClientPackage({wav,script:'А'.repeat(2501),voiceId:'ru_RU-denis-medium'}),/Текст/);
});

test('client export UI exists and is connected to browser TTS bundle',async()=>{
 const html=await readFile(new URL('../free-start/voice.html',import.meta.url),'utf8');
 const js=await readFile(new URL('../free-start/tts-client-entry.js',import.meta.url),'utf8');
 assert.match(html,/id="order-name"/);
 assert.match(html,/id="prepare-package"/);
 assert.match(html,/id="download-package"/);
 assert.match(html,/оплаты заказа/);
 assert.match(js,/import \{makeClientPackage\} from '\.\/client-delivery\.mjs'/);
 assert.match(js,/prepare\.addEventListener\('click'/);
 assert.match(js,/lastWav=finalWav/);
 assert.match(js,/zipLink\.href=zipURL/);
 assert.match(js,/clearPackage\(\);prepare\.hidden=true/);
});
