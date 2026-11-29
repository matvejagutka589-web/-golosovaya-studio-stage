export function standingMotion(meta){return ['dialogue','gesture','idle','emotion'].includes(meta?.category)&&!/(?:crouch|dance|walk|run|jump|sit|kneel|lie|roll|slide|swim)/i.test(meta.id||'');}
const lower=/^(?:Hips|(?:Left|Right)(?:UpLeg|Leg|Foot|ToeBase))\.quaternion$/;
export function stabilizeStandingClip(clip,idle,meta){
 if(!standingMotion(meta))return clip;
 const base=new Map(idle.tracks.filter(t=>lower.test(t.name)).map(t=>[t.name,t]));
 for(const n of ['Hips','LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot'])if(!base.has(n+'.quaternion'))throw Error('V16 missing calibrated Idle '+n);
 const tracks=clip.tracks.filter(t=>!lower.test(t.name));
 for(const t of base.values()){
  const src=t.createInterpolant(),times=Float32Array.from({length:meta.frames},(_,f)=>f*meta.duration/(meta.frames-1)),values=new Float32Array(times.length*4);
  for(let f=0;f<times.length;f++)values.set(src.evaluate(((times[f]%idle.duration)+idle.duration)%idle.duration),f*4);
  const replacement=t.clone();replacement.times=times;replacement.values=values;tracks.push(replacement);
 }
 clip.tracks=tracks;clip.userData={...clip.userData,stanceV16:true};return clip;
}
