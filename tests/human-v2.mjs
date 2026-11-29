import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {assembleLargeAssets} from '../scripts/assemble-large-assets.mjs';

// Test the exact reconstructed build assets, not the historical truncated placeholders.
const temp=fs.mkdtempSync(join(tmpdir(),'human-v2-test-'));
try {
fs.cpSync(new URL('../web/human-v2-assets/',import.meta.url),join(temp,'human-v2-assets'),{recursive:true});
await assembleLargeAssets({outputRoot:temp});
const root=pathToFileURL(join(temp,'human-v2-assets')+'/');
const manifest=JSON.parse(fs.readFileSync(new URL('manifest.json',root),'utf8'));
assert.equal(manifest.version,2);
assert.equal(manifest.appearance,'human-v2-realistic-materials');
assert.equal(manifest.identities.length,20);
assert.equal(new Set(manifest.identities.map(x=>x.id)).size,20);
assert.match(manifest.source,/CC0/);

function jsonChunk(file){
 const data=fs.readFileSync(file);assert.equal(data.toString('ascii',0,4),'glTF');assert.equal(data.readUInt32LE(4),2);assert.equal(data.readUInt32LE(8),data.length);
 const length=data.readUInt32LE(12),type=data.toString('ascii',16,20);assert.equal(type,'JSON');
 return {data,json:JSON.parse(data.toString('utf8',20,20+length))};
}

let lod0Bytes=0,lod1Bytes=0;
for(const identity of manifest.identities){
 const high=jsonChunk(new URL(`${identity.id}-lod0.glb`,root)),low=jsonChunk(new URL(`${identity.id}-lod1.glb`,root));
 lod0Bytes+=high.data.length;lod1Bytes+=low.data.length;
 for(const asset of [high,low]){
  assert.equal(asset.json.skins.length,1,identity.id+' skin');
  assert.equal(asset.json.skins[0].joints.length,53,identity.id+' joint count');
  assert.ok(asset.json.nodes.some(x=>x.name==='HumanV2Rig'),identity.id+' rig');
  assert.ok(asset.json.animations?.some(x=>/^Idle/.test(x.name||'')),identity.id+' idle');
  assert.ok(asset.json.meshes?.some(x=>x.primitives?.some(p=>p.attributes?.JOINTS_0!==undefined&&p.attributes?.WEIGHTS_0!==undefined)),identity.id+' weights');
  const nodes=new Set(asset.json.nodes.map(x=>x.name));
  for(const name of ['HumanV2Body','HumanV2Hair','HumanV2Top','HumanV2Trousers','HumanV2IrisL','HumanV2IrisR','HumanV2PupilL','HumanV2PupilR','HumanV2CorneaL','HumanV2CorneaR']){
   assert.ok(nodes.has(name),identity.id+' '+name);
  }
  const materials=asset.json.materials.map(x=>x.name.toLowerCase());
  for(const name of ['skin','eye_sclera','shirt','trousers','hair','iris','pupil','cornea']){
   assert.ok(materials.some(material=>material.includes(name)),identity.id+' '+name+' material');
  }
  assert.ok((asset.json.images?.length||0)>=4,identity.id+' packed appearance textures');
 }
 const targetNames=high.json.meshes.flatMap(mesh=>mesh.extras?.targetNames||[]);
 assert.deepEqual(new Set(targetNames),new Set(['jawOpen','eyeBlinkLeft','eyeBlinkRight','browInnerUp','mouthSmileLeft','mouthSmileRight','mouthPucker']));
 assert.ok(low.data.length<high.data.length,identity.id+' mobile LOD smaller than LOD0');
 assert.ok(low.data.length<2.1*1048576,identity.id+' mobile LOD file budget');
}
assert.ok(lod1Bytes<lod0Bytes*.55);
assert.ok(lod0Bytes<50*1048576,'lod0 library budget');
assert.ok(lod1Bytes<16*1048576,'lod1 library budget');
console.log(`human-v2: ${manifest.identities.length} identities, lod0 ${(lod0Bytes/1048576).toFixed(1)} MiB, lod1 ${(lod1Bytes/1048576).toFixed(1)} MiB`);

} finally { fs.rmSync(temp,{recursive:true,force:true}); }
