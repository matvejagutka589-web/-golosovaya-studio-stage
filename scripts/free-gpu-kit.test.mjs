import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../free-gpu-kit.js',import.meta.url),'utf8');
const runner=await readFile(new URL('../gpu-zimage-runner.py',import.meta.url),'utf8');
function setup(){
 const window={};
 runInNewContext(source,{window,TextEncoder,Uint8Array,DataView});
 return window.__studioGpuKit;
}
const project=()=>({id:'gpu-owner-test-project-2026',director:1,topic:'A secret archive of a historical railway',
 style:'cinematic',concepts:[{},{
 world:'A small station and a dim old waiting room, consistent clothes and architecture',
 scenes:[
  {prompt:'A worried station attendant unlocks an old brass door with a heavy key',shot:'Attendant opens brass door'},
  {prompt:'An investigator examines documents near a dusty window under stormy light',shot:'Investigator examines archival sheets'}
 ]},{scenes:[]}]});
function unzipStore(bytes){
 const files=new Map(),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let at=0;
 while(at+30<=bytes.length&&view.getUint32(at,true)===0x04034b50){
  const size=view.getUint32(at+18,true),len=view.getUint16(at+26,true),extra=view.getUint16(at+28,true);
  assert.equal(view.getUint16(at+8,true),0,'ZIP must be standard stored ZIP');
  const name=new TextDecoder().decode(bytes.subarray(at+30,at+30+len));
  const start=at+30+len+extra;
  files.set(name,new TextDecoder().decode(bytes.subarray(start,start+size)));
  at=start+size;
 }
 assert.equal(view.getUint32(bytes.length-22,true),0x06054b50,'valid ZIP central directory footer');
 return files;
}
test('deterministic commercial model manifest only includes matching scene prompts and no billing authorization',()=>{
 const api=setup(),p=project(),m=api.manifest(p);
 assert.equal(m.schema,'studio-gpu-kit-v1');
 assert.equal(m.model,'Tongyi-MAI/Z-Image-Turbo');
 assert.equal(m.license,'Apache-2.0');
 assert.equal(m.noPaidApi,true);
 assert.equal(m.ownerGpuChargesAuthorized,false);
 assert.equal(m.projectId,p.id);
 assert.equal(m.conceptIndex,1);
 assert.equal(m.width,720);assert.equal(m.height,1280);
 assert.equal(m.scenes.length,2);
 assert.equal(m.scenes[0].file,'scene_01.png');
 assert.equal(m.scenes[1].file,'scene_02.png');
 assert.match(m.scenes[0].prompt,/attendant unlocks/);
 assert.ok(!JSON.stringify(m).includes('secret-token'));
 assert.deepEqual(api.manifest(p),m);
});
test('downloaded package is a valid single ZIP containing 3 expected files and a runnable Python source',()=>{
 const api=setup(),out=api.packageKit(project(),runner),files=unzipStore(out.bytes);
 assert.equal(files.size,3);
 assert.deepEqual([...files.keys()],['studio-gpu-manifest.json','gpu-zimage-runner.py','README.txt']);
 assert.equal(JSON.parse(files.get('studio-gpu-manifest.json')).projectId,project().id);
 assert.match(files.get('gpu-zimage-runner.py'),/ZImagePipeline/);
 assert.match(files.get('gpu-zimage-runner.py'),/num_inference_steps=9/);
 assert.match(files.get('README.txt'),/GPU/);
 assert.equal(out.costsOwner,false);
 assert.ok(out.bytes.length>1000);
});
test('ten scenes limit and malformed storyboard are rejected instead of charging provider',()=>{
 const api=setup(),p=project();
 p.concepts[1].scenes=Array.from({length:11},()=>({shot:'A historical crowd outside a railway station'}));
 assert.throws(()=>api.packageKit(p,runner),/1–10/);
 p.concepts[1].scenes=[{shot:'Too short'}];
 assert.throws(()=>api.manifest(p),/подробный/);
 p.id='bad id';
 assert.throws(()=>api.manifest(p),/проект/);
});
test('package rejects unverified or blank runner and archive traversal paths',()=>{
 const api=setup();
 assert.throws(()=>api.packageKit(project(),'bad'),/GPU-скрипт/);
 assert.throws(()=>api.zipFiles([['../escape.png','x']]),/имя/);
});
test('two distinct scene shots have distinct seeds and model prompts, no fake archive authenticity',()=>{
 const api=setup(),m=api.manifest(project());
 assert.notEqual(m.scenes[0].seed,m.scenes[1].seed);
 assert.notEqual(m.scenes[0].prompt,m.scenes[1].prompt);
 assert.match(m.scenes[0].prompt,/illustrative reconstruction/i);
 assert.match(m.scenes[1].prompt,/not an authenticated historical photograph/i);
});

test('cinematic first-frame direction uses photographic materials, varied lenses and actual subject action, not flat vector art',()=>{
 const api=setup(),m=api.manifest(project());
 assert.match(m.scenes[0].prompt,/PHOTOREALISTIC HISTORICAL FILM STILL/i);
 assert.match(m.scenes[0].prompt,/85mm tight emotional close-up/);
 assert.match(m.scenes[1].prompt,/50mm dynamic medium shot/);
 assert.match(m.scenes[0].prompt,/skin pores|cloth stitching/i);
 assert.match(m.scenes[0].prompt,/not a drawing or graphic design/i);
 assert.match(m.scenes[0].prompt,/9:16/i);
 assert.match(m.scenes[0].prompt,/attendant unlocks/i);
 assert.match(m.scenes[1].prompt,/documents near a dusty window/i);
 assert.match(m.scenes[0].prompt,/no.*captions|No extra people, captions/i);
 assert.equal(m.scenes[0].seed,api.manifest(project()).scenes[0].seed);
});
test('explicit historical subject names and calendar dates are not passed to image generator prompts',()=>{
 const api=setup(),p=project();
 p.topic='Yuri Gagarin 1961';
 p.concepts[1].world='USSR aerospace industry during 1961';
 p.concepts[1].scenes=[{
  shot:'Yuri Gagarin enters a period-correct spacecraft cabin',
  prompt:'In 1961 Yuri Gagarin adjusts the orange pressure suit before launch, photorealistic medium portrait'
 }];
 const manifest=api.manifest(p);
 const prompt=manifest.scenes[0].prompt;
 assert.doesNotMatch(prompt,/Yuri Gagarin|1961/);
 assert.match(prompt,/a Soviet cosmonaut/);
 assert.match(prompt,/orange pressure suit/);
 assert.match(prompt,/historical era depicted/);
 assert.equal(manifest.noPaidApi,true);
});
