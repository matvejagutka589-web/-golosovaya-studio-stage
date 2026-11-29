import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {readFile} from 'node:fs/promises';
import {buildAraVisemeTimeline,sampleAraVisemes,applyAraActing} from '../vendor/ara-pilot/runtime/face-v19.mjs';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const base='vendor/ara-pilot/pilot/',cast=JSON.parse(await readFile(base+'cast/catalog.json')).characters;
const timeline=buildAraVisemeTimeline([{start:0,end:3,text:'Мама, папа, увидели снег.'},{start:3,end:6,text:'Врач объяснил: всё хорошо!'}],6);
const required=['PP','FF','DD','kk','CH','SS','nn','RR','aa','E','I','O','U'];
let count=0;
for(const a of cast){
 const b=await readFile(base+(['athletic-man','businesswoman'].includes(a.id)?'':'cast/')+a.id+'-lod1.glb');
 const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const morphs=new Set();g.scene.traverse(o=>Object.keys(o.morphTargetDictionary||{}).forEach(k=>morphs.add(k)));
 assert.equal(morphs.size,34);for(const v of required)assert.ok(morphs.has('viseme_'+v));assert.ok(morphs.has('jawOpen'));
 for(const emotion of ['neutral','happy','sad','angry','surprise','fear'])for(let i=0;i<30;i++){
  const t=i/5,e=i%5===0?0:.8,voice=sampleAraVisemes(timeline,t,e);
  for(const speaker of [0,1]){
   applyAraActing(g.scene,{channels:{eyeBlinkLeft:i%7===0?1:0}},voice,emotion,speaker);
   g.scene.traverse(o=>{if(!o.morphTargetDictionary)return;for(const [k,j] of Object.entries(o.morphTargetDictionary)){const v=o.morphTargetInfluences[j];assert.ok(Number.isFinite(v)&&v>=0&&v<=1);if((speaker===1||e===0)&&(k.startsWith('viseme_')||k==='jawOpen'))assert.equal(v,0);}});
   count++;
  }
 }
}
assert.equal(count,23400);console.log('PASS V19 actual 65 GLTF rigs, 23400 facial samples, no GPU or phoneme accuracy claim');
