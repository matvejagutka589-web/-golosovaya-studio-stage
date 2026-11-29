import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {actorSampler} from '../vendor/ara-pilot/runtime/pilot-runtime.mjs';
import {retargetAraMotion} from '../vendor/ara-pilot/runtime/motion-v12.mjs';
import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const base='vendor/ara-pilot/pilot/motion-v12/',c=JSON.parse(await readFile(base+'catalog.json'));assert.equal(c.clips.length,113);let count=0;
for(const path of ['athletic-man-lod1.glb','businesswoman-lod1.glb','cast/the-chef-lod1.glb','cast/the-police-officer-usa-lod1.glb']){
 const b=await readFile('vendor/ara-pilot/pilot/'+path);const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 for(const m of c.clips){const d=await readFile(base+m.path);g.animations.push(retargetAraMotion(T,g.scene,m,d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength),m.id));}
 const sample=actorSampler(g),snap=()=>{const a=[];g.scene.traverse(o=>{if(o.isBone)a.push(...o.quaternion.toArray());});return a;};
 for(const m of c.clips){sample(m.id,m.duration*.17);const a=snap();sample(m.id,m.duration*.64);const b=snap();assert.ok(a.every(Number.isFinite)&&b.every(Number.isFinite));sample(m.id,m.duration*.17);assert.deepEqual(snap(),a);count++;}
}
assert.equal(count,452);
console.log('PASS 452 motion/rig bindings and deterministic sample repeat (mock texture decode, no GPU/contact QA)');
