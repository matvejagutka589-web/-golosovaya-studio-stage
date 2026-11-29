// Timing metadata travels inside the same PCM WAV; never change the waveform.
export function tokens(s){return String(s||'').toLowerCase().replace(/ё/g,'е').match(/[а-яa-z0-9]+/gu)||[];}
export function validateCues(cues,duration,text,words=false){
 if(!Array.isArray(cues)||!cues.length||cues.length>1000||!Number.isFinite(duration)||duration<=0)return null;
 let end=0,out=[];
 for(const c of cues){if(!c||typeof c.text!=='string'||c.text.length>500||!tokens(c.text).length||(words&&tokens(c.text).length!==1)||!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.start<end-.001||c.end<=c.start||c.end>duration+.001)return null;end=c.end;out.push({text:c.text,start:c.start,end:Math.min(duration,c.end)});}
 return tokens(out.map(c=>c.text).join(' ')).join(' ')===tokens(text).join(' ')?out:null;
}
export function parseEdgeMetadata(frame){
 if(typeof frame!=='string'||frame.length>65536||!/^Path:\s*audio\.metadata\s*$/mi.test(frame))return [];
 try{const i=frame.indexOf('\r\n\r\n');if(i<0)return [];const rows=JSON.parse(frame.slice(i+4)).Metadata;if(!Array.isArray(rows)||rows.length>1000)return [];
 return rows.filter(x=>x?.Type==='WordBoundary').flatMap(x=>{const d=x.Data,s=d?.Offset/1e7,e=(d?.Offset+d?.Duration)/1e7,t=d?.text?.Text;return typeof t==='string'&&tokens(t).length===1&&Number.isFinite(s)&&Number.isFinite(e)&&s>=0&&e>s&&e<=120?[{text:t,start:s,end:e}]:[];});}catch{return [];}
}
export function pcmFingerprint(bytes){
 const p=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength);let a=2166136261,b=0x9e3779b9;
 for(let i=0;i<p.length;i++){a=Math.imul(a^p[i],16777619);b=Math.imul(b^p[i],2246822519);}
 return p.length+':'+(a>>>0).toString(16)+':'+(b>>>0).toString(16);
}
const remembered=new WeakMap();
export function rememberWords(samples,cues,text,rate=24000){const valid=validateCues(cues,samples.length/rate,text,true);if(valid)remembered.set(samples,{cues:valid,fingerprint:pcmFingerprint(samples)});}
export function collectTrackTiming(take,rate,gap){
 if(!take?.parts?.length||!Number.isFinite(rate)||rate<=0)return null;
 let offset=0,allWords=[],allPhrases=[],wordOK=true,phraseOK=true;
 for(let i=0;i<take.parts.length;i++){
  const part=take.parts[i],samples=part.samples;if(!(samples instanceof Int16Array)||part.rate!==rate)return null;
  const secs=samples.length/rate,record=remembered.get(samples);
  const w=record&&record.fingerprint===pcmFingerprint(samples)&&validateCues(record.cues,secs,part.text,true),p=validateCues(part.cues,secs,part.text,false);
  if(w)allWords.push(...w.map(c=>({...c,start:c.start+offset,end:c.end+offset})));else wordOK=false;
  if(p)allPhrases.push(...p.map(c=>({...c,start:c.start+offset,end:c.end+offset})));else phraseOK=false;
  offset+=secs;if(i<take.parts.length-1){const g=gap(take,part,take.parts[i+1]);if(!Number.isFinite(g)||g<0)return null;offset+=Math.round(rate*g/1000)/rate;}
 }
 const kind=wordOK?'provider-words':'phrase-cues',cues=wordOK?allWords:phraseOK?allPhrases:null;
 const valid=validateCues(cues,offset,take.script,wordOK);return valid?{kind,cues:valid,seconds:offset}:null;
}
export function timingChunk(samples,rate,timing){
 if(!timing||!['provider-words','phrase-cues'].includes(timing.kind)||Math.abs(timing.seconds-samples.length/rate)>.001)return null;
 const text=timing.cues?.map(c=>c.text).join(' '),cues=validateCues(timing.cues,samples.length/rate,text,timing.kind==='provider-words');if(!cues)return null;
 const raw=new TextEncoder().encode(JSON.stringify({version:1,kind:timing.kind,rate,fingerprint:pcmFingerprint(samples),cues}));if(raw.length>128000)return null;
 const chunk=new Uint8Array(8+raw.length+(raw.length%2));chunk.set([103,84,73,77]);new DataView(chunk.buffer).setUint32(4,raw.length,true);chunk.set(raw,8);return chunk;
}
export function readTimingWav(buffer){
 try{const v=new DataView(buffer),bytes=new Uint8Array(buffer),tag=i=>String.fromCharCode(...bytes.subarray(i,i+4));
 if(bytes.length<44||tag(0)!=='RIFF'||tag(8)!=='WAVE'||v.getUint32(4,true)+8!==bytes.length)return null;
 let rate=0,pcm=null,meta=null;
 for(let i=12;i+8<=bytes.length;){const id=tag(i),n=v.getUint32(i+4,true),p=i+8;if(p+n>bytes.length)return null;
 if(id==='fmt '){if(n<16||v.getUint16(p,true)!==1||v.getUint16(p+2,true)!==1||v.getUint16(p+14,true)!==16)return null;rate=v.getUint32(p+4,true);}
 if(id==='data'){if(pcm||n%2)return null;pcm=bytes.subarray(p,p+n);}
 if(id==='gTIM'){if(meta||n>128000)return null;meta=JSON.parse(new TextDecoder().decode(bytes.subarray(p,p+n)));}
 i=p+n+(n%2);}
 if(!pcm||!rate||!meta||meta.version!==1||meta.rate!==rate||!['provider-words','phrase-cues'].includes(meta.kind)||meta.fingerprint!==pcmFingerprint(pcm))return null;
 const cues=validateCues(meta.cues,pcm.length/(2*rate),meta.cues?.map(c=>c.text).join(' '),meta.kind==='provider-words');return cues?{kind:meta.kind,cues,seconds:pcm.length/(2*rate)}:null;
 }catch{return null;}
}
export function tests(){
 let n=0;const ok=(x,l)=>{if(!x)throw Error(l);n++;};
 const rate=24000,pcm=new Int16Array(rate*6);pcm[500]=2000;
 const cues=[{text:'Он',start:.2,end:.4},{text:'идёт',start:.6,end:1.1}];
 const frame='Path:audio.metadata\r\n\r\n'+JSON.stringify({Metadata:[{Type:'WordBoundary',Data:{Offset:2000000,Duration:2000000,text:{Text:'Он'}}},{Type:'SentenceBoundary',Data:{Offset:0,Duration:5000000,text:{Text:'Он идёт'}}}]});
 ok(JSON.stringify(parseEdgeMetadata(frame))===JSON.stringify([cues[0]]),'edge ticks');ok(!parseEdgeMetadata('bad').length,'bad frame');
 rememberWords(pcm,cues,'Он идёт',rate);
 const part={text:'Он идёт.',samples:pcm,rate,cues:[{text:'Он идёт.',start:0,end:6}]},take={script:'Он идёт. Он идёт.',parts:[part,part]};
 const t=collectTrackTiming(take,rate,()=>100);ok(t.kind==='provider-words'&&Math.abs(t.cues[2].start-6.3)<1e-9,'gap');
 pcm[500]=2001;ok(collectTrackTiming(take,rate,()=>100).kind==='phrase-cues','changed pcm fallback');pcm[500]=2000;
 ok(!collectTrackTiming({...take,script:'чужой текст'},rate,()=>100),'text mismatch');
 const timing={kind:'provider-words',seconds:6,cues},chunk=timingChunk(pcm,rate,timing),wav=new Uint8Array(44+pcm.byteLength+chunk.length),v=new DataView(wav.buffer);
 wav.set([82,73,70,70],0);v.setUint32(4,wav.length-8,true);wav.set([87,65,86,69,102,109,116,32],8);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint16(34,16,true);wav.set([100,97,116,97],36);v.setUint32(40,pcm.byteLength,true);wav.set(new Uint8Array(pcm.buffer),44);wav.set(chunk,44+pcm.byteLength);
 ok(readTimingWav(wav.buffer)?.kind==='provider-words','wav roundtrip');wav[46]^=1;ok(readTimingWav(wav.buffer)===null,'modified audio rejected');wav[46]^=1;
 ok(readTimingWav(wav.buffer.slice(0,-1))===null,'truncated wav rejected');ok(timingChunk(pcm,rate,{...timing,seconds:5})===null,'duration mismatch');return n;
}
