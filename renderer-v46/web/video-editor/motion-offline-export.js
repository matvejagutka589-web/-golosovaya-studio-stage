/* V25: deterministic silent WebM export with native WebCodecs, no external services. */
(()=>{'use strict';
const bytes=(...a)=>Uint8Array.from(a);
function uint(value){if(!Number.isSafeInteger(value)||value<0)throw Error('Invalid EBML integer');const a=[];do{a.unshift(value%256);value=Math.floor(value/256)}while(value);return bytes(...a)}
function size(value){for(let n=1;n<=6;n++){if(value<2**(7*n)-1){const a=new Uint8Array(n);let v=value;for(let i=n-1;i>=0;i--){a[i]=v%256;v=Math.floor(v/256)}a[0]|=1<<(8-n);return a}}throw Error('EBML element too large')}
function join(parts){const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let offset=0;for(const p of parts){out.set(p,offset);offset+=p.length}return out}
const el=(id,...parts)=>{const data=join(parts);return join([uint(id),size(data.length),data])};
const num=(id,v)=>el(id,uint(v)),str=(id,v)=>el(id,new TextEncoder().encode(v));
function float(id,v){const a=new Uint8Array(8);new DataView(a.buffer).setFloat64(0,v);return el(id,a)}
function mux(chunks,{width,height,fps=30,codec='vp8'}){
 if(!chunks.length||!chunks[0].key)throw Error('Missing initial keyframe');
 const header=el(0x1a45dfa3,num(0x4286,1),num(0x42f7,1),num(0x42f2,4),num(0x42f3,8),str(0x4282,'webm'),num(0x4287,4),num(0x4285,2));
 const info=el(0x1549a966,num(0x2ad7b1,1000000),str(0x4d80,'Golosovaya'),str(0x5741,'Golosovaya'),float(0x4489,chunks.length*1000/fps));
 const tracks=el(0x1654ae6b,el(0xae,num(0xd7,1),num(0x73c5,1),num(0x83,1),str(0x86,codec==='vp9'?'V_VP9':'V_VP8'),num(0x23e383,Math.round(1e9/fps)),el(0xe0,num(0xb0,width),num(0xba,height))));
 // Keep compressed payloads as separate Blob parts; never copy a whole
 // cluster or the entire encoded stream into intermediate typed arrays.
 const clusters=[];let base=0,blocks=[],blockBytes=0;
 const flushCluster=()=>{if(!blocks.length)return;const time=num(0xe7,base);clusters.push(uint(0x1f43b675),size(time.length+blockBytes),time,...blocks);blocks=[];blockBytes=0;};
 for(let i=0;i<chunks.length;i++){
  const ch=chunks[i],ms=Math.round(ch.timestamp/1000);
  if(i===0||(ch.key&&ms-base>=900)||ms-base>30000){
   flushCluster();base=ms;
  }
  const delta=ms-base;
  if(delta<0||delta>32767)throw Error('Non-monotonic frame timestamp');
  const prefix=join([uint(0xa3),size(4+ch.data.length),bytes(0x81,delta>>8,delta&255,ch.key?0x80:0)]);blocks.push(prefix,ch.data);blockBytes+=prefix.length+ch.data.length;
 }
 flushCluster();
 // Unknown-size Segment is valid WebM. Blob avoids copying the entire movie again.
 return new Blob([header,uint(0x18538067),bytes(0x01,255,255,255,255,255,255,255),info,tracks,...clusters],{type:'video/webm'});
}
function exportWorld(options){
 if(options?.characterStyle!=='asset3d')return null;
 const api=window.StudioAsset3D;
 if(options.humanV2===true&&options.plan?.geminiHumanV2Pilot===true){
  if(typeof api?.humanV2PilotWorld!=='function'||typeof window.GeminiHumanV2?.sixSecondPilotAt!=='function')throw Error('Gemini pilot world unavailable');
  return api.humanV2PilotWorld();
 }
 return api?.world();
}
function assertRenderer(engine){
 const style=engine.options?.characterStyle,expected=style==='asset3d'?'three-asset-v1':style==='3d'?'webgl-3d-v1':null;
 if(expected&&engine._rendererUsed!==expected)throw Error('3D-рендерер переключился или недоступен: '+String(engine._rendererUsed||'unknown'));
 if(style==='asset3d'&&engine.options.realisticPilot){const world=exportWorld(engine.options);if(engine.options.humanV2===true&&engine.options.plan?.geminiHumanV2Pilot===true&&(!world?.lens?.humanV2||engine._geminiPilotProof?.renderer!=='three-human-v2'||engine._geminiPilotProof?.identity!=='anton'))throw Error('Human V2 pilot frame identity not verified');if(!world||!world.lens?.realisticPilot||![...world.characters.values()].some(c=>c.used&&c.realistic))throw Error('Реалистичный рендерер не отрисовал персонажа');}
 return expected;
}
// Backpressure instead of forcing encoder synchronization every six frames.
function queueLimit(width,deviceMemory){const n=Number(deviceMemory);return width>=1080&&Number.isFinite(n)&&n>0&&n<=4?2:width>=720&&Number.isFinite(n)&&n>0&&n<=2?2:6;}
async function drainQueue(encoder,check,clock=()=>Date.now(),pause=()=>new Promise(r=>setTimeout(r,8)),limit=6){
 const began=clock();let waits=0;
 while(encoder.encodeQueueSize>=limit){check();if(clock()-began>30000)throw Error('Видеокодек не освобождает очередь');await pause();waits++;}
 check();return waits;
}
function exportSpec(duration,width,fps,diagnostic=false){
 if(!(diagnostic?width===432&&fps===6:[720,1080].includes(width)&&[24,30].includes(fps))||!Number.isFinite(duration)||duration<6||duration>60)throw Error('Недопустимые параметры экспорта');
 const count=Math.round(duration*fps),seconds=count/fps,bitrate=Math.min(diagnostic?900000:width===1080?6000000:4000000,Math.floor(24*1024*1024*8/seconds));
 return {width,height:width*16/9,count,seconds,bitrate};
}
// Guard encoder flush independently of queue backpressure, including cancellation.
async function boundedFlush(encoder,check,timeout=45000,clock=()=>Date.now(),pause=()=>new Promise(r=>setTimeout(r,100))){
 let done=false,error;const start=clock();
 Promise.resolve().then(()=>encoder.flush()).then(()=>{done=true;},e=>{error=e;done=true;});
 while(!done){check();if(clock()-start>=timeout)throw Error('Видеокодек не завершил запись за отведённое время');await pause();}
 check();if(error)throw error;
}
function codecCandidates(spec,diagnostic=false){
 // Offline rendering already supplies deterministic frames. Realtime mode
 // prevents a software VP8 encoder from monopolising the same CPU used by
 // SwiftShader while preserving the requested dimensions, FPS and bitrate.
 const base={width:spec.width,height:spec.height,bitrate:spec.bitrate,framerate:spec.fps,latencyMode:'realtime'};
 const preferences=diagnostic?['no-preference','prefer-software']:['prefer-hardware','no-preference','prefer-software'];
 return preferences.flatMap(hardwareAcceleration=>['vp8','vp09.00.40.08'].map(codec=>({...base,codec,hardwareAcceleration})));
}
// An advertised supported configuration is not sufficient on mobile:
 // exercise the encoder with actual frames before spending minutes rendering.
async function selectEncoder(spec,{diagnostic=false,support,probe,check=()=>{}}){
 const attempts=[];
 for(const config of codecCandidates(spec,diagnostic)){
  check();let stage='support';
  try{
   if(!(await support(config))?.supported){attempts.push({codec:config.codec,preference:config.hardwareAcceleration,result:'unsupported'});continue;}
   check();stage='probe';await probe(config);check();
   attempts.push({codec:config.codec,preference:config.hardwareAcceleration,result:'passed'});
   return {config,codec:config.codec==='vp8'?'vp8':'vp9',attempts};
  }catch(error){check();attempts.push({codec:config.codec,preference:config.hardwareAcceleration,result:stage+'-failed'});}
 }
 throw Error('На устройстве нет видеокодека, прошедшего пробное кодирование');
}
async function probeEncoder(config,check){
 const canvas=document.createElement('canvas');canvas.width=config.width;canvas.height=config.height;
 const c=canvas.getContext('2d',{alpha:false});if(!c)throw Error('Пробный кадр недоступен');
 const output=[];let failure=null;
 const encoder=new VideoEncoder({output(chunk){output.push({timestamp:chunk.timestamp,key:chunk.type==='key',bytes:chunk.byteLength});},error(e){failure=e;}});
 const guard=()=>{check();if(failure)throw failure;};
 try{
  encoder.configure(config);
  for(let i=0;i<3;i++){
   guard();c.fillStyle=i===1?'#67899e':'#35475b';c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#e1b889';c.fillRect(30+i*35,30,150,150);
   const timestamp=Math.round(i*1e6/config.framerate),end=Math.round((i+1)*1e6/config.framerate),frame=new VideoFrame(canvas,{timestamp,duration:end-timestamp});
   try{encoder.encode(frame,{keyFrame:i===0});}finally{frame.close();}
  }
  await boundedFlush(encoder,guard,8000);
  output.sort((a,b)=>a.timestamp-b.timestamp);
  if(output.length!==3||!output[0].key||output.some((x,i)=>x.timestamp!==Math.round(i*1e6/config.framerate)||x.bytes<=0))throw Error('Пробное кодирование потеряло кадры');
 }finally{if(encoder.state!=='closed')encoder.close();canvas.width=canvas.height=1;}
}
const checkpointVersion=1;
function validateResume(state,spec){
 if(!state||state.version!==checkpointVersion||!['vp8','vp9'].includes(state.codec)||state.width!==spec.width||state.height!==spec.height||state.fps!==spec.fps||state.count!==spec.count||!Array.isArray(state.chunks)||!state.quality)throw Error('Несовместимая контрольная точка');
 const n=state.chunks.length;if(!n||n>spec.count||n!==spec.count&&n%(spec.fps*5)!==0||state.quality.checkedFrames!==n||!Number.isFinite(state.quality.minMean)||!Number.isFinite(state.quality.maxMean)||!Array.isArray(state.quality.warnings))throw Error('Неполная контрольная точка');
 let size=0;for(let i=0;i<n;i++){const c=state.chunks[i];if(!(c.data instanceof Uint8Array)||!c.data.length||c.timestamp!==Math.round(i*1e6/spec.fps)||i%(spec.fps*5)===0&&!c.key)throw Error('Повреждённые кадры контрольной точки');size+=c.data.length;if(size>29*1024*1024)throw Error('Контрольная точка слишком большая');}
 return n;
}
function mergeQuality(a,b){
 if(!a)return b;if(!b||!b.checkedFrames)return a;
 return {...b,checkedFrames:a.checkedFrames+b.checkedFrames,submittedFrames:(a.submittedFrames??a.checkedFrames)+(b.submittedFrames??b.checkedFrames),pixelFrames:(a.pixelFrames??a.checkedFrames)+(b.pixelFrames??b.checkedFrames),warningFrames:a.warningFrames+b.warningFrames,minMean:Math.min(a.minMean,b.minMean),maxMean:Math.max(a.maxMean,b.maxMean),warnings:[...new Set([...a.warnings,...b.warnings])],readbacks:(a.readbacks||0)+(b.readbacks||0)};
}
// A complete checkpoint already contains verified encoded frames. It
// must remain recoverable even when WebGL or WebCodecs is unavailable.
function recoverComplete(state,spec){
 const n=validateResume(state,spec);
 if(n!==spec.count)throw Error('Контрольная точка ещё не завершена');
 const blob=mux(state.chunks,{width:spec.width,height:spec.height,fps:spec.fps,codec:state.codec});
 if(blob.size>32*1024*1024)throw Error('Видео превышает лимит конвертации');
 return {blob,count:n,width:spec.width,height:spec.height,fps:spec.fps,codec:state.codec,quality:state.quality,metrics:{resumedFrames:n,checkpoints:0,probeMs:0,remuxOnly:true,bytes:blob.size}};
}
async function render(engine,{duration,width=720,fps=30,diagnostic=false,onProgress=()=>{},cancelled=()=>false,beforeFrame=null,resume=null,onCheckpoint=null}={}){
 const spec={...exportSpec(duration,width,fps,diagnostic),fps}, {height,count,bitrate}=spec,startFrame=resume?validateResume(resume,spec):0;
 if(cancelled())throw Error('Экспорт отменён');
 if(startFrame===count){const result=recoverComplete(resume,spec);onProgress(count,count);return result;}
 if(!window.VideoEncoder||!window.VideoFrame)throw Error('Покадровый экспорт требует Chrome с WebCodecs');
 const checkCancelled=()=>{if(cancelled())throw Error('Экспорт отменён');};
 const probeStarted=performance.now(),selection=await selectEncoder({width,height,bitrate,fps},{diagnostic,support:c=>resume&&((c.codec==='vp8'?'vp8':'vp9')!==resume.codec)?Promise.resolve({supported:false}):VideoEncoder.isConfigSupported(c),probe:c=>probeEncoder(c,checkCancelled),check:checkCancelled}),{config,codec}=selection,probeMs=performance.now()-probeStarted;
 const chunks=resume?[...resume.chunks]:[],limit=queueLimit(width,window.navigator?.deviceMemory);let failure,totalBytes=chunks.reduce((n,c)=>n+c.data.length,0);
 const encoder=new VideoEncoder({output(chunk){
  const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);totalBytes+=data.length;
  if(totalBytes>29*1024*1024){failure=Error('Видео превышает лимит 29 МБ');return}
  chunks.push({timestamp:chunk.timestamp,key:chunk.type==='key',data});
 },error(e){failure=e}});
 const original={width:engine.canvas.width,height:engine.canvas.height,offlineExport:engine.options?.offlineExport},started=performance.now(),memoryStart=performance.memory?.usedJSHeapSize||null,metrics={resumedFrames:startFrame,checkpoints:0,probeMs,encoderPreference:config.hardwareAcceleration,codecAttempts:selection.attempts,drawMs:0,qualityMs:0,encodeMs:0,backpressureMs:0,flushMs:0,waits:0,peakQueue:0,queueLimit:limit};
 let monitor;
 const check=()=>{if(cancelled())throw Error('Экспорт отменён');if(failure)throw failure;};
 try{
  if(engine.options)engine.options.offlineExport=true;const world=exportWorld(engine.options),software3D=/swiftshader|llvmpipe|software|lavapipe/i.test(String(world?.rendererName||''));monitor=window.MotionQuality?.frameMonitor?.({batchSize:8,sampleEvery:software3D?30:1,totalFrames:count});encoder.configure(config);engine.setResolution(width,height);
  const qualityReport=()=>mergeQuality(resume?.quality,monitor?.report()||null);
  if((resume||onCheckpoint)&&!monitor)throw Error('Для восстановления необходим контроль кадров');
  for(let i=startFrame;i<count;i++){
   if(beforeFrame)await beforeFrame();
   if(cancelled())throw Error('Экспорт отменён');
   if(failure)throw failure;
   const drawStart=performance.now();engine.draw(i/fps);assertRenderer(engine);metrics.drawMs+=performance.now()-drawStart;const qaStart=performance.now();if(monitor)monitor.check(engine,i);metrics.qualityMs+=performance.now()-qaStart;
   const timestamp=Math.round(i*1e6/fps),end=Math.round((i+1)*1e6/fps),source=engine._directFrameSource||engine.canvas;
   const frameOptions={timestamp,duration:end-timestamp};if(source.width!==width||source.height!==height){frameOptions.displayWidth=width;frameOptions.displayHeight=height;}
   const encodeStart=performance.now(),frame=new VideoFrame(source,frameOptions);
   try{encoder.encode(frame,{keyFrame:i===startFrame||i%fps===0})}finally{frame.close()}
   metrics.encodeMs+=performance.now()-encodeStart;metrics.peakQueue=Math.max(metrics.peakQueue,encoder.encodeQueueSize);
   if(encoder.encodeQueueSize>=limit){const waitStart=performance.now();metrics.waits+=await drainQueue(encoder,check,undefined,undefined,limit);metrics.backpressureMs+=performance.now()-waitStart;}
   if(onCheckpoint&&((i+1)%(5*fps)===0||i===count-1)){
    monitor.flush();await boundedFlush(encoder,check);check();chunks.sort((a,b)=>a.timestamp-b.timestamp);
    const state={version:checkpointVersion,codec,width,height,fps,count,chunks,quality:qualityReport()};validateResume(state,spec);if(chunks.length!==i+1)throw Error('Неполный блок кадров');
    await onCheckpoint(state);metrics.checkpoints++;
   }
   if(i%4===0||i===count-1){onProgress(i+1,count);await new Promise(r=>setTimeout(r,0))}
  }
  const qaTail=performance.now();monitor?.flush();metrics.qualityMs+=performance.now()-qaTail;check();
  const flushStart=performance.now();await boundedFlush(encoder,check);metrics.flushMs=performance.now()-flushStart;check();
  chunks.sort((a,b)=>a.timestamp-b.timestamp);
  if(chunks.length!==count||chunks.some((c,i)=>c.timestamp!==Math.round(i*1e6/fps)))throw Error('Кодек пропустил кадры');
  if(monitor&&qualityReport().checkedFrames!==count)throw Error('Не все кадры прошли проверку');
  const blob=mux(chunks,{width,height,fps,codec});
  if(blob.size>32*1024*1024)throw Error('Видео превышает лимит конвертации');
  const rendererProfile=world?.profileSnapshot?.()||null,memoryEnd=performance.memory?.usedJSHeapSize||null;
  chunks.length=0;return {blob,count,width,height,fps,codec,quality:qualityReport(),metrics:{...metrics,wallMs:performance.now()-started,bytes:blob.size,rendererProfile,memoryStart,memoryEnd,memoryDelta:memoryStart!==null&&memoryEnd!==null?memoryEnd-memoryStart:null}};
 }finally{chunks.length=0;if(encoder.state!=='closed')encoder.close();if(engine.options)engine.options.offlineExport=original.offlineExport;engine.setResolution(original.width,original.height);if(engine.options?.characterStyle==='asset3d'){try{exportWorld(engine.options)?.releaseExportBuffers?.(original.width,original.height);}catch(cleanupError){console.warn('3D buffer cleanup:',cleanupError.message);}}}
}
window.MotionOfflineExport={version:33,checkpointVersion,validateResume,mergeQuality,recoverComplete,render,mux,assertRenderer,drainQueue,queueLimit,exportSpec,boundedFlush,codecCandidates,selectEncoder};
})();
