import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { resolveRig,rigCoverage } from './studio-rig-map.mjs';
import {scenery} from './studio-scenery-catalog.mjs';
import {performance,gripCurl,stridePhase,anatomicalSign,profilePoint,handDirection,physicalBeat} from './studio-performance.mjs';
import {sceneDressing} from './studio-scene-density.mjs';
import {narrativeMood,emotionalBeat,dramaticLighting} from './studio-drama.mjs';
import {faceWeights} from './studio-face.mjs';
import {realisticCast,pickRealistic,realisticWardrobe,realisticAppearance,isClothingMesh,periodWardrobe,castDialogue,accessoryParts,selectGarments,garmentLabels,hairTint,isHairMesh} from './studio-realistic-cast.mjs';
import {setSurface,applySetMaterial,setClock,setWetness,photoMaterials,photoKinds} from './studio-set-materials.mjs';
import {plantedFoot,strideLength,locomotionBody} from './studio-gait.mjs';
import {contactBeat} from './studio-contact.mjs';
import {cinemaLighting,filmFinish,actorMaterialProfile,reflectionProfile,probeColors,footContact} from './studio-cinema-light.mjs';
import {buildArchitecture,drawArchitecturalDetails} from './studio-architecture.mjs';
import {buildOutdoor,ambientPlan,drawAmbient,forestFloor,coniferTier} from './studio-outdoor.mjs';
import {qualityProfile} from './studio-quality-profile.mjs';
import {mountStudioEnvironment,applyStudioLighting} from '../vendor/gemini/environment-src/codex-adapter.mjs';

/* CC0 models by Quaternius, converted by Ducz.CharacterCreator.
   Installed and verified by Docker build. All browser requests are same-origin. */
const base='/studio-assets/';
const outfits=['Male/Suit','Male/Casual_2','Male/Casual_Hoodie','Male/Worker','Male/Adventurer','Male/Beach','Female/Casual','Female/Formal','Female/Worker','Female/Adventurer'];
const cache=new Map(),propCache=new Map(),loader=new GLTFLoader();
const geminiEnvironments=new Map();
let outfitPending=null,sceneryPending=null,outfitsReady=false,sceneryReady=false,world=null;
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
async function boundedLoad(items,limit,load){
 for(let i=0;i<items.length;i+=limit){const batch=await Promise.allSettled(items.slice(i,i+limit).map(item=>Promise.resolve().then(()=>load(item))));const failure=batch.find(x=>x.status==='rejected');if(failure)throw failure.reason;}
}
async function loadGLTF(url,attempts=3){
 let failure;for(let attempt=1;attempt<=attempts;attempt++){try{return await loader.loadAsync(url);}catch(error){failure=error;if(attempt<attempts)await new Promise(resolve=>setTimeout(resolve,attempt*350));}}
 throw failure;
}
const mobileBudget=()=>Number(globalThis.navigator?.deviceMemory)>0&&Number(globalThis.navigator?.deviceMemory)<=4;
const realisticPending=new Map();
let lastRealisticRequest=[];
const humanV2Ids=['anton','boris','damir','emil','fedor','goran','hasan','ilya','kirill','leon','alina','bella','diana','eva','fatima','galina','hana','irina','jamila','klara'];
const humanV2Names=new Set(humanV2Ids),humanV2Pending=new Map();
let lastHumanV2Request=[];
const identityHash=value=>{let h=2166136261;for(const c of String(value||'')){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
const humanV2Identity=(variant=0,castId='')=>humanV2Names.has(castId)?castId:humanV2Ids[(castId?identityHash(castId):Math.abs(Number(variant)||0))%humanV2Ids.length];
let photoPending=null;
async function preparePhotos(){
 if(!photoPending)photoPending=(async()=>{try{
  const response=await fetch(base+'materials/manifest.json');if(!response.ok)return;const manifest=await response.json();
  const loader=new T.TextureLoader();for(const item of (manifest.materials||[]).slice(0,4)){if(!photoKinds.includes(item.kind)||!Number.isFinite(item.meters)||item.meters<.2||item.meters>10)continue;
   const files=['diff','rough'].map(k=>item.maps?.[k]?.file);if(files.some((f,i)=>f!==item.kind+'-'+['diff','rough'][i]+'.jpg'))continue;
   const loaded=await Promise.allSettled(files.map(f=>loader.loadAsync(base+'materials/'+f)));if(loaded.some(x=>x.status!=='fulfilled')){for(const x of loaded)if(x.status==='fulfilled')x.value.dispose();continue;}
   const [diff,rough]=loaded.map(x=>x.value);for(const tex of [diff,rough]){tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=2;}diff.colorSpace=T.SRGBColorSpace;rough.colorSpace=T.NoColorSpace;photoMaterials.set(item.kind,{diff,rough,meters:item.meters});
  }
 }catch{}})();return photoPending;
}
async function prepare({includeOutfits=true}={}){
 if(includeOutfits&&!outfitsReady&&!outfitPending)outfitPending=(async()=>{
  await boundedLoad(outfits,mobileBudget()?2:4,async id=>{if(cache.has(id))return;
   const g=await loadGLTF(base+id+'.glb');let skins=0;g.scene.traverse(o=>{if(o.isSkinnedMesh)skins++;});
   if(!skins||!g.animations.some(c=>c.name==='Idle')||!g.animations.some(c=>c.name==='Walk'))throw Error('Invalid rig or animations: '+id);
   cache.set(id,g);
  });outfitsReady=true;
 })().catch(e=>{outfitPending=null;throw e;}).finally(()=>{outfitPending=null;});
 if(!sceneryReady&&!sceneryPending)sceneryPending=(async()=>{
  await boundedLoad(scenery,mobileBudget()?2:4,async ({id})=>{if(propCache.has(id))return;const g=await loadGLTF(base+'props/'+id+'.glb');g.scene.updateMatrixWorld(true);const b=new T.Box3().setFromObject(g.scene),size=b.getSize(new T.Vector3());if(!Number.isFinite(size.y)||size.y<.001||size.x<.001||size.z<.001)throw Error('Invalid scenery bounds '+id);propCache.set(id,{root:g.scene,box:b,size});});sceneryReady=true;
 })().catch(e=>{sceneryPending=null;throw e;}).finally(()=>{sceneryPending=null;});
 await Promise.all([sceneryPending,includeOutfits?outfitPending:null]);
}
const realisticNames=new Set(realisticCast.map(([name])=>name));
function normalizeRealisticRequest(names){
 const source=names==null?realisticCast.map(([name])=>name):Array.isArray(names)?names:[...names];
 const requested=[...new Set(source.map(String).filter(name=>realisticNames.has(name)))];
 if(!requested.length)throw Error('Realistic cast request is empty');
 return requested;
}
function loadRealistic(name){
 const id='pilot/'+name;if(cache.has(id))return Promise.resolve();
 if(realisticPending.has(name))return realisticPending.get(name);
 const request=loadGLTF(base+id+'.glb').then(g=>{
  let morphs=0;g.scene.traverse(o=>{if(o.isMesh&&o.morphTargetDictionary)morphs+=Object.keys(o.morphTargetDictionary).length;});
  if(!morphs||!g.animations.some(x=>x.name==='Idle'))throw Error('Pilot lacks face or animation');cache.set(id,g);
 }).catch(error=>{realisticPending.delete(name);throw error;}).finally(()=>realisticPending.delete(name));
 realisticPending.set(name,request);return request;
}
async function prepareRealistic(names=null){
 // Load only identities used by the current storyboard. Calls for overlapping
 // casts share one request per GLB and can safely add identities later.
 const requested=normalizeRealisticRequest(names);lastRealisticRequest=requested;
 await preparePhotos();await boundedLoad(requested,mobileBudget()?1:2,loadRealistic);
}
const realisticReadyFor=names=>normalizeRealisticRequest(names).every(name=>cache.has('pilot/'+name));
const realisticLoadState=()=>({requested:lastRealisticRequest.slice(),loaded:realisticCast.map(([name])=>name).filter(name=>cache.has('pilot/'+name)),pending:[...realisticPending.keys()]});
function normalizeHumanV2Request(names){const requested=[...new Set((names==null?humanV2Ids:Array.isArray(names)?names:[...names]).map(String).filter(name=>humanV2Names.has(name)))];if(!requested.length)throw Error('Human V2 cast request is empty');return requested;}
function loadHumanV2(name){const id='human-v2/'+name;if(cache.has(id))return Promise.resolve();if(humanV2Pending.has(name))return humanV2Pending.get(name);const lod=name==='anton'?0:mobileBudget()?1:0,request=loadGLTF('/human-v2-assets/'+name+(name==='anton'?(new URLSearchParams(window.location.search).get('externalMotion')==='1'?'-motion':'-import'):'')+'-lod'+lod+'.glb?v=cc0-motion-1').then(g=>{let skins=0,morphs=0;g.scene.traverse(o=>{if(o.isSkinnedMesh)skins++;if(o.isMesh&&o.morphTargetDictionary)morphs+=Object.keys(o.morphTargetDictionary).length;});if(!skins||!g.animations.some(x=>/^Idle/.test(x.name))||(!lod&&morphs<7))throw Error('Invalid Human V2 rig '+name);cache.set(id,g);}).finally(()=>humanV2Pending.delete(name));humanV2Pending.set(name,request);return request;}
async function prepareHumanV2(names=null){const requested=normalizeHumanV2Request(names);lastHumanV2Request=requested;await boundedLoad(requested,mobileBudget()?1:2,loadHumanV2);}
const humanV2ReadyFor=names=>normalizeHumanV2Request(names).every(name=>cache.has('human-v2/'+name));
const humanV2LoadState=()=>({requested:lastHumanV2Request.slice(),loaded:humanV2Ids.filter(name=>cache.has('human-v2/'+name)),pending:[...humanV2Pending.keys()],lod:mobileBudget()?1:0});
function mapBones(root){
 const names=new Map();root.traverse(o=>{if(o.isBone&&!names.has(o.name))names.set(o.name,o);});
 const r=resolveRig([...names.keys()]),chain=obj=>{const a=names.get(obj.upper),b=names.get(obj.fore),c=names.get(obj.hand);return a&&b&&c?{upper:a,fore:b,hand:c}:null;};
 const fingers={};for(const side of [-1,1]){const suffix=side===1?'R':'L';fingers[side]=['Index','Middle','Ring','Pinky','Thumb'].map(name=>[1,2,3,4].map(j=>names.get(name+j+'.'+suffix)||[...names.values()].find(b=>b.name.toLowerCase().replace(/[^a-z0-9]/g,'').endsWith((side===1?'right':'left')+'hand'+name.toLowerCase()+j))).filter(Boolean));}
 return {arms:Object.fromEntries([-1,1].map(i=>[i,chain(r.arms[i])])),legs:Object.fromEntries([-1,1].map(i=>[i,chain(r.legs[i])])),head:names.get(r.head),hip:names.get(r.hip),chest:names.get('Chest')||[...names.values()].find(b=>/spine[_ .-]*0?2$/i.test(b.name)),fingers,coverage:rigCoverage(r)};
}
// World-position reads update the ancestor path on demand. A complete
// descendant update is unnecessary for each individual IK joint rotation.
let referenceIK=false;
function rotateToward(bone,child,goal,amount=1){
 bone.updateWorldMatrix(true,referenceIK);
 const p=bone.getWorldPosition(new T.Vector3()),childPosition=child.getWorldPosition(new T.Vector3()),a=childPosition.clone().sub(p),b=goal.clone().sub(p);
 if(a.lengthSq()<1e-8||b.lengthSq()<1e-8)return;
 if(bone.userData.studioRealistic){const inv=bone.parent.matrixWorld.clone().invert(),o=p.clone().applyMatrix4(inv),from=childPosition.applyMatrix4(inv).sub(o),to=goal.clone().applyMatrix4(inv).sub(o);if(from.lengthSq()>1e-10&&to.lengthSq()>1e-10){const q=new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize()).multiply(bone.quaternion);bone.quaternion.slerp(q,amount);bone.updateWorldMatrix(true,referenceIK);}return;}
 const worldQ=bone.getWorldQuaternion(new T.Quaternion()),parentQ=bone.parent.getWorldQuaternion(new T.Quaternion()).invert();
 const delta=new T.Quaternion().setFromUnitVectors(a.normalize(),b.normalize());
 const local=parentQ.multiply(delta.multiply(worldQ));bone.quaternion.slerp(local,amount);bone.updateWorldMatrix(true,referenceIK);
}
function reach(arm,target,pole){
 if(!arm)return null;
 const {upper,fore,hand}=arm,goal=v(target);upper.updateWorldMatrix(true,referenceIK);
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
// Used rigs cannot be evicted. Retain recently used inactive rigs first.
function evictionKeys(entries,limit){
 const list=[...entries],count=Math.max(0,list.length-limit);
 return list.filter(([,c])=>!c.used).sort((a,b)=>(a[1].lastUsed??-1)-(b[1].lastUsed??-1)).slice(0,count).map(([key])=>key);
}
function disposeCharacter(c){
 c.holder.removeFromParent();c.mixer.stopAllAction();c.mixer.uncacheRoot(c.root);
 for(const m of c.ownedMaterials)m.dispose();for(const geometry of c.ownedGeometries||[])geometry.dispose();
 const skeletons=new Set();c.root.traverse(o=>{if(o.isSkinnedMesh&&o.skeleton)skeletons.add(o.skeleton);});
 for(const skeleton of skeletons)skeleton.dispose();
}
let actorFabric=null;
function applySkinMicrodetail(material,profile,variant=0){
 const previous=material.onBeforeCompile,seed=((Number(variant)||0)%17+17)%17;
 material.onBeforeCompile=shader=>{
  previous?.(shader);
  shader.uniforms.studioSkinSeed={value:seed*.137};
  shader.vertexShader='varying vec3 studioActorPosition;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','studioActorPosition=transformed;\n#include <project_vertex>');
  shader.fragmentShader='uniform float studioSkinSeed;\nvarying vec3 studioActorPosition;\nfloat studioSkinHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7))+studioSkinSeed)*43758.5453);}\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat studioPore=studioSkinHash(floor(studioActorPosition*420.0));\nfloat studioTone=studioSkinHash(floor(studioActorPosition*19.0));\ndiffuseColor.rgb*=mix(vec3(.982,.974,.968),vec3(1.018,1.006,.994),studioTone);\ndiffuseColor.rgb*=.988+.024*studioPore;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(studioPore-.5)*.065,.36,.78);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nfloat studioRelief=(studioPore-.5)*'+Number(profile.micro||.0004).toFixed(6)+';\nvec3 studioDx=dFdx(-vViewPosition),studioDy=dFdy(-vViewPosition),studioRx=cross(studioDy,normal),studioRy=cross(normal,studioDx);\nfloat studioDet=dot(studioDx,studioRx);\nif(abs(studioDet)>1.e-8)normal=normalize(abs(studioDet)*normal-sign(studioDet)*(dFdx(studioRelief)*studioRx+dFdy(studioRelief)*studioRy));');
 };
 material.customProgramCacheKey=()=> 'studio-actor-skin-v2-'+profile.kind+'-'+seed;
 material.needsUpdate=true;
}
// Human V2 has authored clothing and face materials; preserve them instead of Rocketbox wardrobe masks.
function humanV2MaterialTuning(material,nodeName){
 const n=String(nodeName||''),m=String(material.name||'');
 if(!material.isMeshStandardMaterial)return;
 if(/skin/i.test(m)){material.roughness=.62;material.metalness=0;material.envMapIntensity=.24;if(material.normalMap)material.normalScale.multiplyScalar(.55);}
 else if(/shirt|trouser/i.test(m)){material.roughness=.84;material.metalness=0;material.envMapIntensity=.16;if(material.normalMap)material.normalScale.multiplyScalar(.65);}
 else if(/cornea/i.test(n+' '+m)){material.envMapIntensity=.22;material.roughness=.10;}
 else if(/iris|pupil|eye/i.test(n+' '+m)){material.envMapIntensity=.30;material.roughness=.34;material.metalness=0;}
 else if(/hair/i.test(n+' '+m)){material.roughness=.55;material.envMapIntensity=.24;}
}
function humanV2GarmentOffset(nodeName){return /^HumanV2(?:Top|Trousers)(?:[._]\d+)?$/i.test(String(nodeName||''))?.003:0;}
// Small reversible bind-space normal offset; not cloth simulation.
function offsetHumanV2Garment(mesh,label,owned){
 const offset=humanV2GarmentOffset(label),source=mesh.geometry;
 if(!offset||!mesh.isSkinnedMesh||!source?.attributes?.position||!source.attributes.normal)return false;
 const geometry=source.clone(),p=geometry.attributes.position,n=geometry.attributes.normal;
 if(p.count!==n.count){geometry.dispose();return false;}
 for(let i=0;i<p.count;i++){
  const x=n.getX(i),y=n.getY(i),z=n.getZ(i),length=Math.hypot(x,y,z);
  if(length>1e-6&&Number.isFinite(length))p.setXYZ(i,p.getX(i)+offset*x/length,p.getY(i)+offset*y/length,p.getZ(i)+offset*z/length);
 }
 p.needsUpdate=true;geometry.computeBoundingBox();geometry.computeBoundingSphere();mesh.geometry=geometry;owned.add(geometry);return true;
}
function makeCharacter(id,variant,wardrobe='original',appearance=null){
 const g=cache.get(id);if(!g)throw Error('Asset not ready '+id);
 const root=clone(g.scene),holder=new T.Group(),humanV2=id.startsWith('human-v2/'),realistic=id.startsWith('pilot/')||humanV2;holder.add(root);
 const label=o=>(/^mesh_\d|_\d+$/.test(o.name)?o.parent?.name||o.name:o.name).replace(/\.\d+$/,'');
 let garmentChoice={style:'authored',visible:null,available:[]};
 if(realistic&&!humanV2){
  const labels=[];root.traverse(o=>{if(o.isMesh)labels.push(label(o));});
  garmentChoice=selectGarments(labels,wardrobe,variant);
  if(garmentChoice.visible)root.traverse(o=>{if(o.isMesh&&garmentLabels.includes(label(o)))o.visible=garmentChoice.visible.includes(label(o));});
 }
 root.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(root),height=box.max.y-box.min.y;
 if(!Number.isFinite(height)||height<.05)throw Error('Invalid character height '+id);
 root.position.y-=box.min.y;holder.scale.setScalar((appearance?.height??(1.73+(variant%5-2)*.035))/height);
 let skins=0,clothingMaterials=0,hairMaterials=0,materialDetail={cloth:0,skin:0,bump:0};
 const ownedMaterials=new Set(),ownedGeometries=new Set(),materialVariants=new Map();let materialSlots=0;
 root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;
  // Exclude pack accessories (e.g. weapons) from civilian stories.
  if(/pistol|sword|gun|rifle/i.test(o.name)||/pistol|sword|gun|rifle/i.test(o.parent?.name||''))o.visible=false;
  if(o.isSkinnedMesh)skins++;if(humanV2)offsetHumanV2Garment(o,label(o),ownedGeometries);
  const tweak=m=>{materialSlots++;const cacheKey=m.uuid+'|'+(realistic?label(o)+'|'+Number(o.visible)+'|'+Number(!!o.geometry?.attributes?.uv):'base');const existing=materialVariants.get(cacheKey);if(existing){clothingMaterials+=existing.clothing;hairMaterials+=existing.hair;for(const k of Object.keys(materialDetail))materialDetail[k]+=existing.detail[k];return existing.material;}const before={clothing:clothingMaterials,hair:hairMaterials,detail:{...materialDetail}};const c=m.clone();ownedMaterials.add(c);const remember=()=>{materialVariants.set(cacheKey,{material:c,clothing:clothingMaterials-before.clothing,hair:hairMaterials-before.hair,detail:Object.fromEntries(Object.keys(materialDetail).map(k=>[k,materialDetail[k]-before.detail[k]]))});return c;};if(c.isMeshStandardMaterial){if(humanV2){humanV2MaterialTuning(c,label(o));return remember();}if(realistic){if(o.visible){const p=actorMaterialProfile(label(o),appearance?.family==='outdoor'?'park':'office',!!c.normalMap,!!o.geometry?.attributes?.uv,c.name||m.name);if(p){materialDetail[p.kind]=(materialDetail[p.kind]||0)+1;c.roughness=p.kind==='cloth'?Math.max(c.roughness,p.roughness):p.roughness;c.metalness=p.metalness;c.envMapIntensity=p.env??c.envMapIntensity;if(p.alphaHash){c.alphaHash=true;c.transparent=false;c.depthWrite=true;c.alphaTest=.075;}if(p.bump&&!c.bumpMap){actorFabric||=surface('fabric');c.bumpMap=actorFabric.bump;c.bumpScale=p.bump;materialDetail.bump++;}if(p.kind==='skin-head'||p.kind==='skin-body')applySkinMicrodetail(c,p,variant);}if(appearance&&isClothingMesh(label(o))){c.color.multiply(new T.Color().setRGB(...appearance.clothingTint));clothingMaterials++;}if(appearance&&isHairMesh(label(o))){c.color.multiply(new T.Color().setRGB(...hairTint(variant)));hairMaterials++;}}return remember();}c.roughness=.83;c.metalness=0;const tint=variant%3===1?0xe5eef8:variant%3===2?0xf8e8d8:0xffffff;c.color.multiply(new T.Color(tint));if(/cloth|shirt|jacket|pants|trouser|hood|suit/i.test(c.name||''))c.roughness=.94;}return remember();};
  o.material=Array.isArray(o.material)?o.material.map(tweak):tweak(o.material);
 }});
 if(!skins)throw Error('Cloned rig missing '+id);
 const mixer=new T.AnimationMixer(root),clips=new Map(g.animations.map(c=>[c.name,c]));
 const {arms,legs,head,hip,chest,fingers,coverage}=mapBones(root);if(coverage.arms!==2||coverage.legs!==2)throw Error('Unmapped imported rig '+id+' '+JSON.stringify(coverage));
 const rest=[],morphs=[],shoulders={};root.traverse(o=>{if(o.isBone){if(realistic)o.userData.studioRealistic=true;rest.push([o,o.position.clone(),o.quaternion.clone(),o.scale.clone()]);if(o.name==='Shoulder.L'||/leftshoulder$/i.test(o.name))shoulders[-1]=o;if(o.name==='Shoulder.R'||/rightshoulder$/i.test(o.name))shoulders[1]=o;}if(o.isMesh&&o.morphTargetDictionary&&o.morphTargetInfluences)morphs.push(o);});
 holder.updateMatrixWorld(true);const armAxis=realistic?anatomicalSign(holder.worldToLocal(arms[-1].upper.getWorldPosition(new T.Vector3())).x,holder.worldToLocal(arms[1].upper.getWorldPosition(new T.Vector3())).x):1;const legAxis=realistic?anatomicalSign(holder.worldToLocal(legs[-1].hand.getWorldPosition(new T.Vector3())).x,holder.worldToLocal(legs[1].hand.getWorldPosition(new T.Vector3())).x):1;const hipRest=hip?.getWorldPosition(new T.Vector3())||new T.Vector3();const footRest={};for(const side of [-1,1]){const foot=legs[side].hand;footRest[side]={y:clamp(foot.getWorldPosition(new T.Vector3()).y,.045,.16),q:foot.getWorldQuaternion(new T.Quaternion())};}
 const morphEntries=morphs.map(mesh=>({mesh,entries:Object.entries(mesh.morphTargetDictionary)})),eyeParts=[];if(id==='human-v2/anton')root.traverse(o=>{if(/^HumanV2(Iris|Pupil|Cornea)[LR]$/.test(o.name))eyeParts.push({node:o,position:o.position.clone(),scale:o.scale.clone()});});
 const headRest=head?{p:head.getWorldPosition(new T.Vector3()),q:head.getWorldQuaternion(new T.Quaternion())}:null,chestRest=chest?{p:chest.getWorldPosition(new T.Vector3()),q:chest.getWorldQuaternion(new T.Quaternion())}:null;
 return {id,realistic,appearance,garmentChoice,clothingMaterials,hairMaterials,materialDetail,ownedMaterials,ownedGeometries,materialSlots,lastUsed:-1,armAxis,legAxis,headRest,chestRest,holder,root,mixer,clips,arms,legs,head,hip,chest,fingers,coverage,rest,morphs,morphEntries,eyeParts,shoulders,footRest,hipRest,actions:new Map()};
}
function action(c,name){
 if(!c.actions.has(name)){const clip=c.clips.get(name)||c.clips.get('Idle');c.actions.set(name,c.mixer.clipAction(clip));}
 return c.actions.get(name);
}
function animate(c,pose,t,p,distance=0,speaking=false,emotion='neutral'){
 // Explicit absolute clip time: exports are deterministic even with nonsequential seeks.
 for(const [b,pos,q,s] of c.rest){b.position.copy(pos);b.quaternion.copy(q);b.scale.copy(s);}
 c.mixer.stopAllAction();
 const realRoles={walk:'Walk',march:'Walk',sneak:'Walk',run:c.clips.has('Run')?'Run':'Walk',wave:'Wave',gesture:'Talk',point:'Talk',think:'Think',idle:'Idle',recoil:'Shrug',handoff:'Idle',handshake:'Idle'};const talk=c.realistic&&speaking&&['idle','gesture','listen','think','point'].includes(pose),name=c.realistic?(talk?(emotion==='angry'?'Argue':emotion==='happy'?'Confident':'Talk'):(realRoles[pose]||'Idle')):(roles[pose]||'Idle_Neutral'),idle=action(c,c.clips.has('ExternalIdle')?'ExternalIdle':'Idle'),move=action(c,name==='Idle'&&c.clips.has('ExternalIdle')?'ExternalIdle':name);
 const loc=['walk','run','march','sneak'].includes(pose),one=['wave','handoff','handshake','reach','recoil','gesture','point','lift'].includes(pose);
 const weight=move===idle?0:talk?.85*smooth(p/.12)*smooth((1-p)/.12):one?smooth(p/.15)*smooth((1-p)/.15):1;
 idle.reset().play();idle.time=t%idle.getClip().duration;idle.setEffectiveWeight(1-weight);
 if(move!==idle){move.reset().play();move.time=talk?(t%move.getClip().duration):one?clamp(p)*Math.max(.001,move.getClip().duration-.001):loc?((c.realistic?Math.max(0,distance)/strideLength(pose):stridePhase(distance,pose))%1)*move.getClip().duration:t%move.getClip().duration;move.setEffectiveWeight(weight);}
 c.mixer.update(0);
 if(c.head&&['inspect','read','book','type','write','camera'].includes(pose))c.head.rotateX(.10);if(c.head&&pose==='gesture')c.head.rotateY(.08*Math.sin(p*Math.PI*2));
 c.holder.updateMatrixWorld(true);
}
// Palm direction and finger curl are derived from the imported bone axes,
// not guessed global Euler axes. Point the metacarpals toward the object.
function gripHand(c,side,kind,forward){
 const wrist=c.arms[side].hand,chains=c.fingers[side],middle=chains[1]?.[0],index=chains[0]?.[0],pinky=chains[3]?.[0];
 if(!middle||!index||!pinky)return;
 wrist.updateWorldMatrix(true,referenceIK);
 const origin=wrist.getWorldPosition(new T.Vector3()),dir=middle.getWorldPosition(new T.Vector3()).sub(origin),across=index.getWorldPosition(new T.Vector3()).sub(pinky.getWorldPosition(new T.Vector3()));
 if(dir.lengthSq()<1e-8||across.lengthSq()<1e-8)return;
 // Align palm's finger direction, keeping the animated wrist twist bounded.
 const goal=v(forward);if(goal.lengthSq()>1e-8){const end=origin.clone().add(goal.normalize().multiplyScalar(dir.length()));rotateToward(wrist,middle,end,.72);}
 wrist.updateWorldMatrix(true,referenceIK);
 const front=middle.getWorldPosition(new T.Vector3()).sub(wrist.getWorldPosition(new T.Vector3())).normalize();
 const span=index.getWorldPosition(new T.Vector3()).sub(pinky.getWorldPosition(new T.Vector3())).normalize();
 // Palmar normal determined from handedness and metacarpal layout.
 const palm=new T.Vector3().crossVectors(front,span).normalize().multiplyScalar(side);
 const curl=gripCurl[kind]??.22;
 for(let f=0;f<chains.length;f++){const chain=chains[f];for(let j=0;j<Math.min(3,chain.length-1);j++){
  const bone=chain[j],child=chain[j+1],p=bone.getWorldPosition(new T.Vector3()),direction=child.getWorldPosition(new T.Vector3()).sub(p),length=direction.length();
  if(length<1e-6)continue;
  const bend=(kind==='point'&&f===0?.025:curl)*(f===4?.65:j===0?.68:1.02);
  const target=p.clone().add(direction.normalize().multiplyScalar(Math.cos(bend)*length)).addScaledVector(palm,Math.sin(bend)*length);
  rotateToward(bone,child,target,.9);
 }}
}
// Match the actual palm centre, not a wrist offset assumed for every rig.
function reachPalm(c,side,target,grip,direction){
 const goal=v(target),toward=v(direction).normalize(),arm=c.arms[side],pole=[0,-1,0];
 const centre=v(palmCenter(c,side)),wrist=arm.hand.getWorldPosition(new T.Vector3());
 let offset=centre.distanceTo(wrist);if(!Number.isFinite(offset))offset=.045;offset=clamp(offset,.025,.10);
 const aim=goal.clone().addScaledVector(toward,-offset);
 reach(arm,aim.toArray(),pole);
 gripHand(c,side,grip,toward.toArray());
 for(let i=0;i<2;i++){
  const p=v(palmCenter(c,side)),delta=goal.clone().sub(p);if(delta.length()<.008)break;
  if(delta.length()>.16)delta.setLength(.16);
  const targetWrist=arm.hand.getWorldPosition(new T.Vector3()).add(delta);
  reach(arm,targetWrist.toArray(),pole);
  const mid=c.fingers[side][1]?.[0];if(mid){const wp=arm.hand.getWorldPosition(new T.Vector3()),len=wp.distanceTo(mid.getWorldPosition(new T.Vector3()));rotateToward(arm.hand,mid,wp.clone().addScaledVector(toward,len),.9);}
 }
 return goal.distanceTo(v(palmCenter(c,side)));
}
function express(c,beat,gaze,mood,t,variant){
 if(c.head){c.head.rotateX(beat.head[0]);c.head.rotateY(beat.head[1]);c.head.rotateZ(beat.head[2]);
 if(gaze){c.head.updateWorldMatrix(true,referenceIK);const direction=v(gaze).sub(c.head.getWorldPosition(new T.Vector3())).normalize(),forward=new T.Vector3(0,0,1).applyQuaternion(c.holder.getWorldQuaternion(new T.Quaternion())),a=Math.atan2(direction.x,direction.z)-Math.atan2(forward.x,forward.z);c.head.rotateY(clamp(Math.atan2(Math.sin(a),Math.cos(a)),-.42,.42)*.66);c.head.rotateX(clamp(-Math.asin(clamp(direction.y,-1,1)),-.18,.18)*.45);}}
 if(c.chest){c.chest.rotateX(beat.chest[0]);c.chest.rotateY(beat.chest[1]);c.chest.rotateZ(beat.chest[2]);}
 for(const side of [-1,1])if(c.shoulders[side])c.shoulders[side].rotateZ(-side*beat.shoulder*.55);
 const weights=c.realistic?faceWeights(beat,mood,t,variant):null;
 if(weights){for(const {mesh,entries} of c.morphEntries){for(const [name,index] of entries)mesh.morphTargetInfluences[index]=weights[name]??0;}return;}
 for(const {mesh,entries} of c.morphEntries)for(const [name,index] of entries){const k=name.toLowerCase().replace(/[^a-z]/g,'');let q=null;if(/blink|eyeclosed/.test(k))q=beat.blink;else if(/smile/.test(k))q=beat.smile;else if(/jawopen|mouthopen/.test(k))q=Math.max(beat.mouth,beat.surprise*.65);else if(/browinnerup|browraise/.test(k))q=beat.surprise;else if(/browdown/.test(k))q=beat.anger;else if(/frown/.test(k))q=beat.sad;if(q!==null)mesh.morphTargetInfluences[index]=clamp(q);}
}
// World-space anchor remains fixed during support; IK handles actual limb
// length. Orientation uses the model's own neutral ankle, not a guessed axis.
// Imported mocap clips contain absolute root motion; Studio already drives
// the actor's path. Subtract baked horizontal pelvis displacement once.
function normalizeRootMotion(c,x,z,yaw){
 if(!c.hip)return;const hip=c.hip.getWorldPosition(new T.Vector3()),ref=c.hipRest.clone().applyAxisAngle(new T.Vector3(0,1,0),yaw);
 c.holder.position.x+=x+ref.x-hip.x;c.holder.position.z+=z+ref.z-hip.z;c.holder.updateMatrixWorld(true);
}
function groundPhysical(c,x,z,yaw,beat){
 const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw);
 const hip=c.hip||c.legs[1].upper;
 const offset=new T.Vector3(0,0,beat.back).applyQuaternion(q);
 c.holder.position.add(offset);c.holder.position.y+=beat.hipY-hip.getWorldPosition(new T.Vector3()).y;c.holder.updateMatrixWorld(true);
 const feet=[];
 for(const side of [-1,1]){
  const base=c.footRest[side],leg=c.legs[side],goal=new T.Vector3(side*beat.footWidth*c.legAxis,base.y+beat.air,beat.footZ).applyQuaternion(q).add(new T.Vector3(x,0,z));
  const actual=reach(leg,goal.toArray(),[Math.sin(yaw),0,Math.cos(yaw)]);
  leg.hand.quaternion.copy(leg.hand.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q.clone()).multiply(base.q));leg.hand.updateWorldMatrix(true,true);
  feet.push({side,goal:goal.toArray(),actual,error:actual?goal.distanceTo(v(actual)):null});
 }
 if(c.chest){c.chest.rotateX(beat.lean);c.holder.updateMatrixWorld(true);}
 return {pose:beat.pose,hipY:hip.getWorldPosition(new T.Vector3()).y,targetHip:beat.hipY,air:beat.air,feet};
}
function groundWalk(c,x,z,yaw,distance,pose){
 const yawQ=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw),forward=[Math.sin(yaw),0,Math.cos(yaw)],samples=[];
 const body=locomotionBody(distance,pose);if(pose==='run'){c.holder.position.y+=body.rise;c.holder.updateMatrixWorld(true);}
 let drop=0;for(const side of [-1,1]){const step=plantedFoot(distance,side,pose),leg=c.legs[side],base=c.footRest[side],goal=new T.Vector3(step.lateral*c.legAxis,base.y+step.lift,step.forward).applyQuaternion(yawQ).add(new T.Vector3(x,0,z)),hip=leg.upper.getWorldPosition(new T.Vector3()),knee=leg.fore.getWorldPosition(new T.Vector3()),ankle=leg.hand.getWorldPosition(new T.Vector3()),L=hip.distanceTo(knee)+knee.distanceTo(ankle)-.008,h=Math.hypot(hip.x-goal.x,hip.z-goal.z),vertical=Math.sqrt(Math.max(0,L*L-h*h));drop=Math.max(drop,hip.y-goal.y-vertical);}
 c.holder.position.y-=clamp(drop,0,.15);c.holder.updateMatrixWorld(true);
 for(const side of [-1,1]){
  const step=plantedFoot(distance,side,pose),base=c.footRest[side],goal=new T.Vector3(step.lateral*c.legAxis,base.y+step.lift,step.forward).applyQuaternion(yawQ);goal.x+=x;goal.z+=z;
  const leg=c.legs[side],before=leg.hand.getWorldPosition(new T.Vector3()),hip=leg.upper.getWorldPosition(new T.Vector3()),knee=leg.fore.getWorldPosition(new T.Vector3()),actual=reach(leg,goal.toArray(),forward);
  const parent=leg.hand.parent.getWorldQuaternion(new T.Quaternion()).invert(),pitch=new T.Quaternion().setFromAxisAngle(new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),step.pitch),rotation=pitch.multiply(yawQ.clone()).multiply(base.q);
  leg.hand.quaternion.copy(parent.multiply(rotation));leg.hand.updateWorldMatrix(true,true);
  samples.push({side,plant:step.plant,error:actual?goal.distanceTo(v(actual)):null,goal:goal.toArray(),actual,before:before.toArray(),hip:hip.toArray(),lengths:[hip.distanceTo(knee),knee.distanceTo(before)]});
 }
 return samples;
}
function palmCenter(c,side){const wrist=c.arms[side].hand.getWorldPosition(new T.Vector3()),middle=c.fingers[side][1]?.[0];return middle?wrist.lerp(middle.getWorldPosition(new T.Vector3()),.62).toArray():wrist.toArray();}
// Coherent material profiles, no random frame-to-frame noise. The grade
// operates in linear light before the Three.js ACES/output conversion.
const LOOKS={
 archive:{key:2.4,hemi:1.12,fill:.65,rim:1.15,exposure:1.06,warm:0xffd4a2,cool:0xbacdde,fog:[8,27],grade:[1.05,1,.94],sat:.94,practical:0xffbc77},
 basement:{key:1.55,hemi:.88,fill:.78,rim:1.45,exposure:1.03,warm:0xe8d9bd,cool:0xa5c5d8,fog:[5,19],grade:[.96,1.01,1.045],sat:.82,practical:0xffc997},
 alley:{key:1.85,hemi:1.10,fill:.85,rim:1.5,exposure:1.06,warm:0xcbdce5,cool:0x8bbad8,fog:[6,24],grade:[.94,1.01,1.06],sat:.87,practical:0xffca85},
 factory:{key:2.1,hemi:1.1,fill:.67,rim:1.2,exposure:1.08,warm:0xffdfaf,cool:0xc1dbe8,fog:[9,30],grade:[1.02,1,.97],sat:.88},
 laboratory:{key:2.25,hemi:1.30,fill:.80,rim:.9,exposure:1.07,warm:0xf2f5ec,cool:0xc2e8ff,fog:[11,35],grade:[.97,1.02,1.035],sat:.92,practical:0xb6e7ff},
 school:{key:2.2,hemi:1.25,fill:.72,rim:.8,exposure:1.08,warm:0xffe3c2,cool:0xc5e3ff,fog:[10,32],grade:[1.025,1,.97],sat:.99},
 'server-room':{key:1.8,hemi:1.12,fill:.85,rim:1.4,exposure:1.08,warm:0xc8e5ff,cool:0x9adfe5,fog:[8,27],grade:[.94,1.025,1.06],sat:.90,practical:0x79daff},
 office:{key:2.1,hemi:1.25,fill:.7,rim:1,exposure:1.09,warm:0xffe7ca,cool:0xc4dbef,fog:[10,32],grade:[1.02,1,.98],sat:.98},
 garage:{key:2,hemi:1.08,fill:.78,rim:1.2,exposure:1.07,warm:0xffdab3,cool:0xb4cddb,fog:[8,25],grade:[1.025,1,.96],sat:.90},
 station:{key:2.4,hemi:1.3,fill:.65,rim:1,exposure:1.08,warm:0xffe3b9,cool:0xc6e4ff,fog:[13,40],grade:[1.02,1,.98],sat:.98},
 bridge:{key:2.65,hemi:1.3,fill:.65,rim:1.1,exposure:1.10,warm:0xffe8c3,cool:0xc9eaff,fog:[12,45],grade:[1.02,1,.98],sat:1.02},
 mountain:{key:2.8,hemi:1.4,fill:.67,rim:1.2,exposure:1.10,warm:0xffecd5,cool:0xc3e6ff,fog:[10,40],grade:[.99,1.02,1.04],sat:1.03},
 beach:{key:2.65,hemi:1.4,fill:.65,rim:1.25,exposure:1.11,warm:0xffdfa6,cool:0xc4e5ff,fog:[12,42],grade:[1.045,1,.95],sat:1.04},
 cafe:{key:2.15,hemi:1.15,fill:.7,rim:1.25,exposure:1.08,warm:0xffcc91,cool:0xd1def0,fog:[8,27],grade:[1.05,1,.94],sat:1.02,practical:0xffb96b},
 square:{key:2.5,hemi:1.3,fill:.7,rim:1.05,exposure:1.10,warm:0xffe3b9,cool:0xc2e0ff,fog:[12,38],grade:[1.025,1,.97],sat:1.01}
};
function lookFor(id,weather){
 const l={...(LOOKS[id]||LOOKS.office)};
 if(weather==='rain'||weather==='storm'){l.key*=.78;l.hemi*=1.08;l.fill*=1.14;l.warm=0xd5e6f3;l.cool=0xa1c6e1;l.grade=[.94,1.01,1.065];l.sat*=.88;l.fog=[5,20];}
 if(weather==='fog'){l.fog=[3.8,16];l.key*=.82;l.hemi*=1.10;l.sat*=.85;}
 if(weather==='sunset'){l.warm=0xffbf82;l.cool=0xa8c6f1;l.grade=[1.06,1,.94];l.rim*=1.18;}
 return l;
}
function surface(kind){
 const size=256,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d'),im=ctx.createImageData(size,size),bump=new Uint8Array(size*size);
 const hash=(a,b)=>{let q=Math.sin(a*127.1+b*311.7+17.1)*43758.5453123;return q-Math.floor(q);};
 const noise=(x,y,step)=>{const ix=Math.floor(x/step),iy=Math.floor(y/step),fx=smooth(x/step-ix),fy=smooth(y/step-iy);return mix(mix(hash(ix,iy),hash(ix+1,iy),fx),mix(hash(ix,iy+1),hash(ix+1,iy+1),fx),fy);};
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=y*size+x,n=.58*noise(x,y,32)+.28*noise(x,y,9)+.14*hash(x,y);
  let height=n,albedo=.88+.12*n;
  if(kind==='wood'){const grain=.5+.5*Math.sin(x*.19+noise(x,y,51)*5+Math.sin(y*.035)*1.7);height=.66*n+.34*grain;albedo=.80+.17*height;}
  if(kind==='fabric'){const weave=((x%4===0)||(y%4===0))?.34:.72;height=.78*weave+.22*n;albedo=.89+.09*height;}
  if(kind==='metal'){height=.40+.17*hash(x,Math.floor(y/3));albedo=.91+.08*n;}
  if(kind==='paper'){height=.48+.13*hash(x,y);albedo=.91+.08*n;}
  if(kind==='sand'){height=.42*n+.58*hash(x,y);albedo=.83+.16*height;}
  const k=i*4,c=Math.round(clamp(albedo)*255);im.data[k]=im.data[k+1]=im.data[k+2]=c;im.data[k+3]=255;bump[i]=Math.round(clamp(height)*255);
 }
 ctx.putImageData(im,0,0);const map=new T.CanvasTexture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
 const heights=new T.DataTexture(bump,size,size,T.RedFormat,T.UnsignedByteType);heights.wrapS=heights.wrapT=T.RepeatWrapping;heights.magFilter=T.LinearFilter;heights.minFilter=T.LinearFilter;heights.needsUpdate=true;
 return {map,bump:heights};
}
// Read the actual scene depth before the composer's first swap. Background
// blur is edge-aware so a far surface cannot smear over a nearer face.
const GradeShader={
 uniforms:{tDiffuse:{value:null},depthMap:{value:null},hasDepth:{value:0},nearPlane:{value:.08},farPlane:{value:90},focusDistance:{value:4},aperture:{value:.65},pixel:{value:new T.Vector2(1/720,1/1280)},tint:{value:new T.Vector3(1,1,1)},saturation:{value:1},edge:{value:.085},filmContrast:{value:1},backgroundGain:{value:1},shadowTint:{value:new T.Vector3(1,1,1)},highlightTint:{value:new T.Vector3(1,1,1)},blurScale:{value:1},filmGrain:{value:0},filmShoulder:{value:0},shadowLift:{value:0}},
 vertexShader:'varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`precision highp float;
 uniform sampler2D tDiffuse,depthMap;
 uniform float hasDepth,nearPlane,farPlane,focusDistance,aperture,saturation,edge,filmContrast,backgroundGain,blurScale,filmGrain,filmShoulder,shadowLift;
 uniform vec2 pixel;uniform vec3 tint,shadowTint,highlightTint;varying vec2 uv0;
 float distanceAt(vec2 p){float d=texture2D(depthMap,p).r;return nearPlane*farPlane/max(farPlane-d*(farPlane-nearPlane),.0001);}
 const vec2 rings[8]=vec2[8](vec2(1.,0.),vec2(.70710678,.70710678),vec2(0.,1.),vec2(-.70710678,.70710678),vec2(-1.,0.),vec2(-.70710678,-.70710678),vec2(0.,-1.),vec2(.70710678,-.70710678));
 void main(){
  vec3 c=texture2D(tDiffuse,uv0).rgb;
  float z=0.;
  if(hasDepth>.5&&(aperture>.01||backgroundGain<.999))z=distanceAt(uv0);
  if(hasDepth>.5&&aperture>.01){
   float coc=clamp(abs(z-focusDistance)/max(z,.2),0.,1.);
   float radius=smoothstep(.045,.65,coc)*aperture*5.5*blurScale;
   if(radius>.35){
    vec3 sum=c*3.;float weights=3.;
    for(int i=0;i<8;i++){
     #ifdef STUDIO_REFERENCE_GRADE
      float angle=float(i)*.78539816;vec2 direction=vec2(cos(angle),sin(angle));
     #else
      vec2 direction=rings[i];
     #endif
     vec2 q=clamp(uv0+direction*pixel*radius,vec2(.001),vec2(.999));
     float sampleZ=distanceAt(q);
     float w=1.-smoothstep(.10,.38,abs(sampleZ-z)/max(z,.3));
     sum+=texture2D(tDiffuse,q).rgb*w;weights+=w;
    }
    c=sum/weights;
   }
  }
  float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,saturation)*tint;
  if(filmContrast>1.001){float lum=max(.0001,dot(c,vec3(.2126,.7152,.0722)));float gradeL=.18*pow(lum/.18,filmContrast);c*=clamp(gradeL/lum,.72,1.24);c*=mix(shadowTint,highlightTint,smoothstep(.05,.65,lum));}
  if(hasDepth>.5&&backgroundGain<.999){float farMix=smoothstep(1.4,6.0,z-focusDistance);c*=mix(1.,backgroundGain,farMix);}
  vec2 d=(uv0-.5)*vec2(.82,1.);c*=1.-edge*smoothstep(.29,.70,length(d));
  if(filmShoulder>0.){float hi=max(0.,dot(c,vec3(.2126,.7152,.0722))-.72);c*=1./(1.+filmShoulder*hi);}
  if(shadowLift>0.){float lum=dot(c,vec3(.2126,.7152,.0722));c+=vec3(shadowLift*(1.-smoothstep(.01,.22,lum)));}
  if(filmGrain>0.){vec2 gp=floor(uv0*vec2(720.,1280.));float noise=fract(sin(dot(gp,vec2(12.9898,78.233)))*43758.5453)-.5;float lum=dot(c,vec3(.2126,.7152,.0722));c+=vec3(noise*filmGrain*(.30+.70*(1.-smoothstep(.22,.85,lum))));}
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
 }`
};
class LensGradePass extends ShaderPass{
 constructor(){super(GradeShader);this.depthActive=false;}
 setReference(enabled){const defines=this.material.defines||(this.material.defines={});if(!!defines.STUDIO_REFERENCE_GRADE===!!enabled)return;if(enabled)defines.STUDIO_REFERENCE_GRADE=1;else delete defines.STUDIO_REFERENCE_GRADE;this.material.needsUpdate=true;}
 render(renderer,write,read,delta,mask){
  const depth=read.depthTexture;this.depthActive=!!depth;
  this.uniforms.depthMap.value=depth||read.texture;this.uniforms.hasDepth.value=depth?1:0;
  super.render(renderer,write,read,delta,mask);
 }
}
// Cache only immutable lighting settings, never the shadow image or the
// animated shadow casters. Include resolution, weather and renderer mode.
function lightingKey(id,weather,height,hdr,realistic){return JSON.stringify([id,weather,height,!!hdr,!!realistic]);}
function cachedLighting(cache,key,create,limit=48){
 if(cache.has(key)){const value=cache.get(key);cache.delete(key);cache.set(key,value);return {value,hit:true};}
 const value=create();if(cache.size>=limit)cache.delete(cache.keys().next().value);cache.set(key,value);return {value,hit:false};
}
class World{
 constructor(){
  this.renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  this.canvas=this.renderer.domElement;this.renderer.setPixelRatio(1);this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.08;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;
  this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(40,9/16,.08,90);
  const pmrem=new T.PMREMGenerator(this.renderer),room=new RoomEnvironment();this.env=pmrem.fromScene(room,.045);this.scene.environment=this.env.texture;this.scene.environmentIntensity=.28;room.dispose();pmrem.dispose();this.skyProbes=new Map();this.contactMaterials=new Map();
  this.hemi=new T.HemisphereLight(0xddeaff,0x8b7561,1.25);this.scene.add(this.hemi);
  this.key=new T.DirectionalLight(0xffe6c8,2.25);this.key.castShadow=true;this.key.shadow.mapSize.set(1024,1024);Object.assign(this.key.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.1,far:22});this.key.shadow.normalBias=.035;this.key.shadow.bias=-.0002;this.key.shadow.radius=3;this.scene.add(this.key,this.key.target);
  this.fill=new T.DirectionalLight(0xc2dafa,.7);this.fill.position.set(3,3,5);this.scene.add(this.fill);
  this.rim=new T.DirectionalLight(0xd8e6ff,1.15);this.rim.position.set(2,4,-5);this.scene.add(this.rim);
  this.staticRoot=new T.Group();this.dynamicRoot=new T.Group();this.scene.add(this.staticRoot,this.dynamicRoot);
  const gl=this.renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');this.rendererName=gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
  this.sets=new Map();this.lightingCache=new Map();this.referenceLighting=false;this.fixedGroups=new Map();this.fixedGroupBuild=false;this.detailCounts=new Map();this.characters=new Map();this.materials=new Map();this.geometry=new Map();this.meshPools=new Map();this.meshCursor=new Map();this.poolLastUsed=new Map();this.frameStats={frames:0,meshAllocations:0,meshReuses:0,lastMs:0,setupMs:0,contactMs:0,renderMs:0,peakMeshes:0,actorAllocations:0,actorReuses:0,actorEvictions:0,peakRigs:0,materialSlots:0,ownedMaterials:0,fixedGroupBuilds:0,fixedGroupHits:0,fixedGroupInstances:0,lightingHits:0,lightingBuilds:0,shadowUpdates:0};this.textures=Object.fromEntries(['wood','stone','fabric','metal','paper','sand'].map(k=>[k,surface(k)]));this.shadows=true;this.usePost=true;this.quality=qualityProfile();
  const hdr=this.renderer.extensions.has('EXT_color_buffer_float')||this.renderer.extensions.has('EXT_color_buffer_half_float');this.hdr=hdr;const target=new T.WebGLRenderTarget(1,1,{type:hdr?T.HalfFloatType:T.UnsignedByteType,depthBuffer:true});target.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);target.depthTexture.minFilter=target.depthTexture.magFilter=T.NearestFilter;this.composer=new EffectComposer(this.renderer,target);this.composer.setPixelRatio(1);this.composer.addPass(new RenderPass(this.scene,this.camera));this.grade=new LensGradePass();this.composer.addPass(this.grade);this.composer.addPass(new OutputPass());
  this.practical=new T.PointLight(0xffc797,0,4,2);this.practical.position.set(1.6,1.9,-1.5);this.scene.add(this.practical);
  for(const [k,g] of [['box',new T.BoxGeometry(1,1,1)],['sphere',new T.SphereGeometry(.5,20,14)],['cylinder',new T.CylinderGeometry(.5,.5,1,20)],['cone',new T.ConeGeometry(.5,1,20)]])this.geometry.set(k,g);
 }
 skyProbe(kind){
  if(kind==='room')return this.env.texture;
  if(this.skyProbes.has(kind))return this.skyProbes.get(kind).texture;
  const cfg=probeColors(kind),scene=new T.Scene();scene.background=new T.Color().setRGB(...cfg.sky);
  const ground=new T.Mesh(new T.PlaneGeometry(35,35),new T.MeshBasicMaterial({color:new T.Color().setRGB(...cfg.ground),side:T.DoubleSide,toneMapped:false}));ground.rotation.x=-Math.PI/2;ground.position.y=-2;scene.add(ground);
  const panel=new T.Mesh(new T.PlaneGeometry(cfg.size,cfg.size),new T.MeshBasicMaterial({color:new T.Color().setRGB(...cfg.source),side:T.DoubleSide,toneMapped:false}));panel.position.copy(v(cfg.position));panel.lookAt(0,0,0);scene.add(panel);
  const pmrem=new T.PMREMGenerator(this.renderer);let target;
  try{target=pmrem.fromScene(scene,.09,.1,50);}finally{pmrem.dispose();for(const o of [ground,panel]){o.geometry.dispose();o.material.dispose();}}
  this.skyProbes.set(kind,target);return target.texture;
 }
 contactShadows(){
  if(!this.lens.realisticPilot||!this.lastLighting)return;
  if(!this.contactTexture){const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,2,32,32,31);g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(.38,'rgba(0,0,0,.65)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);this.contactTexture=new T.CanvasTexture(c);this.contactGeometry=new T.PlaneGeometry(1,1);}
  this.lastLighting.contacts=0;
  for(const c of this.characters.values()){if(!c.used||!c.realistic)continue;
   for(const side of [-1,1]){const foot=c.legs[side]?.hand;if(!foot)continue;const p=footContact(foot.getWorldPosition(new T.Vector3()).toArray(),c.footRest[side].y,this.lastLighting.contact);if(!p)continue;
    const alpha=Math.round(p.opacity*25)/25;if(alpha<=0)continue;
    let m=this.contactMaterials.get(alpha);if(!m){m=new T.MeshBasicMaterial({map:this.contactTexture,transparent:true,opacity:alpha,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});this.contactMaterials.set(alpha,m);}
    const o=this.mesh(this.contactGeometry,m);o.position.set(p.x,.013,p.z);o.rotation.set(-Math.PI/2,0,c.holder.rotation.y);o.scale.set(p.width,p.length,1);o.castShadow=false;o.receiveShadow=false;this.dynamicRoot.add(o);this.lastLighting.contacts++;
   }
  }
 }
 overlay(draw){
  if(!this.overlayCanvas){this.overlayCanvas=document.createElement('canvas');this.overlayContext=this.overlayCanvas.getContext('2d');this.overlayTexture=new T.CanvasTexture(this.overlayCanvas);this.overlayTexture.colorSpace=T.SRGBColorSpace;this.overlayScene=new T.Scene();this.overlayCamera=new T.OrthographicCamera(-1,1,1,-1,0,1);this.overlayMaterial=new T.MeshBasicMaterial({map:this.overlayTexture,transparent:true,depthTest:false,depthWrite:false,toneMapped:false});this.overlayScene.add(new T.Mesh(new T.PlaneGeometry(2,2),this.overlayMaterial));}
  if(this.overlayCanvas.width!==this.canvas.width||this.overlayCanvas.height!==this.canvas.height){this.overlayCanvas.width=this.canvas.width;this.overlayCanvas.height=this.canvas.height;this.overlayTexture.needsUpdate=true;}
  const ctx=this.overlayContext;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,this.overlayCanvas.width,this.overlayCanvas.height);draw(ctx,this.overlayCanvas);this.overlayTexture.needsUpdate=true;
  const clear=this.renderer.autoClear;this.renderer.autoClear=false;this.renderer.clearDepth();this.renderer.render(this.overlayScene,this.overlayCamera);this.renderer.autoClear=clear;
 }
 start(w,h,eye,target,sky,key,fov,light,lens){
  if(this.renderer.getContext().isContextLost())throw Error('WebGL context lost');
  this.frameStart=globalThis.performance.now();this.meshCursor.clear();this.lastGait=null;this.lastContacts=[];this.lastAction=null;this.lastAmbient=null;this.lastPhysical=null;this.frameStats.fixedGroupInstances=0;
  this.lens=lens||{};this.quality=qualityProfile({requested:this.lens.qualityProfile,renderer:this.rendererName,width:w,deviceMemory:globalThis.navigator?.deviceMemory,offline:this.lens.offlineExport===true});const rw=this.quality.renderWidth,rh=Math.round(rw*h/w);
  if(this.canvas.width!==rw||this.canvas.height!==rh){this.renderer.setSize(rw,rh,false);this.composer.setSize(rw,rh);}
  const aspect=w/h,angle=fov*180/Math.PI;if(this.camera.aspect!==aspect||this.camera.fov!==angle){this.camera.aspect=aspect;this.camera.fov=angle;this.camera.updateProjectionMatrix();}this.camera.position.copy(v(eye));this.camera.lookAt(v(target));this.camera.updateMatrixWorld(true);
  setClock.value=Number.isFinite(this.lens.timelineSeconds)?this.lens.timelineSeconds:0;const shadowSize=this.lens.diagnostic?Math.min(512,this.quality.shadowSize):this.quality.shadowSize;if(this.key.shadow.mapSize.x!==shadowSize){this.key.shadow.map?.dispose();this.key.shadow.map=null;this.key.shadow.mapSize.set(shadowSize,shadowSize);}this.renderer.shadowMap.enabled=this.quality.shadows;this.renderer.shadowMap.autoUpdate=this.quality.shadows&&this.frameStats.frames%this.quality.shadowEvery===0;if(this.renderer.shadowMap.autoUpdate)this.frameStats.shadowUpdates++;this.grade.uniforms.pixel.value.set(1/rw,1/rh);this.grade.uniforms.nearPlane.value=this.camera.near;this.grade.uniforms.farPlane.value=this.camera.far;this.grade.uniforms.aperture.value=this.lens.aperture??.55;this.focusAt(this.lens.focus||target);
  if(!this.scene.background?.isColor)this.scene.background=new T.Color(sky);else this.scene.background.set(sky);if(!this.scene.fog)this.scene.fog=new T.Fog(sky,10,35);else{this.scene.fog.color.set(sky);this.scene.fog.near=10;this.scene.fog.far=35;}this.weather=light?.weather||'clear';this.key.position.copy(v(target).add(v(key).normalize().multiplyScalar(8)));this.key.target.position.copy(v(target));this.key.color.setRGB(...(light?.warm||[1,1,1]));this.hemi.color.setRGB(...(light?.fill||[1,1,1]));this.dynamicRoot.clear();this.dest=this.dynamicRoot;this.ordinal=0;
  for(const c of this.characters.values())c.used=false;
 }
 focusAt(point){const depth=-v(point).applyMatrix4(this.camera.matrixWorldInverse).z;this.grade.uniforms.focusDistance.value=clamp(depth,this.camera.near,this.camera.far);}
 geom(type){
  if(!this.geometry.has(type)&&type==='forest-floor')this.geometry.set(type,forestFloor(T));
  if(!this.geometry.has(type)&&type==='conifer-tier')this.geometry.set(type,coniferTier(T));
  if(!this.geometry.has(type)){const data=window.Motion3D.geometry(type),g=new T.BufferGeometry(),pos=[],norm=[];for(let i=0;i<data.length;i+=6){pos.push(data[i],data[i+1],data[i+2]);norm.push(data[i+3],data[i+4],data[i+5]);}g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));const uv=[];for(let i=0;i<pos.length;i+=3)uv.push(pos[i]+.5,pos[i+2]+.5);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));this.geometry.set(type,g);}
  return this.geometry.get(type);
 }
 mat(col,type,unlit=0,surfaceKind=null){
  const key=col+'|'+type+'|'+unlit+'|'+(surfaceKind||'');if(this.materials.has(key))return this.materials.get(key);
  const wood=/^#(?:76|95|a3|65|9b|a5|8d|b4|80|83|ad|96|b7)/.test(col),metal=['#435c60','#465d66','#374c55','#536a73','#52636a'].includes(col);
  const wet=col==='#394f56';const m=new T.MeshStandardMaterial({color:col,roughness:wet?.20:metal?.43:.86,metalness:wet?.18:metal?.48:0,envMapIntensity:wet?.6:metal?.43:.24});
  if(type==='forest-floor'||type==='conifer-tier')m.vertexColors=true;
  if(type==='conifer-tier')m.side=T.DoubleSide;
  if(unlit){m.emissive.set(col);m.emissiveIntensity=.8;}
  if(type==='box'||type==='ridge'||type==='rock'){const tex=this.textures[metal?'metal':wood?'wood':'stone'];m.map=tex.map;m.bumpMap=tex.bump;m.bumpScale=metal?.0025:wood?.0045:.008;}
  if(surfaceKind)applySetMaterial(m,surfaceKind);this.materials.set(key,m);return m;
 }
 // Reuse temporary primitive meshes across frames. Static objects never
 // enter the pool; cached GLB instancing retains independent transforms.
 mesh(geometry,material){
  if(this.dest!==this.dynamicRoot)return new T.Mesh(geometry,material);
  const key=geometry.uuid+'|'+(Array.isArray(material)?material.map(x=>x.uuid).join(','):material.uuid),i=this.meshCursor.get(key)||0;
  let pool=this.meshPools.get(key);if(!pool){pool=[];this.meshPools.set(key,pool);}
  let o=pool[i];if(!o){o=new T.Mesh(geometry,material);pool.push(o);this.frameStats.meshAllocations++;}else this.frameStats.meshReuses++;
  this.meshCursor.set(key,i+1);this.poolLastUsed.set(key,this.frameStats.frames);o.matrixAutoUpdate=true;o.position.set(0,0,0);o.quaternion.identity();o.scale.set(1,1,1);o.visible=true;o.castShadow=true;o.receiveShadow=true;return o;
 }
 draw(type,p,s,col,yaw=0,basis=null,unlit=0){
  const kind=this.lens?.realisticPilot&&this.dest!==this.dynamicRoot&&!this.fixedGroupBuild?setSurface(this.location,p,s,type):null;const o=this.mesh(this.geom(type),this.mat(col,type,unlit,kind));o.position.copy(v(p));o.scale.copy(v(s));if(basis){const b=new T.Matrix4().makeBasis(...basis.map(v));o.quaternion.setFromRotationMatrix(b);}else o.rotation.y=yaw;
  o.castShadow=type!=='forest-floor'&&(type!=='sphere'||s[1]>.025);o.receiveShadow=true;this.dest.add(o);
 }
 box(p,s,c,y=0){this.draw('box',p,s,c,y);}
 ball(p,s,c,y=0){this.draw('sphere',p,s,c,y);}
 rod(a,b,width,c,shape='cylinder'){const d=v(b).sub(v(a)),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize()),o=this.mesh(this.geom(shape),this.mat(c,shape));o.position.copy(v(a).addScaledVector(d,.5));o.scale.set(width,d.length(),width);o.quaternion.copy(q);o.castShadow=o.receiveShadow=true;this.dest.add(o);}
 // Real GLB prop with normalized dimensions and a grounded pivot.
 prop(id,p,size,yaw=0){
  const a=propCache.get(id);if(!a)throw Error('Missing scenery '+id);
  const scale=Array.isArray(size)?v(size).divide(a.size):new T.Vector3().setScalar(size/a.size.y);
  const center=a.box.getCenter(new T.Vector3());center.y=a.box.min.y;
  const anchor=new T.Matrix4().compose(v(p),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw),scale);
  const offset=new T.Matrix4().makeTranslation(-center.x,-center.y,-center.z);anchor.multiply(offset);
  a.root.traverse(o=>{if(!o.isMesh||!o.visible)return;const mesh=this.mesh(o.geometry,o.material);mesh.matrixAutoUpdate=false;mesh.matrix.multiplyMatrices(anchor,o.matrixWorld);mesh.matrix.decompose(mesh.position,mesh.quaternion,mesh.scale);mesh.castShadow=true;mesh.receiveShadow=true;this.dest.add(mesh);});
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
 instanceGroup(g){
const groups=new Map();for(const o of g.children){if(o.matrixAutoUpdate)o.updateMatrix();const k=o.geometry.uuid+'|'+(Array.isArray(o.material)?o.material.map(m=>m.uuid).join(','):o.material.uuid)+'|'+o.castShadow;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(o);}
   const batch=new T.Group();for(const list of groups.values()){const first=list[0],inst=new T.InstancedMesh(first.geometry,first.material,list.length);for(let i=0;i<list.length;i++)inst.setMatrixAt(i,list[i].matrix);inst.instanceMatrix.needsUpdate=true;inst.matrixAutoUpdate=false;inst.updateMatrix();inst.castShadow=first.castShadow;inst.receiveShadow=true;batch.add(inst);}

  return batch;
 }
 fixedGroup(key,build){
  // Furniture is static within this scene, but must disappear on other shots.
  // Keep original dynamic-object material choices and exact transforms.
  let batch=this.fixedGroups.get(key);
  if(batch){this.fixedGroups.delete(key);this.fixedGroups.set(key,batch);this.frameStats.fixedGroupHits++;}
  else{
   const original=this.dest,g=new T.Group();this.dest=g;this.fixedGroupBuild=true;
   try{build();batch=this.instanceGroup(g);}finally{this.dest=original;this.fixedGroupBuild=false;}
   if(this.fixedGroups.size>=3){const oldest=this.fixedGroups.keys().next().value;this.fixedGroups.get(oldest).traverse(o=>{if(o.isInstancedMesh)o.dispose();});this.fixedGroups.delete(oldest);}
   this.fixedGroups.set(key,batch);this.frameStats.fixedGroupBuilds++;
  }
  this.frameStats.fixedGroupInstances=batch.children.reduce((n,o)=>n+o.count,0);this.dynamicRoot.add(batch);
 }
 shadowExtent(n){const camera=this.key.shadow.camera;if(camera.left!==-n||camera.right!==n||camera.top!==n||camera.bottom!==-n){Object.assign(camera,{left:-n,right:n,top:n,bottom:-n});camera.updateProjectionMatrix();}}
 lightingFor(id){const create=()=>({look:lookFor(id,this.weather),drama:dramaticLighting(id,this.weather),cinema:this.lens.realisticPilot?cinemaLighting(id,this.weather):null,finish:this.lens.realisticPilot?filmFinish(id,this.weather,this.canvas.height,this.hdr):null,reflection:this.lens.realisticPilot?reflectionProfile(id,this.weather):null});if(this.referenceLighting)return create();const key=lightingKey(id,this.weather,this.canvas.height,this.hdr,this.lens.realisticPilot);const result=cachedLighting(this.lightingCache,key,create);this.frameStats[result.hit?'lightingHits':'lightingBuilds']++;return result.value;}
 staticSet(id,build){
  this.location=id;setWetness.value=0;this.lastLighting=null;this.scene.environment=this.env.texture;this.key.shadow.normalBias=.035;const era=this.lens.realisticPilot?this.lens.era||'default':'default';const setKey=id+(this.lens.realisticPilot?'|metric|'+era:'');this.lastSetKey=setKey;const profile=this.lightingFor(id),{look,drama}=profile;this.key.intensity=look.key*drama.key;this.hemi.intensity=look.hemi*drama.hemi;this.fill.intensity=look.fill*drama.fill;this.rim.intensity=look.rim*drama.rim;this.scene.environmentIntensity=drama.env;this.key.position.copy(v(drama.keyPos));this.key.target.position.set(0,1.05,-.3);this.fill.position.copy(v(drama.fillPos));this.rim.position.copy(v(drama.rimPos));this.practical.position.copy(v(drama.practicalPos));this.key.color.set(look.warm);this.fill.color.set(look.cool);this.rim.color.set(look.cool);this.renderer.toneMappingExposure=look.exposure;this.scene.fog.near=look.fog[0];this.scene.fog.far=look.fog[1];this.grade.uniforms.tint.value.set(...look.grade);this.grade.uniforms.saturation.value=look.sat;this.practical.intensity=look.practical?drama.practical:0;this.practical.color.set(look.practical||0xffffff);
  const g=this.grade.uniforms;g.filmContrast.value=1;g.backgroundGain.value=1;g.edge.value=.085;g.shadowTint.value.set(1,1,1);g.highlightTint.value.set(1,1,1);g.blurScale.value=1;g.filmGrain.value=0;g.filmShoulder.value=0;g.shadowLift.value=0;
  if(this.lens.realisticPilot){const p=profile.cinema,f=profile.finish;g.blurScale.value=f.blurScale;g.filmGrain.value=f.grain;g.filmShoulder.value=f.shoulder;g.shadowLift.value=f.shadowLift;g.aperture.value*=f.weather;this.key.intensity*=p.key;this.hemi.intensity*=p.hemi;this.fill.intensity*=p.fill;this.rim.intensity*=p.rim;this.scene.environmentIntensity*=p.env;this.renderer.toneMappingExposure*=p.exposure;this.key.position.copy(v(p.keyPos));this.rim.position.copy(v(p.rimPos));g.filmContrast.value=p.contrast;g.backgroundGain.value=p.background;g.edge.value=p.edge;g.shadowTint.value.set(...p.shadow);g.highlightTint.value.set(...p.highlight);const r=profile.reflection;this.lastLighting={...r,contacts:0};this.scene.environment=this.skyProbe(r.probe);this.scene.environmentIntensity*=r.environment;setWetness.value=r.wetness;this.key.shadow.normalBias=r.shadowBias;this.shadowExtent(r.shadowExtent);}else this.shadowExtent(5);
  for(const env of geminiEnvironments.values())env.group.visible=env.id===id;
  if(id==='cozy-apartment'){
   let env=geminiEnvironments.get(id);if(!env){env=mountStudioEnvironment(this.scene,T,id,{isSoftwareGl:this.quality?.softwareRenderer,maxAnisotropy:2});geminiEnvironments.set(id,env);}
   env.group.visible=true;applyStudioLighting(T,this.scene,{sun:this.key,hemi:this.hemi,fill:this.fill,interiorLamp:this.practical},env.materials,'clear',{isIndoor:true});this.renderer.toneMappingExposure=1.02;if(this.lens.humanV2){g.filmGrain.value=0;g.edge.value=.025;g.blurScale.value=.40;g.aperture.value*=.55;this.key.intensity*=.88;this.fill.intensity*=1.18;this.rim.intensity*=.65;}this.lastDetailCount=env.stats?.objects||env.group.children.length;this.staticRoot.clear();return;
  }
  if(!this.sets.has(setKey)){const g=new T.Group();this.dest=g;const architectural=this.lens.realisticPilot&&(buildArchitecture(this,id,era)||buildOutdoor(this,id));if(!architectural){build();this.dress(id);const details=sceneDressing(id);for(const x of details.models)this.prop(x.name,x.p,x.size,x.yaw);for(const x of details.shapes)this.draw(x.type,x.p,x.size,x.color,x.yaw);}this.detailCounts.set(setKey,architectural?drawArchitecturalDetails(this,id,era):0);this.dest=this.dynamicRoot;
   // Merge repeated static primitives into instanced batches by geometry/material.
   const batch=this.instanceGroup(g);
   if(this.sets.size>=4){const k=this.sets.keys().next().value;this.sets.get(k).traverse(o=>{if(o.isInstancedMesh)o.dispose();});this.sets.delete(k);this.detailCounts.delete(k);}
   this.sets.set(setKey,batch);
  }else{const g=this.sets.get(setKey);this.sets.delete(setKey);this.sets.set(setKey,g);}
  this.lastDetailCount=this.detailCounts.get(setKey)||0;const stage=this.sets.get(setKey);if(this.staticRoot.children[0]!==stage){this.staticRoot.clear();this.staticRoot.add(stage);}
 }
 actor(args){
  const {x=0,z=0,yaw=0,variant=0,pose='idle',t=0,p=.5,target=null,targets=null,prop=null,seated=false,contactSide=1,distance=0,interaction=null,emotion='neutral',gaze=null,speaking=false,speechOpen=null,castId=null,contactGrip=null,contactDirection=null,geminiPose=null}=args;
  const appearance=this.lens.realisticPilot&&!this.lens.humanV2?periodWardrobe(variant,this.location,this.lens.era||'default',castId):null,id=this.lens.humanV2?'human-v2/'+humanV2Identity(variant,castId):appearance?'pilot/'+appearance.id:choose(this.location,variant,pose),wardrobe=appearance?.wardrobe||'original',key=id+'|'+variant+'|'+wardrobe+'|'+(appearance?.family||'')+'|'+(appearance?.era||'')+'|'+(appearance?.role||'')+'|'+(appearance?.hat||'')+'|'+(appearance?.neck||'')+'|'+this.ordinal++;
  let c=this.characters.get(key);if(!c){c=makeCharacter(id,variant,wardrobe,appearance);this.characters.set(key,c);this.frameStats.actorAllocations++;}else this.frameStats.actorReuses++;c.lastUsed=this.frameStats.frames;c.used=true;this.dynamicRoot.add(c.holder);
  c.holder.position.set(x,0,z);c.holder.rotation.y=yaw;animate(c,pose,t,p,distance,speaking,emotion);if(c.realistic)normalizeRootMotion(c,x,z,yaw);
  const profile=performance(pose,t,p,seated,variant,c.realistic);if(geminiPose?.rightHand>0){profile.hands[1]=[.38,1.30+.40*geminiPose.rightHand,.18];profile.grips[1]='relaxed';}if(c.head)c.head.rotation.setFromQuaternion(c.head.quaternion),c.head.rotateX(profile.head[0]+(geminiPose?.headPitch||0)),c.head.rotateY(profile.head[1]),c.head.rotateZ(profile.head[2]);if(c.chest){c.chest.rotateX(profile.torso[0]);c.chest.rotateY(profile.torso[1]+(geminiPose?.shoulderYaw||0));c.chest.rotateZ(profile.torso[2]);}const beat=emotionalBeat(emotion,t,p,variant,speaking);if(geminiPose?.blink>0)beat.blink=Math.max(beat.blink||0,geminiPose.blink);
  if(speaking&&Number.isFinite(speechOpen))beat.mouth=clamp(speechOpen)*.58;
  express(c,beat,gaze,emotion,t,variant);c.holder.updateMatrixWorld(true);if(c.eyeParts?.length&&c.head){const local=gaze?c.head.worldToLocal(v(gaze)):new T.Vector3(0,0,1),depth=Math.max(.25,Math.abs(local.z)),dx=clamp(local.x/depth,-.4,.4)*.004,dy=clamp(local.y/depth-.38,-.25,.25)*.004,blink=clamp(beat.blink||0);for(const e of c.eyeParts){e.node.position.copy(e.position);e.node.position.x+=dx;e.node.position.y+=dy;e.node.scale.copy(e.scale);e.node.scale.y*=1-.94*blink;e.node.visible=blink<.96;}c.holder.updateMatrixWorld(true);}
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
  if(c.realistic&&this.lens.gaitExperiment&&!seated&&['walk','march','sneak','run'].includes(pose)){const body=locomotionBody(distance,pose);if(pose==='run'||pose==='march'||pose==='sneak'){for(const side of [-1,1]){profile.hands[side]=body.hands[side];profile.grips[side]=pose==='run'?'grasp':'relaxed';}if(c.chest){c.chest.rotateX(body.lean);c.chest.rotateY(body.twist);c.holder.updateMatrixWorld(true);}}this.lastGait=groundWalk(c,x,z,yaw,distance,pose);}
  const physical=c.realistic&&!seated?physicalBeat(pose,p,c.hipRest.y):null;if(physical){this.lastPhysical=groundPhysical(c,x,z,yaw,physical);for(const side of [-1,1]){profile.hands[side]=physical.hands[side];profile.grips[side]=physical.grip;}}
  const worldPoint=local=>{const q=v(profilePoint(local,c.armAxis)).applyAxisAngle(new T.Vector3(0,1,0),yaw);return [x+q.x,q.y,z+q.z];};const actionTargets={};
  for(const side of [-1,1]){
   const explicit=targets?.[side]||(side===contactSide?target:null);
   const dest=explicit||(profile.hands[side]?worldPoint(profile.hands[side]):null);
   const grip=explicit&&contactGrip?contactGrip:interaction==='high-five'?'open':interaction==='handshake'?'grasp':profile.grips[side]||'relaxed';
   if(dest){
    // Reach the wrist behind the desired palm contact, not the contact itself.
    if(c.realistic&&explicit&&contactDirection){const error=reachPalm(c,side,dest,grip,contactDirection);this.lastContacts.push({side,error,target:dest,actual:palmCenter(c,side),id:c.id});continue;}
    const direction=c.realistic&&!explicit?handDirection(pose,side,c.armAxis):null;
    const toward=direction?v(direction).applyAxisAngle(new T.Vector3(0,1,0),yaw).normalize():explicit&&interaction?new T.Vector3(-side*Math.cos(yaw),.05,side*Math.sin(yaw)):new T.Vector3(Math.sin(yaw),grip==='book'?.13:0,Math.cos(yaw));
    const wristGoal=v(dest).addScaledVector(toward,-.035),lateral=side*(!explicit?c.armAxis:1);
    if(!explicit)actionTargets[side]=dest;
    reach(c.arms[side],wristGoal.toArray(),[lateral*Math.cos(yaw),-.8,-lateral*Math.sin(yaw)]);
    gripHand(c,side,grip,toward.toArray());
   }
  }
  const hands={};for(const side of [-1,1])hands[side]=palmCenter(c,side);
  const at=hands[1].map((a,i)=>(a+hands[-1][i])*.5),kind=prop==='sample'?'sample':prop==='envelope'?'letter':profile.object?.kind;
  // Objects follow the palm centres; do not spawn a sample in a generic inspection scene.
  if(kind==='sample'&&prop==='sample'){const h=hands[1];this.draw('cylinder',[h[0],h[1]+.035,h[2]],[.045,.17,.045],'#68aaa4');this.draw('cylinder',[h[0],h[1]+.126,h[2]],[.051,.025,.051],'#435c60');}
  if(kind==='letter'){const h=prop==='envelope'?hands[contactSide]:at;this.box([h[0],h[1]+.045,h[2]+.025],[.24,.14,.012],'#dfcfad',yaw);this.box([h[0],h[1]+.06,h[2]+.033],[.19,.006,.005],'#a99573',yaw);}
  if(kind==='book'){this.box([at[0],at[1]+.035,at[2]+.022],[.29,.19,.035],'#735849',yaw);this.box([at[0],at[1]+.035,at[2]+.046],[.27,.17,.018],'#e9dcbc',yaw);}
  if(kind==='pen'){const h=hands[1];this.rod([h[0],h[1]+.05,h[2]],[h[0]+.025,h[1]-.055,h[2]+.035],.012,'#314c60');}
  if(kind==='camera'){this.box([at[0],at[1]+.025,at[2]],[.20,.12,.10],'#283b46',yaw);this.rod([at[0],at[1]+.025,at[2]],[at[0]+Math.sin(yaw)*.105,at[1]+.025,at[2]+Math.cos(yaw)*.105],.095,'#465d66');}
  if(kind==='box'){
   const off=[Math.sin(yaw)*.03,.025,Math.cos(yaw)*.03];
   const center=at.map((v,i)=>v+off[i]);
   if(physical&&pose==='lift'){
    const ground=[x+Math.sin(yaw)*.36,.12,z+Math.cos(yaw)*.36],hold=physical.holding;
    for(let i=0;i<3;i++)center[i]=mix(ground[i],center[i],hold);
    center[1]=Math.max(.115,center[1]);
   }
   this.box(center,[.34,.22,.23],'#96774e',yaw);
  }
  if(kind==='cup'){const h=hands[1];this.prop('cup-coffee',[h[0]+Math.sin(yaw)*.045,h[1]-.042,h[2]+Math.cos(yaw)*.045],.105,yaw);}
  if(kind==='notebook'){const h=hands[-1];this.box([h[0],h[1]+.022,h[2]],[.23,.026,.30],'#ded6c1',yaw);this.box([h[0],h[1]+.008,h[2]],[.245,.015,.31],'#5a676d',yaw);const k=hands[1];this.rod([k[0],k[1]+.045,k[2]],[k[0]+Math.sin(yaw)*.04,k[1]-.055,k[2]+Math.cos(yaw)*.04],.009,'#34434a');}
  if(kind==='meal'){const h=hands[-1];this.draw('cylinder',[h[0],h[1]+.025,h[2]],[.23,.022,.23],'#e6dfcd');this.ball([h[0],h[1]+.055,h[2]],[.15,.052,.14],'#af8756');const k=hands[1];this.rod([k[0],k[1],k[2]],[k[0]+Math.sin(yaw)*.12,k[1]+.025,k[2]+Math.cos(yaw)*.12],.012,'#74828a');}
  if(kind==='shovel'){const h=v(hands[-1]),l=v(hands[1]),d=l.clone().sub(h);if(d.lengthSq()>1e-6){d.normalize();const end=l.clone().addScaledVector(d,.52);end.y=Math.max(.08,end.y);this.rod(h.clone().addScaledVector(d,-.15).toArray(),end.toArray(),.032,'#8a7250');this.box([end.x,Math.max(.09,end.y-.08),end.z],[.23,.19,.045],'#65757a',yaw);}}
  if(kind==='phone'){const h=hands[profile.object.anchor],forward=[Math.sin(yaw),0,Math.cos(yaw)],o=[h[0]+forward[0]*.024,h[1]+.045,h[2]+forward[2]*.024];this.box(o,[.071,.145,.012],'#242c32',yaw);this.box([o[0]+forward[0]*.008,o[1],o[2]+forward[2]*.008],[.060,.125,.005],'#627f89',yaw);}
  if(kind==='hammer'){const h=hands[1];this.rod([h[0],h[1]-.065,h[2]],[h[0],h[1]+.18,h[2]],.034,'#806447');this.box([h[0],h[1]+.18,h[2]],[.18,.06,.055],'#465d66',yaw);}
  if(kind==='broom'){const h=hands[-1],l=hands[1],d=v(l).sub(v(h));if(d.lengthSq()>1e-6){d.normalize();const end=v(l).addScaledVector(d,.66);end.y=Math.max(.10,end.y);const top=v(h).addScaledVector(d,-.19);this.rod(top.toArray(),end.toArray(),.031,'#846646');this.box([end.x,Math.max(.055,end.y-.05),end.z],[.31,.09,.13],'#a18b55',yaw);}}
  if(c.realistic){const accessories=this.actorAccessories(c);this.lastAction={pose,variant,armAxis:c.armAxis,targets:profile.hands,worldTargets:actionTargets,actual:hands,kind:kind||null,accessories};}
  return {hands};
 }
 actorAccessories(c){
  const a=c.appearance;if(!a)return [];
  const result=[];
  const draw=(style,bone,rest,anchor)=>{
   if(!style||!bone||!rest)return;
   bone.updateWorldMatrix(true,false);const p=bone.getWorldPosition(new T.Vector3()),q=bone.getWorldQuaternion(new T.Quaternion()).multiply(rest.q.clone().invert()),basis=[[1,0,0],[0,1,0],[0,0,1]].map(x=>v(x).applyQuaternion(q).toArray());
   const scale=a.height/1.73;
   for(const part of accessoryParts(style,a.variant)){const pos=v(anchor).add(v(part.offset).multiplyScalar(scale)).sub(rest.p).applyQuaternion(q).add(p);this.draw(part.shape,pos.toArray(),part.size.map(x=>x*scale),part.color,0,basis);}
   result.push(style);
  };
  if(c.headRest)draw(a.hat,c.head,c.headRest,[c.headRest.p.x,a.height,c.headRest.p.z]);
  if(c.chestRest)draw(a.neck,c.chest,c.chestRest,[c.chestRest.p.x,c.chestRest.p.y+.13,c.chestRest.p.z+.105]);
  return result;
 }
 ambient(id,t,weather,allowPeople,seed){
  const plan=ambientPlan(id,t,weather,allowPeople,seed);
  drawAmbient(this,plan);
  const savedAction=this.lastAction,savedGait=this.lastGait,savedPhysical=this.lastPhysical,savedContacts=this.lastContacts.slice();
  for(const a of plan.people)this.actor(a);
  this.lastAction=savedAction;this.lastGait=savedGait;this.lastPhysical=savedPhysical;this.lastContacts=savedContacts;
  this.lastAmbient={people:plan.people.map(a=>({x:a.x,z:a.z,variant:a.variant})),vehicles:plan.vehicles,grass:plan.grass.length};
 }
 releaseExportBuffers(width=432,height=768){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<16||height<16)return;
  if(this.canvas.width!==width||this.canvas.height!==height){this.renderer.setSize(width,height,false);this.composer.setSize(width,height);}
  this.dynamicRoot.clear();this.meshPools.clear();this.meshCursor.clear();this.poolLastUsed.clear();
  if(mobileBudget()){for(const c of this.characters.values())c.used=false;this.trimCharacters(4);for(const g of this.fixedGroups.values())g.traverse(o=>{if(o.isInstancedMesh)o.dispose();});this.fixedGroups.clear();}
 }
 trimCharacters(limit){for(const key of evictionKeys(this.characters,limit)){disposeCharacter(this.characters.get(key));this.characters.delete(key);this.frameStats.actorEvictions++;}}
 finish(){
  this.frameStats.peakRigs=Math.max(this.frameStats.peakRigs,this.characters.size);
  this.trimCharacters(mobileBudget()?10:16);
  this.frameStats.materialSlots=0;this.frameStats.ownedMaterials=0;for(const c of this.characters.values()){this.frameStats.materialSlots+=c.materialSlots;this.frameStats.ownedMaterials+=c.ownedMaterials.size;}
  if(this.frameStats.frames%120===0)for(const [key,pool] of this.meshPools){if(!this.meshCursor.has(key)&&this.frameStats.frames-(this.poolLastUsed.get(key)||0)>120){this.meshPools.delete(key);this.poolLastUsed.delete(key);}else if(pool.length>(this.meshCursor.get(key)||0)+16&&this.meshCursor.has(key))pool.length=this.meshCursor.get(key)+8;}
  const contactStart=globalThis.performance.now();this.contactShadows();const renderStart=globalThis.performance.now();this.frameStats.setupMs+=contactStart-this.frameStart;this.frameStats.contactMs+=renderStart-contactStart;
  if(this.quality.postprocessing){this.composer.render(0);this.lensMode=this.grade.depthActive?'three-depth-aware':'three-grade-only';}else{this.renderer.render(this.scene,this.camera);this.lensMode='three-aces-direct';}
  const ended=globalThis.performance.now();this.frameStats.renderMs+=ended-renderStart;this.frameStats.frames++;this.frameStats.lastMs=ended-this.frameStart;let count=0;for(const pool of this.meshPools.values())count+=pool.length;this.frameStats.peakMeshes=Math.max(this.frameStats.peakMeshes,count);
 }
 profileSnapshot(){const info=this.renderer.info;return {renderer:this.rendererName,quality:{...this.quality},lensMode:this.lensMode,frames:this.frameStats.frames,setupMs:this.frameStats.setupMs,contactMs:this.frameStats.contactMs,renderMs:this.frameStats.renderMs,shadowUpdates:this.frameStats.shadowUpdates,drawCalls:info.render.calls,triangles:info.render.triangles,geometries:info.memory.geometries,textures:info.memory.textures,rigs:this.characters.size,materials:this.frameStats.materialSlots,ownedMaterials:this.frameStats.ownedMaterials,peakMeshes:this.frameStats.peakMeshes};}
}
window.StudioAsset3D={version:15,setReferenceIK(enabled){referenceIK=!!enabled;},get photoMaterials(){return [...photoMaterials.keys()];},realisticAppearance,castDialogue,humanV2Identity,humanV2Ids,lookFor,narrativeMood,contactBeat,prepare,prepareRealistic,realisticReadyFor,realisticLoadState,prepareHumanV2,humanV2ReadyFor,humanV2LoadState,get ready(){return sceneryReady&&outfitsReady;},get realisticBaseReady(){return sceneryReady;},get realisticReady(){return lastRealisticRequest.length>0&&realisticReadyFor(lastRealisticRequest);},get humanV2Ready(){return lastHumanV2Request.length>0&&humanV2ReadyFor(lastHumanV2Request);},world(){if(!sceneryReady)throw Error('3D scenery is still loading');return world||(world=new World());},humanV2PilotWorld(){return world||(world=new World());},outfits,roles,choose};
export {prepare};

