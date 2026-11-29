import assert from 'node:assert/strict';
import * as T from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {readFile} from 'node:fs/promises';
import {chooseAraCamera,cameraSubjects,cameraConstraints} from '../vendor/ara-pilot/runtime/camera-v17.mjs';
import {loadAraEnvironment} from '../vendor/ara-pilot/runtime/environment-v13.mjs';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const base='vendor/ara-pilot/pilot/',json=async p=>JSON.parse(await readFile(p,'utf8'));
const c=await json(base+'cast/catalog.json'),e=await json(base+'environments-v13/catalog.json'),loader=new GLTFLoader();
const load=async p=>{const b=await readFile(p);return loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');};
const models=new Map();
for(const id of ['athletic-man','businesswoman','the-doctor','the-corporate-high-flier','the-chef','the-nurse']){
 const row=c.characters.find(a=>a.id===id);assert.ok(row);
 models.set(id,(await load(base+(id==='athletic-man'||id==='businesswoman'?'':'cast/')+id+'-lod1.glb')).scene);
}
let total=0,accepted=0,unaccepted=0;
for(const row of e.environments){
 const d=base+'environments-v13';const env=await loadAraEnvironment(T,{loadAsync:load},d,row.id,{fetchJson:json,textureLoader:{loadAsync:async p=>{await readFile(p);return new T.Texture();}}});
 const {bounds,obstacles}=cameraConstraints(T,env);
 if(env.manifest.indoor){assert.ok(bounds);assert.ok(env.group.getObjectByName('wall_front'));assert.ok(env.group.getObjectByName('ceiling'));}
 for(const ids of [['athletic-man','businesswoman'],['the-doctor','the-nurse'],['the-corporate-high-flier','the-chef']]){
  const actors=ids.map((id,i)=>{const root=models.get(id),slot=env.manifest.characterSlots[i];root.position.fromArray(slot.position);root.rotation.y=slot.facingYawRad;return {root};});
  for(const yaw of [0,Math.PI]){actors.forEach((a,i)=>a.root.rotation.y=env.manifest.characterSlots[i].facingYawRad+yaw);
   const subjects=cameraSubjects(T,actors);
   for(const mode of ['wide','medium','portrait']){const shot=chooseAraCamera(subjects,mode,0,9/16,bounds,obstacles);
    assert.ok([...shot.position,...shot.target,shot.fov,shot.extent,shot.face].every(Number.isFinite));assert.deepEqual(chooseAraCamera(subjects,mode,0,9/16,bounds,obstacles),shot);
    if(bounds)assert.ok(shot.position.every((x,i)=>x>=bounds.min[i]+.16&&x<=bounds.max[i]-.16));
    if(shot.accepted){assert.ok(shot.face>=.36&&shot.extent<=.90&&shot.blocked===0);accepted++;}else unaccepted++;total++;
   }
  }
 }
}
assert.equal(total,270);console.log('V17 actual rig geometry camera checks',JSON.stringify({total,accepted,unaccepted,visual:'NOT TESTED'}));
