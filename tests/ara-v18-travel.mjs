import assert from 'node:assert/strict';
import * as T from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {readFile} from 'node:fs/promises';
import {araTravelSpeed,planAraTravel,sampleAraTravel,createAraTravel,travelGeometry} from '../vendor/ara-pilot/runtime/travel-v18.mjs';
import {loadAraEnvironment} from '../vendor/ara-pilot/runtime/environment-v13.mjs';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const dir='vendor/ara-pilot/pilot/',base=dir+'environments-v13',json=async p=>JSON.parse(await readFile(p,'utf8'));
const c=await json(base+'/catalog.json'),motion=await json(dir+'motion-v12/catalog.json');
assert.equal(motion.clips.filter(m=>araTravelSpeed(m.id)>0).length,17);
const loader=new GLTFLoader(),load=async p=>{const b=await readFile(p);return loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');};
const models=new Map();
for(const id of ['athletic-man','businesswoman','the-doctor','the-nurse'])models.set(id,(await load(dir+(['athletic-man','businesswoman'].includes(id)?'':'cast/')+id+'-lod1.glb')).scene);
let frames=0,moving=0,blocked=0;
for(const e of c.environments){
 const env=await loadAraEnvironment(T,{loadAsync:load},base,e.id,{fetchJson:json,textureLoader:{loadAsync:async p=>{await readFile(p);return new T.Texture();}}});
 const geo=travelGeometry(T,env);
 for(const ids of [['athletic-man','businesswoman'],['the-doctor','the-nurse']]){
  const actors=ids.map((id,i)=>{const root=models.get(id),slot=env.manifest.characterSlots[i];root.position.fromArray(slot.position);root.rotation.y=slot.facingYawRad;return {root};});
  for(const motions of [['quaternius_ual1_walk_loop','auto'],['quaternius_ual1_jog_fwd_loop','quaternius_ual1_walk_loop']]){
   actors.forEach((a,i)=>{a.root.position.fromArray(env.manifest.characterSlots[i].position);a.root.rotation.y=env.manifest.characterSlots[i].facingYawRad;});
   const travel=createAraTravel(T,actors,env,motions);
   for(const {route} of travel.routes)if(route.speed){if(route.blocked)blocked++;else moving++;}
   for(let f=0;f<=180;f++){
    const t=f/30,p=travel.apply(t,6);assert.deepEqual(travel.apply(t,6),p);
    p.forEach((s,i)=>{if(!s)return;const r=travel.routes[i].route;assert.ok(Number.isFinite(s.distance)&&s.distance>=-1e-8&&s.distance<=r.length+1e-8);if(!r.blocked){assert.ok(s.position.every((x,j)=>x>=geo.bounds.min[j]+.44-1e-6&&x<=geo.bounds.max[j]-.44+1e-6));for(const box of geo.obstacles)assert.ok(!s.position.every((x,j)=>x>box.min[j]-.36+1e-6&&x<box.max[j]+.36-1e-6));}});
    if(p.some(s=>s&&!s.blocked)){const a=actors[0].root.position,b=actors[1].root.position;assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.70);}
    frames++;
   }
  }
 }
}
assert.ok(moving>0);assert.equal(frames,10860);
console.log('V18 actual environment route geometry',JSON.stringify({frames,moving,blocked,visual:'NOT TESTED'}));
