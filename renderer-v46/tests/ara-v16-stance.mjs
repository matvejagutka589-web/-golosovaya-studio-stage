import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {actorSampler} from '../vendor/ara-pilot/runtime/pilot-runtime.mjs';
import {retargetAraMotion} from '../vendor/ara-pilot/runtime/motion-v12.mjs';
import {standingMotion,stabilizeStandingClip} from '../vendor/ara-pilot/runtime/stance-v16.mjs';
import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const dir='vendor/ara-pilot/pilot/',base=dir+'motion-v12/',c=JSON.parse(await readFile(base+'catalog.json')),cast=JSON.parse(await readFile(dir+'cast/catalog.json')).characters,clips=c.clips.filter(standingMotion);
assert.equal(clips.length,38);assert.equal(cast.length,65);
const lower=/^(?:Hips|(?:Left|Right)(?:UpLeg|Leg|Foot|ToeBase))\.quaternion$/;
const loaded=await Promise.all(clips.map(async m=>{const d=await readFile(base+m.path);return [m,d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength)]}));
let tested=0,oldExtreme=0,newExtreme=0,oldMax=0,newMax=0;
for(const a of cast){
 const path=dir+(a.id==='athletic-man'||a.id==='businesswoman'?'':'cast/')+a.id+'-lod1.glb';
 const b=await readFile(path),g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const idle=g.animations.find(c=>c.name==='Idle');
 for(const [m,d] of loaded){
  const raw=retargetAraMotion(T,g.scene,m,d,m.id);g.animations.push(raw);
  const fixed=raw.clone();fixed.name=raw.name+'-fixed';stabilizeStandingClip(fixed,idle,m);
  for(const tr of raw.tracks.filter(t=>!lower.test(t.name))){const tr2=fixed.tracks.find(t=>t.name===tr.name);assert.ok(tr2);assert.deepEqual(tr2.values,tr.values);}
  g.animations.push(fixed);
 }
 const sample=actorSampler(g),root=g.scene,point=n=>root.getObjectByName(n).getWorldPosition(new T.Vector3()),spread=()=>point('LeftFoot').distanceTo(point('RightFoot'))/Math.max(.01,point('Hips').distanceTo(point('Head')));
 for(const m of clips)for(const t of [.17,.43,.64,.85].map(x=>x*m.duration)){
  sample(m.id,t);const raw=spread();sample(m.id+'-fixed',t);const fixed=spread();
  assert.ok(Number.isFinite(raw)&&Number.isFinite(fixed));oldMax=Math.max(oldMax,raw);newMax=Math.max(newMax,fixed);oldExtreme+=Number(raw>1.4);newExtreme+=Number(fixed>1.4);tested++;
 }
 // Motion with active legs must keep its tracks unmodified.
 const jog=c.clips.find(m=>m.id==='quaternius_ual1_jog_fwd_loop');assert.equal(standingMotion(jog),false);assert.equal(stabilizeStandingClip(idle,idle,jog),idle);
}
assert.equal(tested,9880);assert.ok(oldExtreme>0);assert.equal(newExtreme,0);assert.ok(newMax<oldMax);
console.log('PASS V16 numerical stance checks',JSON.stringify({tested,oldExtreme,newExtreme,oldMax,newMax}));
