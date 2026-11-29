import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';
import {actorSampler} from '../vendor/ara-pilot/runtime/pilot-runtime.mjs';
import {readFile} from 'node:fs/promises';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
for(const id of ['athletic-man','businesswoman'])for(const lod of [0,1]){
 const b=await readFile('vendor/ara-pilot/pilot/'+id+'-lod'+lod+'.glb');
 const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const ns=new Map();g.scene.traverse(o=>{if(o.isBone)ns.set(o.name,o)});const p=n=>ns.get(n).getWorldPosition(new Vector3());
 const sample=actorSampler(g),snap=()=>[...ns.values()].flatMap(x=>x.quaternion.toArray());
 for(const clip of ['Idle','Talk','Nod','Walk']){
  for(let f=0;f<=60;f++){sample(clip,f/30);const h=p('Hips');for(const side of ['Left','Right']){const sign=side==='Left'?1:-1;assert.ok(sign*(p(side+'Hand').x-h.x)>.05,id+' '+clip+' crossed wrist');}assert.ok(p('LeftFoot').distanceTo(p('RightFoot'))<(clip==='Walk'?.71:.60),id+' '+clip+' foot spread');}
  sample(clip,.37);const a=snap();sample(clip,.82);assert.ok(a.some((x,i)=>Math.abs(x-snap()[i])>1e-5));sample(clip,.37);assert.deepEqual(snap(),a);
 }
 console.log('PASS Ara V4 pose geometry:',id,lod,'(joint checks, not mesh collisions or GPU render)');
}
