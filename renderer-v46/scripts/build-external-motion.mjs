import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parseGLB,retarget,appendClips} from './external-motion-core.mjs';
const inputs=[['General','Idle_A','ExternalIdle'],['MovementBasic','Walking_A','Walk'],['MovementBasic','Running_A','Run'],['Simulation','Waving','Wave']];
function encodeGLB(json,bin){const raw=Buffer.from(JSON.stringify(json)),j=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)]),b=Buffer.concat([Buffer.from(bin),Buffer.alloc((4-bin.length%4)%4)]),header=Buffer.alloc(20),bh=Buffer.alloc(8);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(20+j.length+8+b.length,8);header.writeUInt32LE(j.length,12);header.writeUInt32LE(0x4e4f534a,16);bh.writeUInt32LE(b.length,0);bh.writeUInt32LE(0x004e4942,4);return Buffer.concat([header,j,bh,b]);}
export async function buildExternalMotionCandidates(root='dist/client/human-v2-assets'){
 const packs=new Map();for(const [id] of inputs){if(!packs.has(id))packs.set(id,parseGLB(await readFile('vendor/cc0-kaykit/Rig_Medium_'+id+'.glb')));}
 const report=[];
 for(const lod of [0,1]){
  const src=parseGLB(await readFile(root+'/anton-import-lod'+lod+'.glb'));
  const clips=inputs.map(([id,name,alias])=>{const s=packs.get(id);return retarget(src.json,s.json,s.bin,name,alias);});
  const derived=appendClips(src.json,src.bin,clips),out=encodeGLB(derived.json,derived.bin),round=parseGLB(out);
  if(JSON.stringify(round.json.skins)!==JSON.stringify(src.json.skins)||JSON.stringify(round.json.meshes)!==JSON.stringify(src.json.meshes)||JSON.stringify(round.json.animations.slice(0,src.json.animations.length))!==JSON.stringify(src.json.animations)||!Buffer.from(round.bin.subarray(0,src.bin.length)).equals(Buffer.from(src.bin)))throw Error('Retarget regression');
  await writeFile(root+'/anton-motion-lod'+lod+'.glb',out);report.push({lod,bytes:out.length,sha256:createHash('sha256').update(out).digest('hex'),clips:clips.map(c=>({name:c.name,source:c.sourceClip,duration:c.duration,frames:c.times.length,bones:c.tracks.length})),visualQA:'NOT TESTED',rootMotion:'in-place; no source translation'});
 }
 await writeFile(root+'/anton-motion-report.json',JSON.stringify(report,null,2)+'\n');
 console.log('External motion candidate build',JSON.stringify(report));return report;
}
