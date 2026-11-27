import assert from 'node:assert/strict';
import fs from 'node:fs';

const root=new URL('../web/human-v2-assets/',import.meta.url);
const manifest=JSON.parse(fs.readFileSync(new URL('manifest.json',root),'utf8'));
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
  assert.ok(asset.json.nodes.some(x=>x.name==='HumanV2Rig'),identity.id+' rig');
  assert.ok(asset.json.animations?.some(x=>/^Idle/.test(x.name||'')),identity.id+' idle');
  assert.ok(asset.json.meshes?.some(x=>x.primitives?.some(p=>p.attributes?.JOINTS_0!==undefined&&p.attributes?.WEIGHTS_0!==undefined)),identity.id+' weights');
 }
 const targetNames=high.json.meshes.flatMap(mesh=>mesh.extras?.targetNames||[]);
 assert.deepEqual(new Set(targetNames),new Set(['jawOpen','eyeBlinkLeft','eyeBlinkRight','browInnerUp','mouthSmileLeft','mouthSmileRight','mouthPucker']));
 assert.ok(low.data.length<high.data.length*.55,identity.id+' mobile LOD budget');
}
assert.ok(lod1Bytes<lod0Bytes*.55);
console.log(`human-v2: ${manifest.identities.length} identities, lod0 ${(lod0Bytes/1048576).toFixed(1)} MiB, lod1 ${(lod1Bytes/1048576).toFixed(1)} MiB`);
