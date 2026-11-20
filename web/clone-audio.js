// Keep cloned speech dry. Summing delayed/opposite stereo channels creates comb filtering.
export function referenceChannel(channels){
 if(!channels.length)throw new Error('В записи нет аудиоканалов.');
 let chosen=0,best=-Infinity;
 for(let c=0;c<channels.length;c++){
  const wave=channels[c];let energy=0,clipped=0;
  for(const x of wave){energy+=x*x;if(Math.abs(x)>=.985)clipped++;}
  const rms=Math.sqrt(energy/Math.max(1,wave.length));
  const score=rms*(1-Math.min(.99,clipped/Math.max(1,wave.length)*20));
  if(score>best){chosen=c;best=score;}
 }
 return {wave:channels[chosen],channel:chosen};
}
export function cloneDefaults(config){
 const clones=config.voices?.length&&config.voices.every(v=>v?.custom&&v.cloud);
 return clones?{...config,studioMaster:'none',atmosphere:'none',volume:0,speed:1,allowReserve:false}:config;
}
export function cleanClonePcm(wave){return Int16Array.from(wave,x=>Math.round(Math.max(-1,Math.min(1,Number.isFinite(x)?x:0))*32767));}
