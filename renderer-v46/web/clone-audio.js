// Keep cloned speech dry. Summing delayed/opposite stereo channels creates comb filtering.
export function referenceChannelForSegments(segments){
 if(!segments.length||!segments[0].length)throw new Error('В записи нет аудиоканалов.');
 const count=Math.min(...segments.map(channels=>channels.length));
 let chosen=0,best=-Infinity;
 for(let c=0;c<count;c++){
  let energy=0,clipped=0,length=0;
  for(const channels of segments)for(const x of channels[c]){energy+=x*x;length++;if(Math.abs(x)>=.985)clipped++;}
  const rms=Math.sqrt(energy/Math.max(1,length));
  const score=rms*(1-Math.min(.99,clipped/Math.max(1,length)*20));
  if(score>best){chosen=c;best=score;}
 }
 return chosen;
}
export function referenceChannel(channels){const channel=referenceChannelForSegments([channels]);return {wave:channels[channel],channel};}
export function cloneDefaults(config){
 const clones=config.voices?.length&&config.voices.every(v=>v?.custom&&v.cloud);
 return clones?{...config,studioMaster:['none','clean'].includes(config.studioMaster)?config.studioMaster:'clean',atmosphere:'none',volume:0,speed:1,allowReserve:false}:config;
}
export function cleanClonePcm(wave){return Int16Array.from(wave,x=>Math.round(Math.max(-1,Math.min(1,Number.isFinite(x)?x:0))*32767));}
