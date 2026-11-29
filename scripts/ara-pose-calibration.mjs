// Directions measured from the four imported Quaternius Mixamo GLB bind poses.
const SOURCE={Arm:[.999775,0,-.021229],ForeArm:[.999851,0,.017237],UpLeg:[0,-.999976,-.006992],Leg:[0,-.996787,-.080095],Foot:[.000001,-.51067,.859777],Hand:[.999082,.003287,.042722],PalmAcross:[.167742,-.005495,.985816]};
const CHILD={Arm:'ForeArm',ForeArm:'Hand',UpLeg:'Leg',Leg:'Foot',Foot:'ToeBase',Hand:'HandMiddle1'};
export function createPoseCalibration(root){
 root.updateMatrixWorld(true);
 const bones=[];const byName=new Map();root.traverse(o=>{if(o.isBone){bones.push(o);byName.set(o.name,o);}});
 const rest=new Map(bones.map(b=>[b,b.quaternion.clone()]));
 const point=b=>b.getWorldPosition(b.position.clone());
 const direction=(a,b)=>point(b).sub(point(a)).normalize();
 const correction=new Map();
 for(const side of ['Left','Right'])for(const [part,child] of Object.entries(CHILD)){
  const b=byName.get(side+part),c=byName.get(side+child);if(!b||!c)throw Error('Ara bind missing '+side+part);
  const q=b.quaternion.clone();b.getWorldQuaternion(q);const target=direction(b,c),source=target.clone().fromArray(SOURCE[part]);if(side==='Right')source.x*=-1;source.normalize();
  const align=q.clone().setFromUnitVectors(target,source);
  if(part==='Hand'){
   const across=direction(byName.get(side+'HandPinky1'),byName.get(side+'HandIndex1')).applyQuaternion(align);
   const desired=across.clone().fromArray(SOURCE.PalmAcross);if(side==='Right')desired.x*=-1;
   across.addScaledVector(source,-across.dot(source)).normalize();desired.addScaledVector(source,-desired.dot(source)).normalize();
   const angle=Math.atan2(source.dot(across.clone().cross(desired)),across.dot(desired));
   align.premultiply(q.clone().setFromAxisAngle(source,angle));
  }
  correction.set(b,q.clone().invert().multiply(align).multiply(q).normalize());
 }
 // Preserve authored finger curl instead of transferring incompatible finger axes.
 return ()=>{
  root.updateMatrixWorld(true);
  const wanted=new Map();for(const [b,c] of correction){const q=b.quaternion.clone();b.getWorldQuaternion(q);wanted.set(b,q.multiply(c).normalize());}
  for(const b of bones){if(wanted.has(b)){const parent=b.quaternion.clone();b.parent.getWorldQuaternion(parent);b.quaternion.copy(parent.invert().multiply(wanted.get(b))).normalize();}
   else if(/^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d+$/.test(b.name)||/^(Left|Right)ToeBase$/.test(b.name))b.quaternion.copy(rest.get(b));
   b.updateWorldMatrix(false,false);
  }
  root.updateMatrixWorld(true);
 };
}
