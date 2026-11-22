import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_NARRATION_CHARS,normalizeNarration,splitNarration,joinWavBuffers} from '../free-start/voice-output.mjs';
function wav(samples,rate=22050){
 const buf=new ArrayBuffer(44+samples.length*2),v=new DataView(buf);
 const tag=(pos,s)=>{for(let i=0;i<s.length;i++)v.setUint8(pos+i,s.charCodeAt(i));};
 tag(0,'RIFF');v.setUint32(4,buf.byteLength-8,true);tag(8,'WAVE');
 tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);
 v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);
 v.setUint16(32,2,true);v.setUint16(34,16,true);
 tag(36,'data');v.setUint32(40,samples.length*2,true);
 for(let i=0;i<samples.length;i++)v.setInt16(44+i*2,samples[i],true);
 return buf;
}
test('long Russian narration becomes sentence-sized chunks with preserved words',()=>{
 assert.equal(normalizeNarration('Слова\n  в разных абзацах'), 'Слова в разных абзацах');
 const text=Array(22).fill('Это большой русский текст для генерации голоса.').join(' ');
 const parts=splitNarration(text);
 assert.ok(parts.length>=2);
 assert.deepEqual(parts.join(' '),text);
 assert.ok(parts.every(p=>p.length<=370));
 assert.ok(parts.slice(0,-1).every(p=>p.endsWith('.')));
 assert.equal(splitNarration('Привет, мир.').length,1);
});
test('up to 2500 characters allowed, blank or too long rejected',()=>{
 const text='привет '.repeat(350).trim();
 assert.ok(text.length<=MAX_NARRATION_CHARS);
 assert.ok(splitNarration(text).length<=16);
 assert.throws(()=>splitNarration('  \n   '),/текст/i);
 assert.throws(()=>splitNarration('Я'.repeat(MAX_NARRATION_CHARS+1)),/2500/);
 assert.throws(()=>splitNarration('тест',{maxChars:40}),/фрагмента/i);
});
test('joining several WAVs creates standard single PCM16 RIFF, with a clean gap',()=>{
 const rate=8000;
 const a=new Int16Array(1000),b=new Int16Array(1100);
 for(let i=150;i<850;i++)a[i]=Math.round(8500*Math.sin(i*0.1));
 for(let i=100;i<1000;i++)b[i]=Math.round(11000*Math.sin(i*0.1));
 const combined=joinWavBuffers([wav(a,rate),wav(b,rate)],{normalize:false,gapMs:100});
 const v=new DataView(combined);
 assert.equal(combined.byteLength,44+v.getUint32(40,true));
 assert.equal(v.getUint32(24,true),rate);
 assert.equal(v.getUint16(20,true),1);
 assert.equal(v.getUint16(22,true),1);
 assert.equal(v.getUint16(34,true),16);
 assert.ok(combined.byteLength>44+((700+900+800)*2));
 assert.equal(combined.byteLength,44+((1000+1100+800)*2));
});
test('mastering raises quiet audible speech without clipping',()=>{
 const s=new Int16Array(1000);for(let i=100;i<900;i++)s[i]=i%2?900:-900;
 const raw=joinWavBuffers([wav(s)],{normalize:false});
 const boosted=joinWavBuffers([wav(s)],{normalize:true});
 const peak=buffer=>{
  const v=new DataView(buffer);let p=0;
  for(let i=44;i<buffer.byteLength;i+=2)p=Math.max(p,Math.abs(v.getInt16(i,true)));
  return p;
 };
 assert.ok(peak(boosted)>peak(raw));
 assert.ok(peak(boosted)<=32767);
});
test('invalid and mismatched audio fails without publishing incomplete WAV',()=>{
 const good=wav(new Int16Array(1500),22050);
 assert.throws(()=>joinWavBuffers([]),/фрагментов/i);
 assert.throws(()=>joinWavBuffers([good,wav(new Int16Array(1500),16000)]),/частота/i);
 assert.throws(()=>joinWavBuffers([new ArrayBuffer(20)]),/WAV/i);
 assert.throws(()=>joinWavBuffers([good],{gapMs:500}),/пауза/i);
 const v=new DataView(good);v.setUint16(20,3,true);
 assert.throws(()=>joinWavBuffers([good]),/PCM16/i);
});
