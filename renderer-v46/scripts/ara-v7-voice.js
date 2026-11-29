// Opus TOC determines actual packet duration, independent of Android encoder timestamps.
function opusSamples(data){
 if(!data?.length)throw Error('Empty Opus packet');
 const config=data[0]>>3,code=data[0]&3;
 const per=config<12?[480,960,1920,2880][config&3]:config<16?[480,960][config&1]:[120,240,480,960][config&3];
 const count=code===0?1:code===1||code===2?2:(data[1]&63);
 if(!count||per*count>5760)throw Error('Invalid Opus duration');
 return per*count;
}
function normalizeAraPackets(packets,head,targetSamples){
 if(head?.length<19||String.fromCharCode(...head.subarray(0,8))!=='OpusHead'||head[9]!==1)throw Error('Ara: invalid mono Opus header');
 const skip=new DataView(head.buffer,head.byteOffset,head.byteLength).getUint16(10,true);
 let total=0;const out=[];
 // Encoder output is in decoding order. Rebuild presentation clock from actual packet lengths.
 for(const p of packets){const n=opusSamples(p.data);out.push({data:p.data,timestamp:Math.round(total*1e6/48000),samples:n});total+=n;}
 const missing=targetSamples+skip-total;
 if(missing>0||total-targetSamples-skip>5760)throw Error('Ara: неполная звуковая дорожка ('+total+' PCM samples, ожидалось '+(targetSamples+skip)+')');
 const padding=total-targetSamples-skip;
 return {head,packets:out,discardPadding:Math.round(padding*1e9/48000)};
}
async function encodeAraSpeech(check,voice,seconds){
 if(!voice||typeof voice.arrayBuffer!=='function')throw Error('Ara: сначала добавь озвучку из Голосовой или WAV/MP3');
 if(!globalThis.AudioEncoder||!globalThis.AudioData)throw Error('Ara: этот браузер не поддерживает AudioEncoder');
 const cfg={codec:'opus',sampleRate:48000,numberOfChannels:1,bitrate:96000};
 const support=await AudioEncoder.isConfigSupported(cfg);if(!support.supported)throw Error('Ara: Opus encoder unavailable');
 const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(!C)throw Error('Ara: AudioContext unavailable');
 const ctx=new C();let decoded;
 try{decoded=await ctx.decodeAudioData(await voice.arrayBuffer());}finally{await ctx.close().catch(()=>{});}
 const targetSamples=Math.round(seconds*48000);
 if(!Number.isFinite(seconds)||seconds<6||seconds>60||decoded.duration>seconds+.035||decoded.duration<seconds-.2)throw Error('Ara: длительность озвучки не совпадает с видео');
 const samples=new Float32Array(targetSamples);const channels=Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i));
 for(let i=0;i<samples.length;i++){const x=i*decoded.sampleRate/48000,k=Math.floor(x);if(k>=decoded.length)break;let v=0;for(const c of channels)v+=(c[k]+((c[Math.min(k+1,c.length-1)]-c[k])*(x-k)))/channels.length;samples[i]=v;}
 if(!samples.some(x=>Math.abs(x)>.0001))throw Error('Ara: пустая озвучка');
 const packets=[];let failure=null,head=null;
 const enc=new AudioEncoder({output(chunk,metadata){const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);packets.push({timestamp:chunk.timestamp,data});const d=metadata?.decoderConfig?.description;if(d&&!head)head=ArrayBuffer.isView(d)?new Uint8Array(d.buffer,d.byteOffset,d.byteLength).slice():new Uint8Array(d).slice();},error(e){failure=e;}});
 const guard=()=>{check();if(failure)throw failure;};
 try{
  enc.configure(cfg);
  // Avoid intermediate flush/reset: Android can repeat/shift timestamps at flush boundaries.
  // Include enough trailing PCM zeros to cover encoder pre-skip, then trim in WebM.
  const padded=Math.ceil((samples.length+960)/960)*960;
  for(let i=0;i<padded;i+=960){guard();const data=new Float32Array(960);if(i<samples.length)data.set(samples.subarray(i,i+960));const frame=new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:960,numberOfChannels:1,timestamp:Math.round(i/48000*1e6),data});try{enc.encode(frame);}finally{frame.close();}let waits=0;while(enc.encodeQueueSize>24){guard();if(++waits>3000)throw Error('Ara audio encoder stalled');await new Promise(r=>setTimeout(r,10));}}
  await boundedFlush(enc,guard,45000);guard();
 }finally{if(enc.state!=='closed')enc.close();}
 // Keep only packets that cover the desired decoded audio timeline.
 if(!head||head.length<19)throw Error('Ara: Opus header unavailable');
 const skip=new DataView(head.buffer,head.byteOffset,head.byteLength).getUint16(10,true);
 let total=0;const used=[];for(const p of packets){if(total>=targetSamples+skip)break;used.push(p);total+=opusSamples(p.data);}
 return normalizeAraPackets(used,head,targetSamples);
}
