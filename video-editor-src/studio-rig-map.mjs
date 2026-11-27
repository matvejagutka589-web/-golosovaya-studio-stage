// Shared name resolver for the GLB build validator and the runtime rig.
const clean=s=>String(s||'').toLowerCase().replace(/mixamorig|characterarmature|armature|bip001|bip01/g,'').replace(/[^a-z]/g,'');
const keys={upper:['upperarm','arm','humerus'],fore:['lowerarm','forearm','elbow'],hand:['hand','wrist'],thigh:['thigh','upperleg','upleg','femur'],shin:['calf','shin','lowerleg','leg','knee'],foot:['foot','ankle']};
export function resolveRig(names){
 const list=names.map(n=>({name:n,k:clean(n)}));
 const exact=opts=>list.find(o=>opts.includes(o.k))?.name||null;
 const side=(n,which)=>{const s=which===1?['r','right']:['l','left'];const opts=keys[n].flatMap(k=>s.flatMap(a=>[a+k,k+a]));return exact(opts);};
 const result={head:exact(['head']),hip:exact(['hips','hip','pelvis']),arms:{},legs:{}};
 for(const i of [-1,1]){result.arms[i]={upper:side('upper',i),fore:side('fore',i),hand:side('hand',i)};result.legs[i]={upper:side('thigh',i),fore:side('shin',i),hand:side('foot',i)};}
 return result;
}
export function rigCoverage(r){return {arms:[-1,1].filter(i=>Object.values(r.arms[i]).every(Boolean)).length,legs:[-1,1].filter(i=>Object.values(r.legs[i]).every(Boolean)).length,head:!!r.head,hip:!!r.hip};}
