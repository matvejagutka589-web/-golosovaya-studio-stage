import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { resolveRig,rigCoverage } from './studio-rig-map.mjs';
import {scenery} from './studio-scenery-catalog.mjs';

/* CC0 models by Quaternius, converted by Ducz.CharacterCreator.
   Installed and verified by Docker build. All browser requests are same-origin. */
const base='/studio-assets/';
const outfits=['Male/Suit','Male/Casual_2','Male/Casual_Hoodie','Male/Worker','Male/Adventurer','Male/Beach','Female/Casual','Female/Formal','Female/Worker','Female/Adventurer'];
const cache=new Map(),propCache=new Map(),loader=new GLTFLoader();
let pending=null,ready=false,world=null;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const v=a=>new T.Vector3(...a);
const roles={walk:'Walk',run:'Run',march:'Walk',sneak:'Walk',wave:'Wave',handoff:'Interact',handshake:'Interact',reach:'Interact',inspect:'Idle_Neutral',read:'Idle_Neutral',book:'Idle_Neutral',type:'Idle_Neutral',write:'Idle_Neutral',camera:'Idle_Neutral',carry:'Idle_Neutral',lift:'Interact',recoil:'HitRecieve',gesture:'Interact',point:'Interact',idle:'Idle'};
function choose(id,variant,pose){
 const female=[9,13,19,24,27,29].includes(variant);
 if(id==='factory'||id==='garage'||id==='warehouse'||id==='workshop')return female?'Female/Worker':'Male/Worker';
 if(id==='laboratory'||id==='school'||id==='archive'||id==='office')return female?'Female/Formal':'Male/Suit';
 if(id==='mountain'||id==='bridge'||id==='station')return female?'Female/Adventurer':'Male/Adventurer';
 if(id==='beach')return female?'Female/Casual':'Male/Beach';
 if(id==='basement')return female?'Female/Adventurer':'Male/Casual_Hoodie';
 return female?'Female/Casual':variant%2?'Male/Casual_Hoodie':'Male/Casual_2';
}
async function prepare(){
 if(ready)return;
 if(!pending)pending=(async()=>{
  await Promise.all(outfits.map(async id=>{
   const g=await loader.loadAsync(base+id+'.glb');let skins=0;g.scene.traverse(o=>{if(o.isSkinnedMesh)skins++;});
   if(!skins||!g.animations.some(c=>c.name==='Idle')||!g.animations.some(c=>c.name==='Walk'))throw Error('Invalid rig or animations: '+id);
   cache.set(id,g);
  }));
  await Promise.all(scenery.map(async ({id})=>{const g=await loader.loadAsync(base+'props/'+id+'.glb');g.scene.updateMatrixWorld(true);const b=new T.Box3().setFromObject(g.scene),size=b.getSize(new T.Vector3());if(!Number.isFinite(size.y)||size.y<.001||size.x<.001||size.z<.001)throw Error('Invalid scenery bounds '+id);propCache.set(id,{root:g.scene,box:b,size});}));
  ready=true;
 })().catch(e=>{pending=null;cache.clear();propCache.clear();throw e;});
 return pending;
}
function mapBones(root){
 const names=new Map();root.traverse(o=>{if(o.isBone&&!names.has(o.name))names.set(o.name,o);});
 const r=resolveRig([...names.keys()]),chain=obj=>{const a=names.get(obj.upper),b=names.get(obj.fore),c=names.get(obj.hand);return a&&b&&c?{upper:a,fore:b,hand:c}:null;};
 return {arms:Object.fromEntries([-1,1].map(i=>[i,chain(r.arms[i])])),legs:Object.fromEntries([-1,1].map(i=>[i,chain(r.legs[i])])),head:names.get(r.head),hip:names.get(r.hip),coverage:rigCoverage(r)};
}
function rotateToward(bone,child,goal,amount=1){
 bone.updateWorldMatrix(true,true);
 const p=bone.getWorldPosition(new T.Vector3()),a=child.getWorldPosition(new T.Vector3()).sub(p),b=goal.clone().sub(p);
 if(a.lengthSq()<1e-8||b.lengthSq()<1e-8)return;
 const worldQ=bone.getWorldQuaternion(new T.Quaternion()),parentQ=bone.parent.getWorldQuaternion(new T.Quaternion()).invert();
 const delta=new T.Quaternion().setFromUnitVectors(a.normalize(),b.normalize());
 const local=parentQ.multiply(delta.multiply(worldQ));bone.quaternion.slerp(local,amount);bone.updateWorldMatrix(true,true);
}
function reach(arm,target,pole){
 if(!arm)return null;
 const {upper,fore,hand}=arm,goal=v(target);upper.updateWorldMatrix(true,true);
 const start=upper.getWorldPosition(new T.Vector3()),joint=fore.getWorldPosition(new T.Vector3()),end=hand.getWorldPosition(new T.Vector3());
 const l1=start.distanceTo(joint),l2=joint.distanceTo(end),d=goal.clone().sub(start),len=d.length();
 if(l1<1e-5||l2<1e-5||len<1e-5)return end.toArray();
 d.normalize();const reachLen=clamp(len,Math.abs(l1-l2)+.0005,l1+l2-.0005);
 const hint=v(pole||[0,-1,0]);hint.addScaledVector(d,-hint.dot(d));if(hint.lengthSq()<1e-6)hint.set(0,0,1).addScaledVector(d,-d.z);if(hint.lengthSq()<1e-6)hint.set(1,0,0);hint.normalize();
 const along=(l1*l1-l2*l2+reachLen*reachLen)/(2*reachLen),bend=Math.sqrt(Math.max(0,l1*l1-along*along));
 const elbow=start.clone().addScaledVector(d,along).addScaledVector(hint,bend),endGoal=start.clone().addScaledVector(d,reachLen);
 rotateToward(upper,fore,elbow,1);rotateToward(fore,hand,endGoal,1);
 return hand.getWorldPosition(new T.Vector3()).toArray();
}
function makeCharacter(id,variant){
 const g=cache.get(id);if(!g)throw Error('Asset not ready '+id);
 const root=clone(g.scene),holder=new T.Group();holder.add(root);
 root.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(root),height=box.max.y-box.min.y;
 if(!Number.isFinite(height)||height<.05)throw Error('Invalid character height '+id);
 root.position.y-=box.min.y;holder.scale.setScalar((1.73+(variant%5-2)*.035)/height);
 let skins=0;
 root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;
  // Exclude pack accessories (e.g. weapons) from civilian stories.
  if(/pistol|sword|gun|rifle/i.test(o.name)||/pistol|sword|gun|rifle/i.test(o.parent?.name||''))o.visible=false;
  if(o.isSkinnedMesh)skins++;
  const tweak=m=>{const c=m.clone();if(c.isMeshStandardMaterial){c.roughness=.83;c.metalness=0;const tint=variant%3===1?0xe5eef8:variant%3===2?0xf8e8d8:0xffffff;c.color.multiply(new T.Color(tint));if(/cloth|shirt|jacket|pants|trouser|hood|suit/i.test(c.name||''))c.roughness=.94;}return c;};
  o.material=Array.isArray(o.material)?o.material.map(tweak):tweak(o.material);
 }});
 if(!skins)throw Error('Cloned rig missing '+id);
 const mixer=new T.AnimationMixer(root),clips=new Map(g.animations.map(c=>[c.name,c]));
 const {arms,legs,head,hip,coverage}=mapBones(root);if(coverage.arms!==2||coverage.legs!==2)throw Error('Unmapped imported rig '+id+' '+JSON.stringify(coverage));
 const rest=[];root.traverse(o=>{if(o.isBone)rest.push([o,o.position.clone(),o.quaternion.clone(),o.scale.clone()]);});
 return {id,holder,root,mixer,clips,arms,legs,head,hip,coverage,rest,actions:new Map()};
}
function action(c,name){
 if(!c.actions.has(name)){const clip=c.clips.get(name)||c.clips.get('Idle');c.actions.set(name,c.mixer.clipAction(clip));}
 return c.actions.get(name);
}
function animate(c,pose,t,p){
 // Explicit absolute clip time: exports are deterministic even with nonsequential seeks.
 for(const [b,pos,q,s] of c.rest){b.position.copy(pos);b.quaternion.copy(q);b.scale.copy(s);}
 c.mixer.stopAllAction();
 const name=roles[pose]||'Idle_Neutral',idle=action(c,'Idle'),move=action(c,name);
 const loc=['walk','run','march','sneak'].includes(pose),one=['wave','handoff','handshake','reach','recoil','gesture','point','lift'].includes(pose);
 const weight=move===idle?0:one?smooth(p/.15)*smooth((1-p)/.15):1;
 idle.reset().play();idle.time=t%idle.getClip().duration;idle.setEffectiveWeight(1-weight);
 if(move!==idle){move.reset().play();move.time=one?clamp(p)*Math.max(.001,move.getClip().duration-.001):t*(loc&&pose==='run'?1.05:1)%move.getClip().duration;move.setEffectiveWeight(weight);}
 c.mixer.update(0);
 if(c.head&&['inspect','read','book','type','write','camera'].includes(pose))c.head.rotateX(.10);if(c.head&&pose==='gesture')c.head.rotateY(.08*Math.sin(p*Math.PI*2));
 c.holder.updateMatrixWorld(true);
}
function texture(kind){
 const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),im=x.createImageData(128,128);
 let seed=kind==='wood'?13:42;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let y=0;y<128;y++)for(let i=0;i<128;i++){const k=(y*128+i)*4,n=random(),a=kind==='wood'?Math.sin(i*.47+Math.sin(y*.10)*1.7)*12:kind==='fabric'?((i%3===0||y%3===0)?-9:3):0,g=225+n*24+a;im.data[k]=im.data[k+1]=im.data[k+2]=clamp(g,0,255);im.data[k+3]=255;}
 x.putImageData(im,0,0);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=2;return t;
}
class World{
 constructor(){
  this.renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  this.canvas=this.renderer.domElement;this.renderer.setPixelRatio(1);this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.08;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;
  this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(40,9/16,.08,90);
  const pmrem=new T.PMREMGenerator(this.renderer),room=new RoomEnvironment();this.env=pmrem.fromScene(room,.045);this.scene.environment=this.env.texture;this.scene.environmentIntensity=.28;room.dispose();pmrem.dispose();
  this.hemi=new T.HemisphereLight(0xddeaff,0x8b7561,1.25);this.scene.add(this.hemi);
  this.key=new T.DirectionalLight(0xffe6c8,2.25);this.key.castShadow=true;this.key.shadow.mapSize.set(1024,1024);Object.assign(this.key.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.1,far:22});this.key.shadow.normalBias=.035;this.key.shadow.bias=-.0002;this.key.shadow.radius=3;this.scene.add(this.key,this.key.target);
  this.fill=new T.DirectionalLight(0xc2dafa,.7);this.fill.position.set(3,3,5);this.scene.add(this.fill);
  this.rim=new T.DirectionalLight(0xd8e6ff,1.15);this.rim.position.set(2,4,-5);this.scene.add(this.rim);
  this.staticRoot=new T.Group();this.dynamicRoot=new T.Group();this.scene.add(this.staticRoot,this.dynamicRoot);
  this.sets=new Map();this.characters=new Map();this.materials=new Map();this.geometry=new Map();this.textures={wood:texture('wood'),stone:texture('stone'),fabric:texture('fabric')};this.shadows=true;this.usePost=false;
  for(const [k,g] of [['box',new T.BoxGeometry(1,1,1)],['sphere',new T.SphereGeometry(.5,20,14)],['cylinder',new T.CylinderGeometry(.5,.5,1,20)],['cone',new T.ConeGeometry(.5,1,20)]])this.geometry.set(k,g);
 }
 start(w,h,eye,target,sky,key,fov,light,lens){
  if(this.renderer.getContext().isContextLost())throw Error('WebGL context lost');
  if(this.canvas.width!==w||this.canvas.height!==h)this.renderer.setSize(w,h,false);
  this.camera.aspect=w/h;this.camera.fov=fov*180/Math.PI;this.camera.position.copy(v(eye));this.camera.lookAt(v(target));this.camera.updateProjectionMatrix();
  this.scene.background=new T.Color(sky);this.scene.fog=new T.Fog(sky,10,35);this.key.position.copy(v(target).add(v(key).normalize().multiplyScalar(8)));this.key.target.position.copy(v(target));this.key.color.setRGB(...(light?.warm||[1,1,1]));this.hemi.color.setRGB(...(light?.fill||[1,1,1]));this.dynamicRoot.clear();this.staticRoot.clear();this.dest=this.dynamicRoot;this.ordinal=0;
  for(const c of this.characters.values())c.used=false;
 }
 geom(type){
  if(!this.geometry.has(type)){const data=window.Motion3D.geometry(type),g=new T.BufferGeometry(),pos=[],norm=[];for(let i=0;i<data.length;i+=6){pos.push(data[i],data[i+1],data[i+2]);norm.push(data[i+3],data[i+4],data[i+5]);}g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));this.geometry.set(type,g);}
  return this.geometry.get(type);
 }
 mat(col,type,unlit=0){
  const key=col+'|'+type+'|'+unlit;if(this.materials.has(key))return this.materials.get(key);
  const wood=/^#(?:76|95|a3|65|9b|a5|8d|b4|80|83|ad|96|b7)/.test(col),metal=['#435c60','#465d66','#374c55','#536a73','#52636a'].includes(col);
  const m=new T.MeshStandardMaterial({color:col,roughness:metal?.36:.82,metalness:metal?.55:0,envMapIntensity:metal?.45:.25});
  if(unlit){m.emissive.set(col);m.emissiveIntensity=.8;}
  if(type==='box'||type==='ridge'||type==='rock'){m.map=wood?this.textures.wood:this.textures.stone;m.bumpMap=m.map;m.bumpScale=.008;}
  this.materials.set(key,m);return m;
 }
 draw(type,p,s,col,yaw=0,basis=null,unlit=0){
  const o=new T.Mesh(this.geom(type),this.mat(col,type,unlit));o.position.copy(v(p));o.scale.copy(v(s));if(basis){const b=new T.Matrix4().makeBasis(...basis.map(v));o.quaternion.setFromRotationMatrix(b);}else o.rotation.y=yaw;
  o.castShadow=type!=='sphere'||s[1]>.025;o.receiveShadow=true;this.dest.add(o);
 }
 box(p,s,c,y=0){this.draw('box',p,s,c,y);}
 ball(p,s,c,y=0){this.draw('sphere',p,s,c,y);}
 rod(a,b,width,c,shape='cylinder'){const d=v(b).sub(v(a)),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize()),o=new T.Mesh(this.geom(shape),this.mat(c,shape));o.position.copy(v(a).addScaledVector(d,.5));o.scale.set(width,d.length(),width);o.quaternion.copy(q);o.castShadow=o.receiveShadow=true;this.dest.add(o);}
 // Real GLB prop with normalized dimensions and a grounded pivot.
 prop(id,p,size,yaw=0){
  const a=propCache.get(id);if(!a)throw Error('Missing scenery '+id);
  const scale=Array.isArray(size)?v(size).divide(a.size):new T.Vector3().setScalar(size/a.size.y);
  const center=a.box.getCenter(new T.Vector3());center.y=a.box.min.y;
  const anchor=new T.Matrix4().compose(v(p),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw),scale);
  const offset=new T.Matrix4().makeTranslation(-center.x,-center.y,-center.z);anchor.multiply(offset);
  a.root.traverse(o=>{if(!o.isMesh||!o.visible)return;const mesh=new T.Mesh(o.geometry,o.material);mesh.matrixAutoUpdate=false;mesh.matrix.multiplyMatrices(anchor,o.matrixWorld);mesh.matrix.decompose(mesh.position,mesh.quaternion,mesh.scale);mesh.castShadow=true;mesh.receiveShadow=true;this.dest.add(mesh);});
 }
 dress(id){
  const put=(name,p,size,yaw=0)=>this.prop(name,p,size,yaw);
  if(id==='archive'||id==='library'){for(const side of [-1,1]){put('bookcaseopen',[side*1.38,0,-4.5],[1.05,2.2,.43]);put('cardboardboxclosed',[side*1.43,0,-2.1],.37,side*.2);}put('lamproundfloor',[1.72,0,-1.5],1.45);}
  else if(id==='basement'){put('cardboardboxclosed',[-1.65,0,-1.8],.48,.2);put('cardboardboxopen',[1.6,0,-3],.5,-.3);}
  else if(id==='factory'||id==='garage'){for(const side of [-1,1]){put('cardboardboxclosed',[side*1.7,0,-2.2],.42,side*.24);put('cardboardboxopen',[side*2.2,0,-1.25],.33);}}
  else if(id==='laboratory'){put('desk',[0,0,-3.8],[1.25,.83,.62]);put('computerscreen',[.30,.83,-3.9],.38);put('computerkeyboard',[.30,.83,-3.55],.035);put('cardboardboxclosed',[-1.45,0,-1.75],.35);}
  else if(id==='school'){put('desk',[0,0,-3.9],[1.4,.83,.65]);put('books',[-.28,.83,-3.85],.18);put('pottedplant',[1.8,0,-3.45],.85);}
  else if(id==='server-room'){put('desk',[0,0,-3.8],[1.35,.83,.65]);put('computerscreen',[0,.83,-3.85],.40);put('computerkeyboard',[0,.83,-3.50],.035);}
  else if(id==='office'){put('pottedplant',[-1.7,0,-1.65],1.05);put('lamproundfloor',[1.8,0,-2.1],1.55);}
  else if(id==='cafe'){put('tableround',[0,0,-1.85],.79);put('cup-coffee',[-.16,.79,-1.85],.10);put('cup-saucer',[.17,.79,-1.85],.08);put('chaircushion',[-.65,0,-1.9],.85,Math.PI/2);put('chaircushion',[.65,0,-1.9],.85,-Math.PI/2);put('pottedplant',[1.6,0,-2.0],.95);put('kitchencoffeemachine',[0,1.24,-4.85],.38);}
  else if(id==='station'||id==='square'){for(const side of [-1,1])put('bench',[side*1.8,0,-2.5],.84,side*.25);if(id==='square')for(const side of [-1,1])put('pottedplant',[side*2.4,0,-4.5],1.3);}
  else if(id==='mountain'||id==='forest'||id==='park'){for(let j=0;j<10;j++){const side=j%2?1:-1,x=side*(1.9+(j%3)*.75),z=-2.2-j*.8;put(j%3?'tree-pinedefaulta':'tree-pinedefaultb',[x,0,z],2.2+(j%3)*.6,j*.9);}for(let j=0;j<6;j++)put(j%2?'rock-largea':'rock-largec',[(j%2?1:-1)*(1.55+j*.12),0,-.6-j*.5],.35+(j%3)*.18,j*.9);}
  else if(id==='beach'){for(const side of [-1,1])put('tree-palmdetailedtall',[side*2.5,0,-2.7],3.6,side*.4);put('rock-largec',[-1.8,0,-.5],.45,.4);}
  else if(id==='bridge'||id==='alley'){for(const side of [-1,1])put('plant-bushdetailed',[side*2.4,0,-3.0],.55,side*.3);}
 }
 staticSet(id,build){
  this.location=id;
  if(!this.sets.has(id)){const g=new T.Group();this.dest=g;build();this.dress(id);this.dest=this.dynamicRoot;
   // Merge repeated static primitives into instanced batches by geometry/material.
   const groups=new Map();for(const o of g.children){if(o.matrixAutoUpdate)o.updateMatrix();const k=o.geometry.uuid+'|'+(Array.isArray(o.material)?o.material.map(m=>m.uuid).join(','):o.material.uuid)+'|'+o.castShadow;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(o);}
   const batch=new T.Group();for(const list of groups.values()){const first=list[0],inst=new T.InstancedMesh(first.geometry,first.material,list.length);for(let i=0;i<list.length;i++)inst.setMatrixAt(i,list[i].matrix);inst.instanceMatrix.needsUpdate=true;inst.castShadow=first.castShadow;inst.receiveShadow=true;batch.add(inst);}
   if(this.sets.size>=4){const k=this.sets.keys().next().value;this.sets.get(k).traverse(o=>{if(o.isInstancedMesh)o.dispose();});this.sets.delete(k);}
   this.sets.set(id,batch);
  }else{const g=this.sets.get(id);this.sets.delete(id);this.sets.set(id,g);}
  this.staticRoot.add(this.sets.get(id));
 }
 actor(args){
  const {x=0,z=0,yaw=0,variant=0,pose='idle',t=0,p=.5,target=null,targets=null,prop=null,seated=false,contactSide=1}=args;
  const id=choose(this.location,variant,pose),key=id+'|'+variant+'|'+this.ordinal++;
  let c=this.characters.get(key);if(!c){c=makeCharacter(id,variant);this.characters.set(key,c);}c.used=true;this.dynamicRoot.add(c.holder);
  c.holder.position.set(x,0,z);c.holder.rotation.y=yaw;animate(c,pose,t,p);
  // Place feet on the floor with a forward knee pole and lower hips to
  // a real chair seat. Both legs remain fixed-length imported bones.
  if(seated){
   const hipY=(c.hip||c.legs[1].upper).getWorldPosition(new T.Vector3()).y;
   c.holder.position.y+=.49-hipY;c.holder.updateMatrixWorld(true);
   for(const side of [-1,1]){
    const foot=new T.Vector3(side*.13,.075,.40).applyAxisAngle(new T.Vector3(0,1,0),yaw);foot.x+=x;foot.z+=z;
    reach(c.legs[side],foot.toArray(),[Math.sin(yaw),0,Math.cos(yaw)]);
    const ankle=c.legs[side].hand;ankle.rotateX(.12);
   }
  }
  c.holder.updateMatrixWorld(true);
  const manual=['read','book','inspect','write','type','camera','carry','lift'].includes(pose);
  for(const side of [-1,1]){
   let dest=targets?.[side]||(side===contactSide?target:null);
   if(!dest&&manual){const local=new T.Vector3(side*.12,pose==='camera'?1.48:seated?.90:1.13,.35);local.applyAxisAngle(new T.Vector3(0,1,0),yaw);dest=[x+local.x,local.y,z+local.z];}
   if(dest)reach(c.arms[side],dest,[side*Math.cos(yaw),-.65,-side*Math.sin(yaw)]);
  }
  const hands={};for(const side of [-1,1])hands[side]=c.arms[side].hand.getWorldPosition(new T.Vector3()).toArray();
  const at=hands[1].map((a,i)=>(a+hands[-1][i])*.5);
  if(prop==='sample'){this.draw('cylinder',[at[0],at[1]+.09,at[2]],[.07,.23,.07],'#68aaa4');this.box([at[0],at[1]+.21,at[2]],[.075,.035,.075],'#435c60');}
  if(prop==='envelope')this.box([hands[contactSide][0],hands[contactSide][1]+.045,hands[contactSide][2]+.025],[.26,.16,.025],'#cdb58d',yaw);
  if(pose==='book'||pose==='read'){this.box([at[0],at[1]+.05,at[2]+.05],[.31,.22,.055],'#8b654c',yaw);this.box([at[0],at[1]+.05,at[2]+.081],[.29,.20,.015],'#e7d6ad',yaw);}
  if(pose==='camera'){this.box(at,[.21,.13,.11],'#283b46',yaw);this.rod(at,[at[0]+Math.sin(yaw)*.13,at[1],at[2]+Math.cos(yaw)*.13],.10,'#465d66');}
  if(pose==='carry'||pose==='lift')this.box([at[0],at[1]+.06,at[2]+.06],[.36,.26,.26],'#96774e',yaw);
  return {hands};
 }
 finish(){
  // Keep at most 16 live cloned rigs, reuse across frames; shared imported
  // geometry/textures belong to the asset library, never dispose them here.
  if(this.characters.size>16)for(const [k,c] of this.characters){if(c.used)continue;c.mixer.stopAllAction();c.mixer.uncacheRoot(c.root);c.root.traverse(o=>{if(o.isMesh){for(const m of (Array.isArray(o.material)?o.material:[o.material]))m.dispose();if(o.isSkinnedMesh)o.skeleton.dispose();}});this.characters.delete(k);if(this.characters.size<=16)break;}
  this.renderer.render(this.scene,this.camera);
 }
}
window.StudioAsset3D={version:3,prepare,get ready(){return ready;},world(){if(!ready)throw Error('3D models are still loading');return world||(world=new World());},outfits,roles,choose};
export {prepare};
