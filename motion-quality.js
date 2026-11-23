/* Motion V12 Quality Gate. Browser-local structural checks and tiny-frame sampling.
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
  transitionStyle:options.transitionStyle||'auto',showSceneLabels:false});
 const signatures=new Set();
 for(const item of report.scenes){
  const times=[item.start+(item.end-item.start)*.33,item.start+(item.end-item.start)*.68];
  const captured=[];
  for(const t of times){
   try{
    engine.draw(t);
    const {data,width,height}=engine.c.getImageData(0,0,144,256);
    let luminance=0,squares=0,n=0,signature=2166136261;
    for(let y=18;y<height-24;y+=9){
     for(let x=8;x<width-8;x+=8){
      const i=(y*width+x)*4;
      const v=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
      luminance+=v;squares+=v*v;n++;
      const c=(((data[i]>>3)<<10)|((data[i+1]>>3)<<5)|(data[i+2]>>3));
      signature=Math.imul(signature^c,16777619)>>>0;
     }
    }
    const mean=luminance/Math.max(1,n),variance=squares/Math.max(1,n)-mean*mean;
    if(!Number.isFinite(mean)||mean<3)report.errors.push('Пустой или чёрный кадр в сцене '+item.number);
    if(variance<12)report.warnings.push('Недостаточно деталей в сцене '+item.number);
    captured.push({t:Number(t.toFixed(2)),brightness:Number(mean.toFixed(2)),variance:Number(Math.max(0,variance).toFixed(1)),signature:signature.toString(16)});
    signatures.add(signature);
    report.checkedFrames++;
   }catch(e){
    report.errors.push('Ошибка отрисовки сцены '+item.number+': '+String(e.message||e).slice(0,90));
   }
  }
  item.frames=captured;
 }
 if(signatures.size<Math.max(2,Math.floor(report.checkedFrames*.35)))
  report.warnings.push('Некоторые кадры выглядят слишком похожими');
 report.ok=report.errors.length===0;
 report.score=clamp(100-report.errors.length*35-report.warnings.length*5,0,100);
 return report;
}
function summary(report){
 const prefix=report.ok?'Проверка пройдена':'Найдены ошибки';
 return prefix+' · '+report.scenes.length+' сцен · '+report.checkedFrames+' контрольных кадров'+
  (report.errors.length?' · ошибки: '+report.errors.join('; '):'')+
  (report.warnings.length?' · замечания: '+report.warnings.join('; '):'');
}
window.MotionQuality={version:12,audit,frameCheck,summary};
})();