import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,stat,readFile,rm,readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {illustrationKind,makeOriginalIllustration,renderOriginalIllustration} from '../free-illustration.mjs';

test('scene-aware story art picks meaningful subjects without AI or paid services',()=>{
 assert.equal(illustrationKind({topic:'Юрий Гагарин',hint:'The cosmonaut opens a parachute',index:5}), 'parachute');
 assert.equal(illustrationKind({topic:'Юрий Гагарин',hint:'Vostok rocket launch',index:2}), 'rocket');
 assert.equal(illustrationKind({topic:'Юрий Гагарин',index:0}), 'capsule');
 assert.equal(illustrationKind({topic:'Юрий Гагарин',index:7}), 'earth');
 assert.equal(illustrationKind({topic:'Юрий Гагарин',hint:'Yuri Gagarin',index:6}), 'parachute');
 assert.equal(illustrationKind({topic:'Юрий Гагарин',hint:'Empty Vostok spacecraft capsule',index:0}), 'capsule');
 assert.equal(illustrationKind({topic:'Юрий Гагарин',hint:'Cockpit interior inside the spacecraft',index:5}), 'cockpit');
 assert.equal(illustrationKind({topic:'Юрий Гагарин',hint:'Earth seen from outer space',index:7}), 'earth');
 assert.equal(illustrationKind({topic:'Old Moscow',hint:'Crowd at the funeral',index:3}), 'crowd');
 const art=makeOriginalIllustration({topic:'Yuri Gagarin',hint:'The spacecraft returns to Earth',index:4});
 assert.equal(art.historicalPhoto,false);assert.equal(art.aiGenerated,false);
 assert.equal(art.estimatedExternalCostUSD,0);
 assert.match(art.svg,/<svg /);assert.match(art.svg,/width="720" height="1280"/);
 assert.ok(art.svg.length>3000);
 assert.equal(art.svg,makeOriginalIllustration({topic:'Yuri Gagarin',hint:'The spacecraft returns to Earth',index:4}).svg);
});
test('unsafe illustration options are rejected before file writes',async()=>{
 assert.throws(()=>makeOriginalIllustration({index:32}),/индекс/);
 assert.throws(()=>makeOriginalIllustration({index:0,kind:'https://example.com'}),/тема/);
 assert.throws(()=>makeOriginalIllustration({topic:'x'.repeat(1000)}),/длин/);
 await assert.rejects(renderOriginalIllustration({outputPath:'./relative.png'}),/путь/);
});
test('six different scenes render as 720x1280 PNG using only local FFmpeg SVG decoder',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'studio-original-art-'));
 const types=['capsule','portrait','rocket','orbit','reentry','parachute','cockpit','earth'];
 try{
  const files=[];
  for(let i=0;i<types.length;i++){
   const output=path.join(root,'scene-'+i+'.png');
   const result=await renderOriginalIllustration({topic:'Yuri Gagarin',hint:types[i],index:i,kind:types[i],outputPath:output});
   assert.equal(result.kind,types[i]);
   assert.equal(result.externalAIRequests,0);
   const bytes=await readFile(output);
   assert.ok(bytes.length>3500,'Blank scene generated: '+types[i]);
   assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
   const probed=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=s=x:p=0',output],{encoding:'utf8',timeout:10000});
   assert.equal(probed.status,0,probed.stderr);
   assert.equal(probed.stdout.trim(),'720x1280');
   files.push(bytes);
  }
  assert.notEqual(files[0].toString('base64'),files[1].toString('base64'));
  assert.equal((await readdir(root)).filter(x=>x.endsWith('.svg')).length,0,'Temporary SVG must be deleted');
 }finally{await rm(root,{recursive:true,force:true});}
});
