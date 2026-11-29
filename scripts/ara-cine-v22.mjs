export function makeCineShots(span,mode,beat){
 const count=Math.max(1,Math.min(12,Math.ceil(span/2.7)));
 const list=[];
 const travel=/walk|run|jog|sneak/i.test((beat?.motions||[]).join(' '));
 for(let i=0;i<count;i++){
  let shot=mode==='auto'? (i===0?'wide':i%3===1?'medium':'portrait'):mode;
  // Even explicit director-wide scenes need readable coverage after the establishing shot.
  if(count>1&&mode==='wide'&&i>0)shot=i%2?'medium':'portrait';
  const focus=beat?.dialogue&&i%3===2?1:0;
  list.push({index:i,start:i*span/count,end:(i+1)*span/count,shot,focus,why:i===0?'establish location and action':travel?'follow active actor':focus?'show listener reaction':'emphasize acting and narration',move:travel?'track':i%2?'push':'hold'});
 }
 return list;
}

export function selectCineCandidate(choose,samples,shot,aspect,bounds,obstacles){
 const front=samples[Math.floor(samples.length/2)][shot.focus].front.slice();
 let best=null,score=-Infinity;
 const requested=shot.shot;
 const kinds=requested==='wide'?['wide','medium','portrait']:requested==='medium'?['medium','portrait']:['portrait','medium'];
 for(let rank=0;rank<kinds.length;rank++){
  const kind=kinds[rank],opts={focus:shot.focus,front,fixedShot:true,allowEmpty:true};
  for(const angle of [0,.28,-.28,.55,-.55,.83,-.83,1.08,-1.08]){
   const mid=choose(samples[Math.floor(samples.length/2)],kind,0,aspect,bounds,obstacles,{...opts,angle});
   if(!mid)continue;
   const fixed={...opts,angle,fov:mid.fov,distance:mid.distance};
   let passed=0,worst=0,face=0,extent=0,missing=0;
   for(const subjects of samples){
    const p=choose(subjects,kind,0,aspect,bounds,obstacles,fixed);
    if(!p){missing++;worst+=100;continue;}
    passed+=Number(p.accepted);face+=p.face;extent+=Math.abs(p.extent-.72);
    worst+=p.blocked*40+Math.max(0,p.extent-.90)*30+Math.max(0,.36-p.face)*25;
   }
   const value=passed*1000-missing*2000-worst-rank*120+face*8-extent*6-Math.abs(angle)*7;
   if(value>score){score=value;best={kind,options:fixed,samples:samples.length,passed,missing,reason:shot.why};}
  }
 }
 return best;
}

export function cineShotAt(shots,t){return shots.find(s=>t<s.end)||shots.at(-1)}

// Inspired by Idea to 3D v0.2, fixed camera offset selected across sampled poses.
// Independent implementation using the existing Ara camera and skeletal sampler.
import {chooseAraCamera,cameraSubjects,cameraConstraints} from './camera-v17.mjs';
export function frameCineV22(T,w,local,span,beat,poseAt,cacheKey){
 const {camera,pilot,cameraMode}=w;
 const env=pilot.env;
 if(!env.cameraConstraintsV17)env.cameraConstraintsV17=cameraConstraints(T,env);
 const {bounds,obstacles}=env.cameraConstraintsV17;
 const shots=makeCineShots(span,cameraMode,beat),shot=cineShotAt(shots,local);
 const key=JSON.stringify([cacheKey,span,camera.aspect,cameraMode,shot.index]);
 if(!w.cinePlan||w.cinePlan.key!==key){
  const samples=[];
  for(const fraction of [0,.25,.5,.75,.995]){
   const t=shot.start+(shot.end-shot.start)*fraction;
   poseAt(t);samples.push(cameraSubjects(T,pilot.actors));
  }
  w.cinePlan={key,selected:selectCineCandidate(chooseAraCamera,samples,shot,camera.aspect,bounds,obstacles)};
 }
 poseAt(local);
 const subjects=cameraSubjects(T,pilot.actors),selected=w.cinePlan.selected;
 // The selected orientation stays fixed within the shot; follow the current subject.
 // A modest push-in is accepted only if the current framing remains safe.
 let result=selected?chooseAraCamera(subjects,selected.kind,0,camera.aspect,bounds,obstacles,selected.options):null;
 if(result?.accepted&&shot.move==='push'){
  const u=Math.max(0,Math.min(1,(local-shot.start)/(shot.end-shot.start))),smooth=u*u*(3-2*u);
  const closer=chooseAraCamera(subjects,selected.kind,0,camera.aspect,bounds,obstacles,{...selected.options,distance:selected.options.distance*(1-.10*smooth)});
  if(closer?.accepted)result=closer;
 }
 let fallback=false;
 if(!result?.accepted){fallback=true;result=chooseAraCamera(subjects,shot.shot,0,camera.aspect,bounds,obstacles,{focus:shot.focus});}
 camera.fov=result.fov;camera.position.fromArray(result.position);camera.lookAt(...result.target);camera.updateProjectionMatrix();
 return {...result,cine:{shot:shot.index,why:shot.why,move:shot.move,focus:shot.focus,samples:selected?.samples||0,passed:selected?.passed||0,fallback}};
}
