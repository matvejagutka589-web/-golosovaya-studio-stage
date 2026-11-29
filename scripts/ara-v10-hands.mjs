// Restrict wrist deviations from the authored bind articulation; gently flex fingers in the palm plane.
export function createHandRefinement(root){
 root.updateMatrixWorld(true);const hands=[];
 for(const side of ['Left','Right']){
  const hand=root.getObjectByName(side+'Hand');if(!hand?.isBone)throw Error('Missing hand '+side);
  const finger=(name,i)=>root.getObjectByName(side+'Hand'+name+i);
  const local=n=>hand.worldToLocal(n.getWorldPosition(hand.position.clone()));
  const forward=local(finger('Middle',1)).normalize();
  const across=local(finger('Index',1)).sub(local(finger('Pinky',1))).normalize();
  const normal=forward.clone().cross(across).normalize();
  const bend=local(finger('Middle',2)).sub(local(finger('Middle',1))).dot(normal);
  if(bend<0)normal.negate();
  const axis=forward.clone().cross(normal).normalize();
  const fingers=[];
  for(const name of ['Index','Middle','Ring','Pinky'])for(const i of [1,2]){
   const bone=finger(name,i);if(!bone?.isBone)throw Error('Missing finger '+side+name+i);
   const q=bone.getWorldQuaternion(bone.quaternion.clone()),h=hand.getWorldQuaternion(hand.quaternion.clone());
   fingers.push({bone,rest:bone.quaternion.clone(),axis:axis.clone().applyQuaternion(h).applyQuaternion(q.invert()).normalize(),gain:i===1?.055:.085});
  }
  hands.push({hand,rest:hand.quaternion.clone(),fingers});
 }
 return (time,energy=0)=>{
  const e=Math.max(0,Math.min(1,Number(energy)||0));
  for(const {hand,rest,fingers} of hands){
   const angle=rest.angleTo(hand.quaternion),limit=.42;if(angle>limit)hand.quaternion.copy(rest.clone().slerp(hand.quaternion,limit/angle)).normalize();
   for(const {bone,rest:q,axis,gain} of fingers){const curl=gain*(.65+.35*Math.sin(time*1.1)**2)*(1-.4*e);bone.quaternion.copy(q).multiply(q.clone().setFromAxisAngle(axis,curl)).normalize();}
  }
  root.updateMatrixWorld(true);
 };
}
export function actingWeights(energy,phase){
 const e=Math.max(0,Math.min(1,Number(energy)||0));
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 return {talk:.62*smooth(e/.55),nod:.42*smooth((phase-3.5)/.4)*smooth((5.3-phase)/.55)};
}
