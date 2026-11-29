import assert from 'node:assert/strict';
import * as T from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {readFile} from 'node:fs/promises';
import {araMaterialKind,araLightBudget,araMicroNormalBytes,tuneAraMaterial,improveAraLook} from '../vendor/ara-pilot/runtime/look-v20.mjs';
import {loadAraEnvironment,applyAraEnvironmentLighting} from '../vendor/ara-pilot/runtime/environment-v13.mjs';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const base='vendor/ara-pilot/pilot/',envBase=base+'environments-v13',json=async p=>JSON.parse(await readFile(p,'utf8'));
const cast=await json(base+'cast/catalog.json'),catalog=await json(envBase+'/catalog.json'),loader=new GLTFLoader();
const load=async p=>{const b=await readFile(p);return loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');};
let models=0,skinCount=0,clothCount=0;
const testDetail=new T.DataTexture(araMicroNormalBytes(),64,64,T.RGBAFormat);
for(const a of cast.characters){
 const g=await load(base+(['athletic-man','businesswoman'].includes(a.id)?'':'cast/')+a.id+'-lod1.glb');
 const mats=new Set();g.scene.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m);});
 for(const m of mats){const k=araMaterialKind(m.name),oldMap=m.map,oldNormal=m.normalMap,oldAlpha=m.transparent,oldColor=m.color.clone();tuneAraMaterial(m,k,testDetail);assert.equal(m.map,oldMap);assert.equal(m.transparent,oldAlpha);assert.ok(m.color.equals(oldColor));if(oldNormal)assert.equal(m.normalMap,oldNormal);if(k==='skin'){assert.equal(m.metalness,0);assert.ok(m.normalMap);skinCount++;}if(k==='cloth'){assert.equal(m.metalness,0);assert.ok(m.roughness>=.76);clothCount++;}}
 models++;
}
assert.equal(models,65);assert.equal(skinCount,65);assert.ok(clothCount>0);
let ao=0,outdoor=0;
for(const e of catalog.environments){
 const env=await loadAraEnvironment(T,{loadAsync:load},envBase,e.id,{fetchJson:json,textureLoader:{loadAsync:async p=>{await readFile(p);return new T.Texture();}}});
 const scene=new T.Scene();scene.add(env.group);const renderer={},hdr=new T.Texture();
 applyAraEnvironmentLighting(T,renderer,scene,env,hdr);
 const actors=env.manifest.characterSlots.slice(0,2).map(s=>{const root=new T.Group();root.position.fromArray(s.position);scene.add(root);return {root};});
 const r=improveAraLook(T,renderer,scene,{actors,env});assert.ok(renderer.toneMappingExposure>=.66&&renderer.toneMappingExposure<=1.02);
 assert.equal(scene.children.filter(o=>o.isDirectionalLight).length,3);
 env.group.traverse(o=>{if(o.isMesh&&o.material?.aoMap){assert.equal(o.material.aoMap.channel,0);ao++;}});
 if(!env.manifest.indoor){assert.ok(env.group.getObjectByName('v20_terrain_extension'));outdoor++;}
}
assert.equal(outdoor,5);assert.ok(ao>0);
console.log('PASS V20 actual asset material and scene configuration',JSON.stringify({models,skinCount,clothCount,ao,outdoor,visual:'NOT TESTED'}));
