import {resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolveRig,rigCoverage} from './studio-rig-map.mjs';
const revision='2fd9ec82fbe1613d40ae38aadcca3f410725f740',base='https://raw.githubusercontent.com/memoriesrohit/avatar-studio/'+revision+'/';
import {realisticCast as models} from './studio-realistic-cast.mjs';
const assetDir=resolve(process.env.STUDIO_QA_APP_DIR||'/app','studio-assets/pilot');
const proofDir=resolve(process.env.STUDIO_QA_OUTPUT_DIR||'/proof');
await Promise.all([mkdir(assetDir,{recursive:true}),mkdir(proofDir,{recursive:true})]);const audit=[];
for(const [id,sha] of models){
 const b=execFileSync('curl',['-fsSL','--retry','2','--max-time','90',base+'models/'+id+'.glb'],{maxBuffer:24*1024*1024});
 if(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==sha||b.readUInt32LE(0)!==0x46546c67)throw Error('Invalid GLB '+id);
 const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString('utf8')),bones=[...new Set(j.skins.flatMap(x=>x.joints.map(k=>j.nodes[k].name)))],coverage=rigCoverage(resolveRig(bones)),clips=(j.animations||[]).map(x=>x.name),morphs=[...new Set(j.meshes.flatMap(x=>x.extras?.targetNames||[]))];
 if(coverage.arms!==2||coverage.legs!==2||!clips.includes('Idle')||!clips.includes('Walk')||!morphs.some(x=>/eyeBlink/i.test(x))||!morphs.some(x=>/mouthSmile/i.test(x)))throw Error('Pilot incompatible '+id+' '+JSON.stringify({coverage,clips,morphs,bones}));
 await writeFile(resolve(assetDir,id+'.glb'),b);audit.push({id,sha,bytes:b.length,coverage,clips,morphs,bones,license:'MIT'});console.log('ROCKETBOX_AUDIT',JSON.stringify({id,bytes:b.length,coverage,clips,morphCount:morphs.length,bones}));
}
await writeFile(resolve(assetDir,'NOTICE.txt'),execFileSync('curl',['-fsSL',base+'THIRD_PARTY_NOTICES.md']));
await writeFile(resolve(proofDir,'realistic-audit.json'),JSON.stringify({revision,models:audit},null,2));
