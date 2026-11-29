import assert from 'node:assert/strict';
import * as T from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {readFile} from 'node:fs/promises';
import {sourceGesture,gestureKind,applyProceduralGesture} from '../vendor/ara-pilot/runtime/gesture-v23.mjs';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const kinds=['wave','point','think','shrug','nod','shake'];
const base='vendor/ara-pilot/pilot/',cast=JSON.parse(await readFile(base+'cast/catalog.json')).characters;
let tests=0,changed=0;
for(const a of cast){
 const b=await readFile(base+(['athletic-man','businesswoman'].includes(a.id)?'':'cast/')+a.id+'-lod1.glb');
 const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const root=g.scene,rest=[];root.traverse(o=>{if(o.isBone)rest.push([o,o.quaternion.clone(),o.position.clone()]);});
 const reset=()=>{for(const [o,q,p] of rest){o.quaternion.copy(q);o.position.copy(p);}root.updateMatrixWorld(true);};
 for(const kind of kinds){
  const clip=sourceGesture(kind);assert.ok(clip.duration>0&&clip.tracks.length>10);
  for(const frac of [.2,.4,.6,.8]){
   reset();const t=frac*clip.duration;const out=applyProceduralGesture(T,root,kind,t,clip.duration);
   assert.equal(out?.applied,true);
   const qs=rest.map(([o,q,p])=>{assert.ok(Math.abs(o.quaternion.lengthSq()-1)<1e-5);assert.ok(o.position.equals(p));if(/Hips|Leg|Foot|Toe|Hand(Index|Middle|Ring|Pinky|Thumb)/.test(o.name))assert.ok(o.quaternion.equals(q));return o.quaternion.toArray();});
   if(rest.some(([o,q])=>o.quaternion.angleTo(q)>.03))changed++;
   reset();applyProceduralGesture(T,root,kind,t,clip.duration);assert.deepEqual(rest.map(([o])=>o.quaternion.toArray()),qs);
   tests++;
  }
 }
}
assert.equal(tests,1560);assert.ok(changed>0);
assert.equal(gestureKind({text:'Детектив задумался.',motions:['auto','auto']}),'think');
assert.equal(gestureKind({text:'Детектив задумался.',motions:['quaternius_ual1_walk_loop','auto']}),null);
console.log('PASS Cine V23 actual Ara bone mapping and bounded gesture transfer',JSON.stringify({tests,changed,visual:'NOT TESTED'}));
