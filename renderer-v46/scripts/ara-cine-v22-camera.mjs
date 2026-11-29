// Recover only when whole-object outdoor bounding boxes eliminate all normal shots.
export function recoverOutdoorCamera(choose,subjects,requested,phase,aspect,bounds,obstacles,focus){
 const verify=obstacles.preciseGeometry;if(bounds||typeof verify!=='function')return null;
 const cache=obstacles.rescueCache||(obstacles.rescueCache=new Map()),key=requested+':'+focus,cached=cache.get(key);
 if(cached){
  const p=choose(subjects,cached.shot,phase,aspect,bounds,[],{focus:cached.focus,fixedShot:true,angle:cached.angle,fov:cached.fov,distance:cached.distance,height:cached.height,allowEmpty:true});
  if(p&&verify(p,subjects))return {...p,cameraRescue:'outdoor-mesh-verified'};
  cache.delete(key);
 }
 const pool=new Map();
 choose(subjects,requested,phase,aspect,bounds,[],{focus,rescue:true,allowEmpty:true,candidatePool:pool});
 // One representative for each angle/distance, rather than dozens of nearly identical FOVs.
 const candidates=[...pool.values()].sort((a,b)=>b.score-a.score);
 let usable=null;
 for(const {p} of candidates.slice(0,216)){
  if(!verify(p,subjects))continue;
  if(!usable)usable=p;
  if(p.accepted){cache.set(key,p);return {...p,cameraRescue:'outdoor-mesh-verified'};}
 }
 if(usable){cache.set(key,usable);return {...usable,cameraRescue:'outdoor-mesh-verified'};}
 return null;
}
export function createOutdoorGeometryCheck(T,objects){
 if(!objects.length)return null;
 const entries=[],materials=new Set();
 for(const object of objects){
  let found=false;
  object.traverse(mesh=>{
   if(!mesh.isMesh||!mesh.geometry?.attributes?.position)return;
   for(let p=mesh;p;p=p.parent){if(p.visible===false)return;if(p===object)break;}
   const box=new T.Box3().setFromObject(mesh);
   if(box.isEmpty()||!box.min.toArray().concat(box.max.toArray()).every(Number.isFinite))return;
   const ms=(Array.isArray(mesh.material)?mesh.material:[mesh.material]).filter(Boolean);if(!ms.length)return;
   found=true;entries.push({mesh,box});for(const m of ms)materials.add(m);
  });
  if(!found)return null;
 }
 if(!entries.length||entries.length>1500)return null;
 const ray=new T.Raycaster(),v=new T.Vector3(),q=new T.Vector3();
 const directions=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
 function hit(origin,direction,length){
  if(length<=.001)return false;
  ray.set(v.fromArray(origin),q.fromArray(direction));ray.near=.001;ray.far=length;
  const meshes=entries.filter(e=>ray.ray.intersectsBox(e.box)).map(e=>e.mesh);
  return meshes.length>0&&ray.intersectObjects(meshes,false).length>0;
 }
 return (p,subjects)=>{
  if(!p.position.every(Number.isFinite)||!p.target.every(Number.isFinite))return false;
  const feet=subjects.map(s=>s.foot?.[1]).filter(Number.isFinite);
  if(feet.length&&p.position[1]<Math.min(...feet)+.18)return false;
  const previous=[...materials].map(m=>[m,m.side]);
  try{
   for(const [m] of previous)m.side=T.DoubleSide;
   const visible=p.shot==='wide'?subjects:[subjects[p.focus]];
   for(const s of visible){if(!s?.head)return false;const d=s.head.map((x,i)=>x-p.position[i]),n=Math.hypot(...d);if(n<.38||hit(p.position,d.map(x=>x/n),Math.max(.001,n-.035)))return false;}
   for(const d of directions)if(hit(p.position,d,.18))return false;
   return true;
  }finally{for(const [m,side] of previous)m.side=side;}
 };
}

export function chooseAraCamera(subjects,mode,phase,aspect,bounds,obstacles=[],opts={}){
 const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,s)=>a.map(v=>v*s),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),norm=a=>{const n=Math.hypot(...a);return n>1e-8?mul(a,1/n):[0,0,1]},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const inside=p=>!bounds||p.every((v,i)=>v>=bounds.min[i]+.16&&v<=bounds.max[i]-.16);
 const intersect=(a,b,box)=>{let lo=0,hi=.96;for(let i=0;i<3;i++){const d=b[i]-a[i];if(Math.abs(d)<1e-8){if(a[i]<box.min[i]||a[i]>box.max[i])return false;}else{let u=(box.min[i]-a[i])/d,v=(box.max[i]-a[i])/d;if(u>v)[u,v]=[v,u];lo=Math.max(lo,u);hi=Math.min(hi,v);if(lo>hi)return false;}}return true;};
 const idx=opts.focus??(mode==='auto'&&phase>=4.4?1:0);
 const requested=mode==='auto'?(phase<2.65?'wide':'portrait'):mode;
 const modes=opts.fixedShot?[requested]:requested==='wide'?['wide','medium','portrait']:requested==='medium'?['medium','portrait']:['portrait','medium'];
 const s=subjects[idx],front=norm(opts.front||[s.front[0],0,s.front[2]]);
 let best=null,bestScore=-Infinity;
 for(let rank=0;rank<modes.length;rank++){
  const shot=modes[rank],pair=shot==='wide';
  const h=pair?mul(add(subjects[0].head,subjects[1].head),.5):s.head;
  const hip=pair?mul(add(subjects[0].hip,subjects[1].hip),.5):s.hip;
  const target=pair?[h[0],Math.max(.75,(h[1]+hip[1])*.5-.13),h[2]]:[h[0],h[1]-(shot==='medium'?.30:.11),h[2]];
  const points=pair?subjects.flatMap(a=>[add(a.head,[0,.14,0]),add(a.hip,[-.23,0,0]),add(a.hip,[.23,0,0]),a.foot]):shot==='medium'?[add(h,[0,.12,0]),add(h,[-.30,-.4,0]),add(h,[.30,-.4,0]),hip]:[add(h,[0,.12,0]),add(h,[-.17,-.12,0]),add(h,[.17,-.12,0]),add(h,[0,-.32,0])];
  const angles=opts.rescue?Array.from({length:24},(_,i)=>i*Math.PI/12-Math.PI):opts.angle!==undefined?[opts.angle]:[0,.28,-.28,.55,-.55,.83,-.83,1.08,-1.08];
  const fs=opts.rescue?[48,60,72,84]:opts.fov!==undefined?[opts.fov]:pair?[58,66]:shot==='medium'?[44,52]:[35,43];
  const ds=opts.rescue?[.42,.60,.80,1.05,1.35,1.8,2.4,3.2,4.2]:opts.distance!==undefined?[opts.distance]:pair?[3.0,3.55,4.1,4.65]:shot==='medium'?[1.55,1.95,2.35,2.75]:[1.05,1.32,1.60,1.90];
  for(const angle of angles){const direction=[front[0]*Math.cos(angle)+front[2]*Math.sin(angle),0,front[2]*Math.cos(angle)-front[0]*Math.sin(angle)];
   for(const fov of fs)for(const distance of ds)for(const height of opts.rescue?[.15,.45,-.15,.75]:[opts.height??(shot==='wide'?.23:shot==='medium'?.24:.15)]){
    const pos=add(target,[direction[0]*distance,height,direction[2]*distance]);
    if(!inside(pos)||obstacles.some(box=>pos.every((v,i)=>v>=box.min[i]&&v<=box.max[i])))continue;
    const forward=norm(sub(target,pos)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward);
    const tan=Math.tan(fov*Math.PI/360);let extent=0,valid=true;
    for(const p of points){const v=sub(p,pos),z=dot(v,forward);if(z<=.1){valid=false;break;}extent=Math.max(extent,Math.abs(dot(v,right)/(z*tan*aspect)),Math.abs(dot(v,up)/(z*tan)));}
    if(!valid)continue;
    const visible=pair?subjects:[s];let blocked=0,face=1;
    for(const a of visible){const f=norm([a.front[0],0,a.front[2]]),to=norm([pos[0]-a.head[0],0,pos[2]-a.head[2]]);face=Math.min(face,dot(f,to));if(obstacles.some(box=>intersect(pos,a.head,box)))blocked++;}
    // Reject a visibly rear-facing, clipped or occluded result if any better candidate exists.
    const accepted=extent<=.90&&face>=.36&&blocked===0;
    const score=(accepted?1000:0)-rank*120-500*blocked-180*Math.max(0,extent-.90)-100*Math.max(0,.36-face)-Math.abs(extent-.72)*22-Math.abs(angle)*5-distance*.6+face*12;
    const candidate={position:pos,target,fov,shot,requested,face,extent,blocked,accepted,angle,distance,focus:idx};
    if(opts.candidatePool){candidate.height=height;const key=[angle,distance].join(':');const prior=opts.candidatePool.get(key);if(!prior||score>prior.score)opts.candidatePool.set(key,{score,p:candidate});}
    if(score>bestScore){bestScore=score;best=candidate;}
   }
  }
 }
 if(!best&&opts.allowEmpty)return null;
 if(!best){
  const precise=recoverOutdoorCamera(chooseAraCamera,subjects,requested,phase,aspect,bounds,obstacles,idx);
  if(precise)return precise;
  // The ordinary front-facing arc can be entirely outside a tight room. Only
  // after it fails, search the full circle, shorter distances and safe heights.
  // Reuse exactly the same wall/prop and visibility constraints; never fake PASS.
  const rescue=chooseAraCamera(subjects,requested,phase,aspect,bounds,obstacles,{focus:idx,rescue:true,allowEmpty:true});
  if(rescue)return {...rescue,cameraRescue:'expanded-search'};
  const alternative=subjects.length===2?chooseAraCamera(subjects,'portrait',phase,aspect,bounds,obstacles,{focus:1-idx,rescue:true,allowEmpty:true}):null;
  if(alternative)return {...alternative,accepted:false,cameraRescue:'alternate-subject'};
  const exactAlternative=subjects.length===2?recoverOutdoorCamera(chooseAraCamera,subjects,'portrait',phase,aspect,bounds,obstacles,1-idx):null;
  if(exactAlternative)return {...exactAlternative,accepted:false,cameraRescue:'outdoor-alternate-subject'};
  throw Error('Ara V46: no safe camera after expanded search; camera2 env='+(obstacles.environmentId||'unknown')+' meshCheck='+Boolean(obstacles.preciseGeometry)+' focus='+idx+' mode='+requested+' head='+JSON.stringify(s.head)+' bounds='+JSON.stringify(bounds)+' obstacles='+obstacles.length);
 }
 return best;
}

// Read the actual pose, rather than assuming all actors face +Z.
export function cameraSubjects(T,actors){
 return actors.map(({root})=>{
  root.updateMatrixWorld(true);
  const p=name=>{const node=root.getObjectByName(name);if(!node)throw Error('Ara camera missing '+name);return node.getWorldPosition(new T.Vector3());};
  const head=p('Head'),eyes=p('LeftEye').add(p('RightEye')).multiplyScalar(.5),front=eyes.sub(head);front.y=0;
  if(front.lengthSq()<1e-8)front.set(0,0,1).applyQuaternion(root.getWorldQuaternion(new T.Quaternion()));
  return {head:head.toArray(),front:front.normalize().toArray(),hip:p('Hips').toArray(),foot:p('LeftFoot').add(p('RightFoot')).multiplyScalar(.5).toArray()};
 });
}
export function cameraConstraints(T,env){
 let bounds=null;
 if(env.manifest.indoor){
  const floor=env.manifest.surfaces.find(s=>s.id==='floor'),ceiling=env.manifest.surfaces.find(s=>s.id==='ceiling');
  if(floor?.size?.length===2&&ceiling)bounds={min:[floor.position[0]-floor.size[0]/2,floor.position[1],floor.position[2]-floor.size[1]/2],max:[floor.position[0]+floor.size[0]/2,ceiling.position[1],floor.position[2]+floor.size[1]/2]};
 }
 const obstacles=[],props=[];
 env.group.updateMatrixWorld(true);
 for(const object of env.group.children){
  if(!object.name.startsWith('prop_')||object.visible===false)continue;
  props.push(object);
  const b=new T.Box3().setFromObject(object);
  if(b.isEmpty()||b.max.y-b.min.y<.22||!b.min.toArray().concat(b.max.toArray()).every(Number.isFinite))continue;
  // Coarse conservative bounds: not an exact mesh raycast.
  obstacles.push({min:b.min.toArray(),max:b.max.toArray()});
 }
 if(!env.manifest.indoor){obstacles.environmentId=env.environmentId;obstacles.preciseGeometry=createOutdoorGeometryCheck(T,props);}
 return {bounds,obstacles};
}
export function frameAraV17(T,camera,actors,phase,mode,env){
 if(!env.cameraConstraintsV17)env.cameraConstraintsV17=cameraConstraints(T,env);
 const {bounds,obstacles}=env.cameraConstraintsV17;
 const shot=chooseAraCamera(cameraSubjects(T,actors),mode,phase,camera.aspect,bounds,obstacles);
 camera.fov=shot.fov;camera.position.fromArray(shot.position);camera.lookAt(...shot.target);camera.updateProjectionMatrix();
 return shot;
}
