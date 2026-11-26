/* Motion V23 Quality Gate. Browser-local structural checks and tiny-frame sampling.
   This detects technical faults, NOT whether the story or visuals are artistically good. */
(()=>{'use strict';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,Number(n)||0));
function audit(plan, captions=[],voiceDuration=null){
 const errors=[],warnings=[],scenes=[];
 const duration=Number(plan?.duration);
 if(!plan||!Array.isArray(plan.scenes)||plan.scenes.length<2){
  return {version:10,ok:false,score:0,errors:['Отсутствует корректный режиссёрский план'],warnings,scenes,checkedFrames:0};
 }
 if(!Number.isFinite(duration)||duration<6||duration>60)errors.push('Недопустимая длительность видео');
 let last=0;const all=plan.scenes;
 for(let i=0;i<all.length;i++){
  const s=all[i],start=Number(s.start),end=Number(s.end);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||start<last-.008){
   errors.push('Ошибка таймингов сцены '+(i+1));continue;
  }
  if(end-start<.90)warnings.push('Сцена '+(i+1)+' слишком короткая для комфортного просмотра');
  if(start-last>.055)errors.push('Пустой промежуток перед сценой '+(i+1));
  if(!String(s.mode||''))errors.push('У сцены '+(i+1)+' отсутствует тип');
  scenes.push({number:i+1,mode:s.mode,start,end,length:Number((end-start).toFixed(2))});
  last=end;
 }
 if(Math.abs(last-duration)>.08)errors.push('Последняя сцена заканчивается не в конце видео');
 if(Number.isFinite(Number(voiceDuration))&&Number(voiceDuration)>0&&Math.abs(Number(voiceDuration)-duration)>.8)
  warnings.push('Длительность озвучки и ролика отличается больше чем на 0,8 секунды');
 if(Array.isArray(captions)&&captions.length){
  const textCaps=captions.filter(c=>String(c?.text||'').trim());
  if(!textCaps.length)warnings.push('В титрах нет содержательного текста');
  let lastCap=0;
  for(const c of textCaps){
   if(!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.end<=c.start)
    errors.push('Субтитры содержат неверный таймкод');
   if(c.start<lastCap-.04)warnings.push('Субтитры перекрываются по времени');
   if(String(c.text).length>150)warnings.push('Некоторые субтитры могут быть обрезаны');
   lastCap=Math.max(lastCap,Number(c.end)||0);
  }
  if(textCaps.at(-1)?.end>duration+.16)warnings.push('Последние субтитры выходят за длительность ролика');
 }else warnings.push('Субтитры отсутствуют');
 if(all.length>1&&new Set(all.map(s=>s.mode)).size<2)warnings.push('Все сцены используют один тип постановки');
 // These are stylistic hints, not conclusive image quality judgments.
 // Flag three consecutive scenes with an identical setup as potential monotony.
 for(let i=2;i<all.length;i++){
  const triple=all.slice(i-2,i+1);
  if(triple.every(s=>s.mode===triple[0].mode&&s.location===triple[0].location&&
    s.shot===triple[0].shot&&s.camera===triple[0].camera)){
   warnings.push('Кадры '+(i-1)+'–'+(i+1)+' повторяют одну композицию');break;
  }
 }
 if(all.length&&all[0].end-all[0].start>4.5)
  warnings.push('Первый кадр длится более 4,5 секунды: проверь удержание внимания');
 return {version:10,ok:errors.length===0,score:clamp(100-errors.length*35-warnings.length*5,0,100),
  errors:[...new Set(errors)],warnings:[...new Set(warnings)],scenes,checkedFrames:0};
}
// V22: deterministic spatial sampling, including local contrast and clipping.
function sampleFrame(data,width,height){
 if(!data||data.length<width*height*4||width<16||height<16)throw Error('Invalid frame buffer');
 let sum=0,squares=0,n=0,dark=0,bright=0,signature=2166136261;
 const pixels=[];
 for(let y=Math.floor(height*.08);y<height*.91;y+=Math.max(1,Math.floor(height/32))){
  for(let x=Math.floor(width*.05);x<width*.95;x+=Math.max(1,Math.floor(width/24))){
   const i=(y*width+x)*4,r=data[i],g=data[i+1],b=data[i+2],v=.2126*r+.7152*g+.0722*b;
   sum+=v;squares+=v*v;n++;if(v<6)dark++;if(v>249)bright++;
   const q=((r>>3)<<10)|((g>>3)<<5)|(b>>3);
   signature=Math.imul(signature^q,16777619)>>>0;
   pixels.push(r,g,b);
  }
 }
 const mean=sum/n,variance=Math.max(0,squares/n-mean*mean);
 return {mean,variance,dark:dark/n,bright:bright/n,signature:signature.toString(16),pixels,
  blank:variance<1.2&&(mean<8||mean>247),flat:variance<12};
}
// Technical pixel gate. Dark scenes are allowed; opaque, almost uniform
// black/white or fully transparent output is an actual rendering failure.
function pixelGate(data,width,height){
 const a=sampleFrame(data,width,height);let alpha=0,n=0,edge=0;
 for(let y=0;y<height;y+=4)for(let x=0;x<width;x+=4){const i=(y*width+x)*4;alpha+=data[i+3];n++;if(x+4<width)edge+=Math.abs(data[i]-data[i+16])+Math.abs(data[i+1]-data[i+17])+Math.abs(data[i+2]-data[i+18]);}
 const opacity=alpha/(255*n),errors=[],warnings=[];
 if(opacity<.05)errors.push('Прозрачный кадр');
 if(a.blank)errors.push('Пустой или пересвеченный кадр');
 if(a.dark>.97||a.bright>.97)warnings.push('Экстремальная экспозиция');
 if(a.flat&&!a.blank)warnings.push('Низкий локальный контраст');
 return {ok:!errors.length,errors,warnings,opacity,edge:edge/(3*n),mean:a.mean,variance:a.variance,signature:a.signature};
}
// Each thumbnail is captured while its source frame is current. Read back
// one small atlas rather than synchronizing the graphics pipeline for each
// individual thumbnail. Every frame still runs the same pixel gate.
function frameMonitor({batchSize=1,fps=30}={}){
 const width=64,height=112,stride=width*height*4;
 if(!Number.isInteger(batchSize)||batchSize<1||batchSize>8)throw Error('Invalid QA batch');
 const c=document.createElement('canvas');c.width=width;c.height=height*batchSize;
 const ctx=c.getContext('2d',{willReadFrequently:batchSize===1});
 if(!ctx)throw Error('Контроль кадров недоступен');
 let checked=0,submitted=0,warningFrames=0,minMean=255,maxMean=0,readbacks=0;const warnings=new Set(),pending=[];
 const previousPixels=new Uint32Array(width*height);
 let stillFrames=0,previousIndex=null;
 function flush(){
  if(!pending.length)return [];
  const entries=pending.splice(0),data=ctx.getImageData(0,0,width,height*entries.length).data;readbacks++;
  const results=[];
  for(let slot=0;slot<entries.length;slot++){
   const {index,cameraWarning}=entries[slot],pixels=data.subarray(slot*stride,(slot+1)*stride);
   const packed=new Uint32Array(pixels.buffer,pixels.byteOffset,previousPixels.length);
   const identical=previousIndex===index-1&&packed.every((pixel,i)=>pixel===previousPixels[i]);
   stillFrames=identical?stillFrames+1:0;
   if(!identical)previousPixels.set(packed);
   previousIndex=index;
   if(stillFrames===fps)warnings.add('Неподвижное изображение дольше секунды · кадр '+(index-fps+1));
   const a=pixelGate(pixels,width,height);
   checked++;minMean=Math.min(minMean,a.mean);maxMean=Math.max(maxMean,a.mean);
   if(a.warnings.length){warningFrames++;for(const s of a.warnings)warnings.add(s);}
   if(cameraWarning)warnings.add('Выход расчётной рамки за безопасную область');
   if(!a.ok)throw Error('Кадр '+(index+1)+': '+a.errors.join('; '));
   results.push(a);
  }
  return results;
 }
 return {check(engine,index){
  const cam=engine._cameraProof;let cameraWarning=false;
  if(engine.options?.realisticPilot&&cam){
   if(![cam.maxX,cam.top,cam.bottom].every(Number.isFinite))throw Error('Кадр '+(index+1)+': неверные координаты камеры');
   cameraWarning=cam.maxX>.91||cam.top>.93||cam.bottom<-.84;
  }
  const y=pending.length*height;ctx.clearRect(0,y,width,height);
  ctx.drawImage(engine.canvas,0,y,width,height);pending.push({index,cameraWarning});submitted++;
  if(pending.length===batchSize){const results=flush();return results.at(-1);}
  return null;
 },flush,report(){if(pending.length)throw Error('Непроверенные кадры в очереди');return {checkedFrames:checked,submittedFrames:submitted,warningFrames,minMean,maxMean,warnings:[...warnings],readbacks,batchSize};}};
}
function frameDelta(a,b){
 if(!a?.pixels?.length||a.pixels.length!==b?.pixels?.length)return null;
 let sum=0;for(let i=0;i<a.pixels.length;i++)sum+=Math.abs(a.pixels[i]-b.pixels[i]);
 return sum/a.pixels.length;
}
function sampleTimes(start,end){
 return [.08,.27,.50,.73,.92].map(x=>start+(end-start)*x);
}
function frameCheck(plan,options={}){
 const report=audit(plan,options.captions||[],options.voiceDuration??null);
 if(!report.ok)return report;
 if(typeof document==='undefined'||!window.MotionEngine){
  report.warnings.push('Покадровая проверка в этом окружении недоступна');
  return report;
 }
 const canvas=document.createElement('canvas'),engine=new window.MotionEngine(canvas);
 engine.setResolution(144,256);
 const style=options.style||'amber';
 engine.setOptions({duration:plan.duration,style,plan,captions:[],voiceEnvelope:options.voiceEnvelope||null,
  transitionStyle:options.transitionStyle||'auto',showSceneLabels:false,depthMotion:options.depthMotion!==false,cinemaGrade:options.cinemaGrade||'cinema',characterStyle:options.characterStyle||'editorial',realisticPilot:options.realisticPilot===true,gaitExperiment:options.gaitExperiment===true});
 const signatures=new Set();
 for(const item of report.scenes){
  const times=sampleTimes(item.start,item.end);
  const captured=[];let previous=null;const deltas=[];
  for(const t of times){
   try{
    engine.draw(t);
    const {data,width,height}=engine.c.getImageData(0,0,144,256);
    const sample=sampleFrame(data,width,height),gate=pixelGate(data,width,height);
    if(gate.opacity<.05)report.errors.push('Прозрачный кадр в сцене '+item.number);
    if(window.MotionOfflineExport)window.MotionOfflineExport.assertRenderer(engine);
    const cam=engine._cameraProof;if(options.realisticPilot&&cam&&(![cam.maxX,cam.top,cam.bottom].every(Number.isFinite)||cam.maxX>.95||cam.top>.95||cam.bottom<-.89))report.errors.push('Неверное кадрирование в сцене '+item.number);
    if(sample.blank)report.errors.push('Пустой или пересвеченный кадр в сцене '+item.number);
    else if(sample.flat)report.warnings.push('Недостаточно деталей в сцене '+item.number);
    if(sample.dark>.97||sample.bright>.97)report.warnings.push('Почти весь кадр слишком тёмный или светлый в сцене '+item.number);
    const delta=previous?frameDelta(previous,sample):null;if(delta!==null)deltas.push(delta);
    captured.push({t:Number(t.toFixed(2)),brightness:Number(sample.mean.toFixed(2)),variance:Number(sample.variance.toFixed(1)),signature:sample.signature,delta:delta===null?null:Number(delta.toFixed(3))});
    signatures.add(sample.signature);previous=sample;
    report.checkedFrames++;
   }catch(e){
    report.errors.push('Ошибка отрисовки сцены '+item.number+': '+String(e.message||e).slice(0,90));
   }
  }
  item.frames=captured;
  if(deltas.length===4&&deltas.every(x=>x===0))report.errors.push('Все пять контрольных кадров совпадают в сцене '+item.number);
  else if(deltas.length===4&&deltas.every(x=>x<.35))report.warnings.push('Почти неподвижная сцена '+item.number);
 }
 if(signatures.size<Math.max(2,Math.floor(report.checkedFrames*.35)))
  report.warnings.push('Некоторые кадры выглядят слишком похожими');
 report.errors=[...new Set(report.errors)];report.warnings=[...new Set(report.warnings)];
 report.ok=report.errors.length===0;
 report.score=clamp(100-report.errors.length*35-report.warnings.length*5,0,100);
 return report;
}
// V23: one bounded retry, only for frame-level failures. Never rewrite the story,
// timing, characters or captions, and never accept a failed second check.
function repair(plan,options={},check=frameCheck){
 const initial=check(plan,options);
 if(initial.ok||!audit(plan,options.captions||[],options.voiceDuration??null).ok)
  return {plan,report:initial,repairs:[],attempts:1};
 const affected=new Set();
 for(const error of initial.errors){
  const match=String(error).match(/сцен[еы] (\d+)/i);
  if(match)affected.add(Number(match[1])-1);
 }
 if(!affected.size)return {plan,report:initial,repairs:[],attempts:1};
 const candidate={...plan,scenes:plan.scenes.map((scene,index)=>affected.has(index)?
  {...scene,qaFallback:true,camera:scene.camera==='push'?'pull':'push',transition:'cut'}:{...scene})};
 const checked=check(candidate,options);
 const repairs=[...affected].filter(i=>candidate.scenes[i]).map(i=>({scene:i+1,action:'Упрощены эффекты и переход, изменено движение камеры'}));
 if(!checked.ok)return {plan,report:{...initial,retryErrors:checked.errors},repairs:[],attempts:2};
 return {plan:candidate,report:{...checked,repairs},repairs,attempts:2};
}
function summary(report){
 const prefix=report.ok?'Проверка пройдена':'Найдены ошибки';
 return prefix+' · '+report.scenes.length+' сцен · '+report.checkedFrames+' контрольных кадров'+
  (report.errors.length?' · ошибки: '+report.errors.join('; '):'')+
  (report.warnings.length?' · замечания: '+report.warnings.join('; '):'');
}
window.MotionQuality={version:25,audit,frameCheck,summary,sampleFrame,pixelGate,frameMonitor,frameDelta,sampleTimes,repair};
})();