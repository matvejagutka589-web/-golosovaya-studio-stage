// Adapter for pinned @three-ws/motion. Upper-body directions only, no canonical translations.
import {motionFromText,Pose,BODY_FORWARD,BODY_LEFT} from './three-ws-motion/src/index.js';
import {restWorld} from './three-ws-motion/src/rig/skeleton.js';
import {qSlerp,qMul,qConj,qRotate} from './three-ws-motion/src/rig/math.js';
const prompts={wave:'wave hello with right hand',point:'point forward with right hand',think:'think with right hand',shrug:'shrug',nod:'nod twice',shake:'shake head'};
const cache=new Map();
export function gestureKind(beat){
 const text=String(beat?.text||'').toLowerCase();
 if(/walk|run|jog|jump|crouch|sit|kneel|dance|sneak|fall|climb/i.test((beat?.motions||[]).join(' ')))return null;
 if(/покачал[аи]?\s+голов|покачнул[аи]?\s+голов|отрицательно\s+мотнул|не согласил/.test(text))return 'shake';
 if(/кивнул[аи]?|кивает|согласно\s+наклонил/.test(text))return 'nod';
 if(/пожал[аи]?\s+плеч|пожимает\s+плеч/.test(text))return 'shrug';
 if(/задумал|раздумывал|погрузил[асься]*\s+в\s+мысл|обдумывал/.test(text))return 'think';
 if(/указал[аи]?|показал[аи]?\s+(?:пальцем|на\s)|указыва[ею]/.test(text))return 'point';
 if(/помахал[аи]?|махнул[аи]?\s+рук|приветственно\s+мах/.test(text))return 'wave';
 return null;
}
export function sourceGesture(kind){
 if(!Object.hasOwn(prompts,kind))return null;
 if(!cache.has(kind)){
  const out=motionFromText(prompts[kind],{rootMotion:false,fingers:false,idle:false});
  cache.set(kind,{duration:out.clip.duration,tracks:out.clip.tracks.filter(t=>t.type==='quaternion'),warnings:out.warnings});
 }
 return cache.get(kind);
}
function quatAt(track,t){
 const a=track.times,v=track.values;let lo=0,hi=a.length-1;
 if(t<=a[0])return v.slice(0,4);
 if(t>=a[hi])return v.slice(hi*4,hi*4+4);
 while(hi-lo>1){const mid=(lo+hi)>>1;if(a[mid]<=t)lo=mid;else hi=mid;}
 return qSlerp(v.slice(lo*4,lo*4+4),v.slice(hi*4,hi*4+4),(t-a[lo])/(a[hi]-a[lo]));
}
export function sourcePose(kind,t){
 const clip=sourceGesture(kind);if(!clip)return null;
 const p=new Pose();for(const tr of clip.tracks)p.setLocal(tr.name.slice(0,-11),quatAt(tr,Math.max(0,Math.min(clip.duration,t))));
 return p;
}
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
export function gestureTiming(kind,t,span){
 const clip=sourceGesture(kind);
 if(!clip||span<.65||!Number.isFinite(t)||t<0||t>span)return null;
 const length=Math.min(span,clip.duration+.40),start=Math.max(0,(span-length)*.30),elapsed=t-start;
 if(elapsed<0||elapsed>length)return null;
 const u=elapsed/length,weight=.86*Math.min(smooth(u/.16),smooth((1-u)/.18));
 return {time:clip.duration*u,weight};
}
export function applyProceduralGesture(T,root,kind,t,span){
 const timing=gestureTiming(kind,t,span);if(!timing||timing.weight<.001)return null;
 const pose=sourcePose(kind,timing.time);root.updateMatrixWorld(true);
 const bone=n=>root.getObjectByName(n);
 const required=['LeftArm','RightArm','LeftForeArm','RightForeArm','LeftHand','RightHand','Head','Hips'];
 if(required.some(n=>!bone(n)?.isBone))return {kind,applied:false,reason:'rig mapping'};
 const p=n=>bone(n).getWorldPosition(new T.Vector3());
 const up=new T.Vector3(0,1,0),left=p('LeftArm').sub(p('RightArm'));left.y=0;
 if(left.lengthSq()<1e-8)return {kind,applied:false,reason:'body basis'};
 left.normalize();const forward=left.clone().cross(up).normalize();
 const sourceLeft=new T.Vector3(...BODY_LEFT);sourceLeft.y=0;sourceLeft.normalize();
 const sourceForward=new T.Vector3(...BODY_FORWARD);sourceForward.y=0;sourceForward.normalize();
 const translate=v=>{const a=new T.Vector3(...v);return left.clone().multiplyScalar(a.dot(sourceLeft)).addScaledVector(up,a.y).addScaledVector(forward,a.dot(sourceForward)).normalize();};
 const aim=(name,current,desired,weight)=>{
  if(current.lengthSq()<1e-10||desired.lengthSq()<1e-10)return;
  const b=bone(name),parent=b.parent.getWorldQuaternion(new T.Quaternion());
  const delta=new T.Quaternion().setFromUnitVectors(current.normalize(),desired.normalize());
  const angle=delta.angleTo(new T.Quaternion()),amount=Math.min(weight,angle>1e-6?1.35/angle:1);
  const worldDelta=new T.Quaternion().slerp(delta,amount);
  b.quaternion.premultiply(parent.clone().invert().multiply(worldDelta).multiply(parent)).normalize();root.updateMatrixWorld(true);
 };
 if(['wave','point','think','shrug'].includes(kind)){
  for(const side of kind==='shrug'?['Left','Right']:['Right']){
   for(const [name,child] of [[side+'Arm',side+'ForeArm'],[side+'ForeArm',side+'Hand']]){
    const a=pose.worldPos(name),b=pose.worldPos(child);
    aim(name,p(child).sub(p(name)),translate(b.map((v,i)=>v-a[i])),timing.weight);
   }
  }
 }
 if(['nod','shake','think'].includes(kind)&&bone('LeftEye')&&bone('RightEye')){
  const delta=qMul(pose.worldQuat('Head'),qConj(restWorld('Head')));
  const desired=translate(qRotate(delta,BODY_FORWARD));
  const current=p('LeftEye').add(p('RightEye')).multiplyScalar(.5).sub(p('Head'));current.y=0;
  aim('Head',current,desired,timing.weight*.65);
 }
 return {kind,applied:true,weight:timing.weight,sourceTime:timing.time};
}
