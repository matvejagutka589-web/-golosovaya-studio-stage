// Inserted inside MotionOfflineExport's existing closure; uses its EBML helpers.
function readAraWav(buffer){
 const v=new DataView(buffer),a=new Uint8Array(buffer),tag=i=>String.fromCharCode(...a.subarray(i,i+4));
 if(a.length<44||tag(0)!=='RIFF'||tag(8)!=='WAVE'||v.getUint32(4,true)+8!==a.length)throw Error('Ara: invalid WAV');
 let format=null,pcm=null;
 for(let i=12;i+8<=a.length;){const n=v.getUint32(i+4,true),p=i+8;if(p+n>a.length)throw Error('Ara: truncated WAV');if(tag(i)==='fmt '&&n>=16)format={type:v.getUint16(p,true),channels:v.getUint16(p+2,true),rate:v.getUint32(p+4,true),bits:v.getUint16(p+14,true)};if(tag(i)==='data')pcm={p,n};i=p+n+(n%2);}
 if(!format||!pcm||format.type!==1||format.channels!==1||format.rate!==22050||format.bits!==16||pcm.n!==22050*6*2)throw Error('Ara: expected original mono 6s PCM');
 const out=new Float32Array(48000*6),n=pcm.n/2,at=i=>v.getInt16(pcm.p+2*Math.min(n-1,i),true)/32768;
 for(let i=0;i<out.length;i++){const x=i*22050/48000,k=Math.floor(x);out[i]=at(k)+(at(k+1)-at(k))*(x-k);}
 return out;
}
async function encodeAraSpeech(check){
 if(!globalThis.AudioEncoder||!globalThis.AudioData)throw Error('Ara: Chrome AudioEncoder unavailable; use ?araPilot=1&silent=1 for a silent test');
 const cfg={codec:'opus',sampleRate:48000,numberOfChannels:1,bitrate:64000};
 const support=await AudioEncoder.isConfigSupported(cfg);if(!support.supported)throw Error('Ara: Opus encoder unavailable; use silent=1');
 const response=await fetch('/integrated-pilot/demo-russian-voice-6s.wav');if(!response.ok)throw Error('Ara WAV HTTP '+response.status);
 const samples=readAraWav(await response.arrayBuffer());check();
 const packets=[];let failure=null,head=null;
 const enc=new AudioEncoder({output(chunk,metadata){const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);packets.push({timestamp:chunk.timestamp,data});const d=metadata?.decoderConfig?.description;if(d&&!head)head=ArrayBuffer.isView(d)?new Uint8Array(d.buffer,d.byteOffset,d.byteLength).slice():new Uint8Array(d).slice();},error(e){failure=e;}});
 const guard=()=>{check();if(failure)throw failure;};
 try{
  enc.configure(cfg);
  for(let i=0;i<samples.length;i+=960){guard();const frame=new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:960,numberOfChannels:1,timestamp:i/48000*1e6,data:samples.subarray(i,i+960)});try{enc.encode(frame);}finally{frame.close();}if(enc.encodeQueueSize>24)await boundedFlush(enc,guard,15000);}
  await boundedFlush(enc,guard,15000);guard();
 }finally{if(enc.state!=='closed')enc.close();}
 if(!head||head.length<19||String.fromCharCode(...head.subarray(0,8))!=='OpusHead'||head[9]!==1)throw Error('Ara: encoder did not provide a valid mono OpusHead; use silent=1');
 packets.sort((a,b)=>a.timestamp-b.timestamp);const base=packets[0]?.timestamp;
 if(!Number.isFinite(base)||packets.length<250||packets.length>330)throw Error('Ara: unexpected Opus packet count');
 for(const p of packets)p.timestamp-=base;
 if(packets.some((p,i)=>!p.data.length||!Number.isFinite(p.timestamp)||(i&&p.timestamp<=packets[i-1].timestamp))||packets.at(-1).timestamp<5.9e6||packets.at(-1).timestamp>6.04e6)throw Error('Ara: incomplete audio timeline');
 return {head,packets};
}
function muxAraSpeech(video,{width,height,fps=30,codec='vp8'},audio){
 if(!video.length||!video[0].key||!audio?.packets?.length||audio.head.length<19)throw Error('Ara mux missing track');
 const header=el(0x1a45dfa3,num(0x4286,1),num(0x42f7,1),num(0x42f2,4),num(0x42f3,8),str(0x4282,'webm'),num(0x4287,4),num(0x4285,2));
 const info=el(0x1549a966,num(0x2ad7b1,1000000),str(0x4d80,'Golosovaya'),str(0x5741,'Golosovaya Ara'),float(0x4489,video.length*1000/fps));
 const skip=new DataView(audio.head.buffer,audio.head.byteOffset,audio.head.byteLength).getUint16(10,true),delay=Math.round(skip*1e9/48000);
 const tracks=el(0x1654ae6b,
  el(0xae,num(0xd7,1),num(0x73c5,1),num(0x83,1),str(0x86,codec==='vp9'?'V_VP9':'V_VP8'),num(0x23e383,Math.round(1e9/fps)),el(0xe0,num(0xb0,width),num(0xba,height))),
  el(0xae,num(0xd7,2),num(0x73c5,2),num(0x83,2),str(0x86,'A_OPUS'),el(0x63a2,audio.head),num(0x56aa,delay),num(0x56bb,80000000),el(0xe1,float(0xb5,48000),num(0x9f,1))));
 const packets=[...video.map(c=>({...c,track:1})),...audio.packets.map(c=>({...c,key:true,track:2}))].sort((a,b)=>a.timestamp-b.timestamp||a.track-b.track);
 const clusters=[];let base=0,parts=[],length=0;
 const flush=()=>{if(!parts.length)return;const time=num(0xe7,base);clusters.push(uint(0x1f43b675),size(time.length+length),time,...parts);parts=[];length=0;};
 for(const c of packets){const ms=Math.round(c.timestamp/1000);if(!parts.length||ms-base>=1000){flush();base=ms;}const delta=ms-base;if(delta<0||delta>32767)throw Error('Ara mux timestamp');const prefix=join([uint(0xa3),size(4+c.data.length),bytes(0x80|c.track,delta>>8,delta&255,c.key?0x80:0)]);parts.push(prefix,c.data);length+=prefix.length+c.data.length;}
 flush();
 return new Blob([header,uint(0x18538067),bytes(1,255,255,255,255,255,255,255),info,tracks,...clusters],{type:'video/webm'});
}
