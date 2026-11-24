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

 // V29: capacity-aware allocation only for automatically weighted projects.
 // Keep the user's manual weights and total narration duration intact.
 export function planWanMontage(clips,duration,sourceDurations,weights,transition=0){
  if(!Array.isArray(clips)||!Array.isArray(sourceDurations)||clips.length!==sourceDurations.length||
     !clips.length||clips.length>10||!Number.isFinite(duration)||duration<=0||
     !Number.isFinite(transition)||transition<0||transition>.4)throw Error('Invalid montage input');
  const n=clips.length,raw=Array.isArray(weights)&&weights.length===n?weights.map(Number):Array(n).fill(1);
  if(raw.some(w=>!Number.isFinite(w)||w<.5||w>4))throw Error('Invalid montage weights');
  const wan=clips.map((c,i)=>c?.source==='wan-image-to-video'&&Number.isFinite(sourceDurations[i])&&sourceDurations[i]>=.15);
  const average=duration/n;
  const capacities=clips.map((c,i)=>c?.format==='mp4'&&Number.isFinite(sourceDurations[i])&&sourceDurations[i]>=.15?
    Math.max(.25,(sourceDurations[i]-.034)*1.28-transition):Infinity);
  if(!wan.some(Boolean)||raw.some(w=>Math.abs(w-1)>.00001))
   return {mode:'manual-or-standard',weights:raw,adjusted:false};
  // Redistribute time away from short video only when other shots can absorb it.
  // Do not force extreme weighting: the established scene-timing API accepts .5–4.
  const targets=Array(n).fill(average),limited=capacities.map(c=>Math.max(average*.5,c));
  for(let step=0;step<n;step++){
   let extra=0;
   for(let i=0;i<n;i++)if(targets[i]>limited[i]){extra+=targets[i]-limited[i];targets[i]=limited[i];}
   if(extra<.000001)break;
   let receivers=targets.map((t,i)=>i).filter(i=>targets[i]<Math.min(limited[i],average*4)-.000001);
   if(!receivers.length){for(let i=0;i<n;i++)targets[i]+=extra/n;break}
   while(extra>.000001&&receivers.length){
    const share=extra/receivers.length;let added=0;
    for(const i of receivers){const delta=Math.min(share,Math.min(limited[i],average*4)-targets[i]);targets[i]+=delta;added+=delta;}
    extra-=added;receivers=receivers.filter(i=>targets[i]<Math.min(limited[i],average*4)-.000001);
    if(added<.000001)break;
   }
   if(extra>.000001){for(let i=0;i<n;i++)targets[i]+=extra/n;break}
  }
  const adjusted=targets.map(t=>Math.max(.5,Math.min(4,round(t/average))));
  return {mode:'wan-capacity-aware',weights:adjusted,adjusted:adjusted.some(w=>Math.abs(w-1)>.001),targets:targets.map(round)};
 }
