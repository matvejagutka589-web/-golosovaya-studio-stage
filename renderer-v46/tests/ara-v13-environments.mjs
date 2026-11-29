import * as T from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {loadAraEnvironment} from '../vendor/ara-pilot/runtime/environment-v13.mjs';import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const base='vendor/ara-pilot/pilot/environments-v13',fetchJson=async p=>JSON.parse(await readFile(p));const cat=await fetchJson(base+'/catalog.json');const loader=new GLTFLoader();const load=async p=>{const b=await readFile(p);return loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');};
const models=new Map();for(const p of cat.props){const g=await load(base+'/'+p.runtimePath);let count=0;g.scene.traverse(o=>{if(o.isMesh){count++;assert.ok(o.geometry.attributes.position.count>0);}});assert.ok(count);models.set(base+'/'+p.runtimePath,g);}
assert.equal(models.size,42);
let total=0;for(const e of cat.environments){const used=new Set();const env=await loadAraEnvironment(T,{loadAsync:async p=>{used.add(p);return models.get(p);}},base,e.id,{fetchJson,textureLoader:{loadAsync:async p=>{await readFile(p);return new T.Texture();}}});assert.ok(env.group.children.length>0);const box=new T.Box3().setFromObject(env.group);assert.ok([...box.min.toArray(),...box.max.toArray()].every(Number.isFinite));assert.equal(env.loadedModels,used.size);total+=env.props.length;}
assert.equal(total,156);
for(const h of cat.hdris){const b=await readFile(base+'/'+h.files.mobile1kHdr.path);const d=new RGBELoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));assert.equal(d.width,1024);assert.equal(d.height,512);assert.ok(d.data.length>0);}
console.log('PASS V13: 42 GLBs, 15 scene graphs, 156 prop instances, 10 HDR decodes; mock embedded images, no GPU');
