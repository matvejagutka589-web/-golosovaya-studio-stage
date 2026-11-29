import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {actorSampler} from '../vendor/ara-pilot/runtime/pilot-runtime.mjs';
import {applyAraMaterials,applyAraGaze,refineAraSpeech} from '../vendor/ara-pilot/runtime/face-v9.mjs';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
for(const id of ['athletic-man','businesswoman'])for(const lod of [0,1]){
 const b=await readFile('vendor/ara-pilot/pilot/'+id+'-lod'+lod+'.glb');
 const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const skin=new T.Texture(),eyes=new T.Texture();let oldMap;g.scene.traverse(o=>{if(o.material?.name==='Skin')oldMap=o.material.map;});
 const counts=applyAraMaterials(g.scene,T,{skin,eyes});assert.ok(counts.skin&&counts.eyes);
 g.scene.traverse(o=>{if(o.material?.name==='Skin'){assert.equal(o.material.map,oldMap);assert.equal(o.material.normalMap,skin);}if(o.material?.name==='Eyes')assert.equal(o.material.map,eyes);});
 assert.equal(skin.flipY,false);assert.equal(eyes.colorSpace,T.SRGBColorSpace);
 const sample=actorSampler(g);const eye=g.scene.getObjectByName('LeftEye');
 for(const clip of ['Idle','Talk','Nod','Walk'])for(let f=0;f<=60;f++){
  const t=f/30;sample(clip,t);const before=eye.quaternion.clone();applyAraGaze(g.scene,t,t,id==='businesswoman'?1:0);const after=eye.quaternion.clone();assert.ok(before.angleTo(after)<.15);assert.ok(Math.abs(after.length()-1)<1e-6);
  sample(clip,t);applyAraGaze(g.scene,t,t,id==='businesswoman'?1:0);assert.deepEqual(eye.quaternion.toArray(),after.toArray());
 }
 console.log('PASS V9 real rig',id,lod,'244 poses; mock texture decode only');
}
assert.equal(refineAraSpeech({},1,false).jawOpen,0);
assert.equal(refineAraSpeech({},0,true).jawOpen,0);
assert.ok(refineAraSpeech({},.5,true).jawOpen<.6);
console.log('PASS V9 materials and deterministic gaze/speech numerical QA; visual QA NOT TESTED');
