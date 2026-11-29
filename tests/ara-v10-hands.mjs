import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {actorSampler} from '../vendor/ara-pilot/runtime/pilot-runtime.mjs';
import {createHandRefinement,actingWeights} from '../vendor/ara-pilot/runtime/hands-v10.mjs';
import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
for(const id of ['athletic-man','businesswoman'])for(const lod of [0,1]){
 const b=await readFile('vendor/ara-pilot/pilot/'+id+'-lod'+lod+'.glb');
 const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const root=g.scene,fix=createHandRefinement(root),sample=actorSampler(g),names=['LeftHand','RightHand'];
 const rest=names.map(n=>root.getObjectByName(n).quaternion.clone());
 const snap=()=>{const q=[];root.traverse(o=>{if(o.isBone)q.push(...o.quaternion.toArray());});return q;};
 let mx=0,old=0,count=0;
 for(const clip of ['Idle','Talk','Nod','Walk'])for(let i=0;i<=60;i++){
  const t=i/30;sample(clip,t);
  for(let j=0;j<2;j++)old=Math.max(old,rest[j].angleTo(root.getObjectByName(names[j]).quaternion));
  fix(t,.5);
  for(let j=0;j<2;j++){const q=root.getObjectByName(names[j]).quaternion;mx=Math.max(mx,rest[j].angleTo(q));assert.ok(rest[j].angleTo(q)<=.420001);assert.ok(Math.abs(q.length()-1)<1e-6);}
  const a=snap();sample(clip,t);fix(t,.5);assert.deepEqual(snap(),a);count++;
 }
 console.log('PASS V10 hand poses',id,lod,count,'original max',old,'limited max',mx,'joint checks only');
}
assert.equal(actingWeights(0,0).talk,0);assert.equal(actingWeights(1,0).talk,.62);
assert.equal(actingWeights(.5,3.5).nod,0);assert.equal(actingWeights(.5,5.3).nod,0);
assert.ok(Math.abs(actingWeights(.0449,4).talk-actingWeights(.0451,4).talk)<.001);
console.log('PASS V10 continuous acting weights');
