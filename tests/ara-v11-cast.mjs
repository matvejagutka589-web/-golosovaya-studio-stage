import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {actorSampler} from '../vendor/ara-pilot/runtime/pilot-runtime.mjs';
import {createHandRefinement} from '../vendor/ara-pilot/runtime/hands-v10.mjs';
import {applyAraGaze} from '../vendor/ara-pilot/runtime/face-v9.mjs';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const dir='vendor/ara-pilot/pilot/cast/';
const {characters}=JSON.parse(await readFile(dir+'catalog.json'));
assert.equal(characters.length,65);assert.equal(new Set(characters.map(a=>a.id)).size,65);
let count=0;
for(const a of characters.slice(2)){
 const b=await readFile(dir+a.path);const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const root=g.scene,fix=createHandRefinement(root),sample=actorSampler(g);let morphs=0;
 root.traverse(o=>{morphs=Math.max(morphs,Object.keys(o.morphTargetDictionary||{}).length);});assert.ok(morphs>=20);assert.equal(g.animations.length,4);
 const snap=()=>{const q=[];root.traverse(o=>{if(o.isBone)q.push(...o.quaternion.toArray())});return q;};
 for(const clip of ['Idle','Talk','Nod','Walk'])for(const t of [0,.25,.5,.75,1,1.5,2]){
  sample(clip,t);fix(t,.5);applyAraGaze(root,t,t,0);const pose=snap();assert.ok(pose.every(Number.isFinite));sample(clip,t);fix(t,.5);applyAraGaze(root,t,t,0);assert.deepEqual(snap(),pose);count++;
 }
}
assert.equal(count,1764);console.log('PASS 63 additional GLBs, 1764 sampled poses (mock texture decode; no GPU/mesh collision QA)');
