// Preserve actual movement in user-provided MP4 shots when narration needs
// a little more time than the clip. Gentle 0.78–1x motion is preferable to
// freezing the last frame. We NEVER modify narration/music playback speed.
const round=n=>Number(n.toFixed(3));
export function planVideoPacing(sceneSeconds,sourceSeconds,{maxSlowdown=1.28}={}){
 const scene=Number(sceneSeconds),source=Number(sourceSeconds);
 if(!Number.isFinite(scene)||scene<.25||scene>66)throw Error('Invalid scene length');
 if(!Number.isFinite(maxSlowdown)||maxSlowdown<1||maxSlowdown>1.5)throw Error('Invalid slow motion limit');
 if(!Number.isFinite(source)||source<.15||source>3600)
  return {known:false,slowdown:1,estimatedFreezeSeconds:null,sourceSeconds:null};
 // Source containers often describe a duration a few milliseconds beyond
 // the last actual video frame. Add a small guard for conservative QA.
 const available=Math.max(.1,source-.034);
 const slowdown=Math.min(maxSlowdown,Math.max(1,scene/available));
 const estimatedFreezeSeconds=Math.max(0,scene-available*slowdown);
 return {known:true,slowdown:round(slowdown),
  estimatedFreezeSeconds:round(estimatedFreezeSeconds),
  sourceSeconds:round(source)};
}
export function reviewVideoPacing(clips,sceneTimes,sourceDurations){
 if(!Array.isArray(clips)||!Array.isArray(sceneTimes)||!Array.isArray(sourceDurations)||
    clips.length!==sceneTimes.length||clips.length!==sourceDurations.length||clips.length>30)
  throw Error('Invalid scene pacing inputs');
 const scenes=[],longHolds=[],longStills=[];
 for(let i=0;i<clips.length;i++){
  const video=clips[i]?.format==='mp4',seconds=Number(sceneTimes[i]);
  if(!Number.isFinite(seconds)||seconds<.25||seconds>66)throw Error('Invalid scene timing');
  if(video){
   const p=planVideoPacing(seconds,sourceDurations[i]);
   const scene={scene:i+1,kind:'real-video',targetSeconds:round(seconds),...p};
   scenes.push(scene);
   if(p.known&&p.estimatedFreezeSeconds>.75)
    longHolds.push({scene:i+1,seconds:p.estimatedFreezeSeconds});
  }else{
   const scene={scene:i+1,kind:'still-photo',targetSeconds:round(seconds)};
   scenes.push(scene);
   if(seconds>5)longStills.push({scene:i+1,seconds:round(seconds)});
  }
 }
 const warnings=[];
 if(longHolds.length)warnings.push('У видеосцен '+longHolds.map(x=>x.scene).join(', ')+
  ' слишком длинная остановка последнего кадра. Нужны более длинные клипы или дополнительная сцена');
 if(longStills.length)warnings.push('Фотосцены '+longStills.map(x=>x.scene).join(', ')+
  ' длятся более пяти секунд; удержание может быть слабым даже при движении камеры');
 return {reviewedBy:'local-duration-analysis',voiceSpeedUnchanged:true,
  longHolds,longStills,scenes,warnings};
}
