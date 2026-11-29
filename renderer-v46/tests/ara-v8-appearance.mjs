import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';
import {actorSampler} from '../vendor/ara-pilot/runtime/pilot-runtime.mjs';
import {attachAraHair} from '../vendor/ara-pilot/runtime/appearance.mjs';
import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
async function load(p){const b=await readFile(p);return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');}
for(const id of ['athletic-man','businesswoman'])for(const lod of [0,1]){
 const g=await load('vendor/ara-pilot/pilot/'+id+'-lod'+lod+'.glb');
 const hair=await load('vendor/ara-pilot/pilot/appearance/'+id+'-lod'+lod+'-hair.glb');
 const sample=actorSampler(g);const head=g.scene.getObjectByName('Head');let morphs=0;g.scene.traverse(o=>{morphs+=Object.keys(o.morphTargetDictionary||{}).length;});
 attachAraHair(g.scene,hair.scene);assert.equal(hair.scene.parent,head);
 let after=0;g.scene.traverse(o=>{after+=Object.keys(o.morphTargetDictionary||{}).length;if(o.material?.name==='Hair')assert.equal(o.visible,false);});assert.equal(morphs,after);
 let tested=0;
 for(const clip of ['Idle','Talk','Nod','Walk'])for(let f=0;f<=60;f++){sample(clip,f/30);assert.ok(hair.scene.getWorldPosition(new Vector3()).distanceTo(head.getWorldPosition(new Vector3()))<1e-6);assert.ok(hair.scene.matrixWorld.elements.every(Number.isFinite));tested++;}
 console.log('PASS V8 appearance',id,lod,tested,'poses; no GPU/collision QA');
}
