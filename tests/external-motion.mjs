import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseGLB,retarget,appendClips} from '../scripts/external-motion-core.mjs';
const target=parseGLB(await readFile('web/human-v2-assets/anton-lod1.glb'));
const inputs=[['General','Idle_A','ExternalIdle'],['MovementBasic','Walking_A','Walk'],['MovementBasic','Running_A','Run'],['Simulation','Waving','Wave']];
const clips=[];for(const [pack,name,alias] of inputs){const s=parseGLB(await readFile('vendor/cc0-kaykit/Rig_Medium_'+pack+'.glb'));const c=retarget(target.json,s.json,s.bin,name,alias);assert.equal(c.tracks.length,18);assert.ok(c.times.length>20);assert.ok(c.tracks.every(t=>t.quaternions.every(q=>Math.abs(Math.hypot(...q)-1)<1e-5)));assert.ok(c.tracks.filter(t=>t.quaternions.some(q=>Math.abs(q.reduce((v,x,i)=>v+x*t.quaternions[0][i],0))<.999)).length>=4);clips.push(c);}
const derived=appendClips(target.json,target.bin,clips);assert.deepEqual(derived.json.skins,target.json.skins);assert.deepEqual(derived.json.meshes,target.json.meshes);assert.deepEqual(derived.json.animations.slice(0,target.json.animations.length),target.json.animations);assert.ok(target.bin.every((v,i)=>derived.bin[i]===v));assert.deepEqual(derived.json.animations.slice(-4).map(a=>a.name),['ExternalIdle','Walk','Run','Wave']);console.log('External retarget candidate numerical QA PASS; visual QA NOT TESTED');
