import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {runInNewContext} from 'node:vm';
import {execFileSync,spawnSync} from 'node:child_process';
import {wanSourceGate,validateWanMotionMedia,wanSourceMetadata} from '../wan-motion-verify.mjs';
import {probeMp4} from '../client-deliverables.mjs';

const model={id:'project-wan-scene-0001',director:0,topic:'Первый полёт человека в космос',
 concepts:[{scenes:[
  {shot:'Vintage portrait of a cosmonaut inside the spacecraft cockpit'},
  {shot:'Soviet rocket launch leaving the platform with white smoke'},
  {shot:'Crowd watches a returning hero in a city square'}
 ]}]};
const kitCode=await readFile(new URL('../free-wan-motion-kit.js',import.meta.url),'utf8');
const zipCode=await readFile(new URL('../free-gpu-kit.js',import.meta.url),'utf8');
const pyRunner=await readFile(new URL('../gpu-wan-runner.py',import.meta.url),'utf8');
function load(){
 const window={};
 const context={window,TextEncoder,TextDecoder,Uint8Array,DataView,Error,Buffer};
 runInNewContext(zipCode,context);
 runInNewContext(kitCode,context);
 return window.__studioWanMotionKit;
}
test('Wan workflow uses TRUE first-frame-conditioned diffusion, not slideshow, Ken Burns or parallax',()=>{
 const kit=load(),m=kit.manifest(model,0,'jpg');
 const graph=kit.workflow({image:m.inputFile,prompt:m.prompt,seed:m.seed});
 assert.equal(graph['37'].class_type,'UNETLoader');
 assert.equal(graph['37'].inputs.unet_name,'wan2.2_ti2v_5B_fp16.safetensors');
 assert.equal(graph['38'].inputs.type,'wan');
 assert.equal(graph['56'].class_type,'LoadImage');
 assert.equal(graph['55'].class_type,'Wan22ImageToVideoLatent');
 assert.deepEqual(Array.from(graph['55'].inputs.start_image),['56',0]);
 assert.equal(graph['55'].inputs.length,97);
 assert.equal(graph['3'].inputs.steps,20);
 assert.equal(graph['8'].class_type,'VAEDecode');
 assert.equal(graph['58'].class_type,'SaveVideo');
 assert.match(m.prompt,/animate the visible contents only/i);
 assert.match(m.prompt,/blinks once|physically plausible|subtle/i);
 assert.doesNotMatch(m.prompt,/\bGagarin\b|\bStalin\b|\b\d{4}\b/);
 assert.equal(m.studioPaysGpu,false);
 assert.equal(m.automaticBillingEnabled,false);
 assert.throws(()=>kit.workflow({image:'../../secret.jpg',prompt:m.prompt}),/Bad/);
 assert.throws(()=>kit.workflow({image:'scene.jpg',prompt:m.prompt,frames:80}),/4n/);
});
test('motion prompts call for separate real moving objects and preserve original historical appearance',()=>{
 const k=load();
 assert.match(k.makePrompt(model.concepts[0].scenes[0],model.topic),/blinks once/i);
 assert.match(k.makePrompt(model.concepts[0].scenes[1],model.topic),/smoke spreads/i);
 assert.match(k.makePrompt(model.concepts[0].scenes[2],model.topic),/individually|independently/i);
 assert.match(k.makePrompt({shot:'Train pulling away from station'},''),/wheels turn/i);
 assert.match(k.makePrompt({shot:'Parachute landing'},''),/canopy/i);
});
test('pack contains full renderable local-only first-frame workflow, standalone runner and no paid keys',async()=>{
 const k=load(),dir=await mkdtemp(path.join(tmpdir(),'wan-kit-'));
 try{
  const image=path.join(dir,'first.jpg');
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i',
   'testsrc2=size=720x1280:rate=1','-frames:v','1','-update','1',image],{timeout:20000});
  const bytes=new Uint8Array(await readFile(image));
  assert.ok(bytes.length<2_000_000);
  const kit=await k.pack(model,1,bytes,'jpg',pyRunner);
  const zip=path.join(dir,'kit.zip');await writeFile(zip,kit.bytes);
  const output=path.join(dir,'extracted');
  execFileSync('python3',['-c',
   'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); z.extractall(sys.argv[2]); '
   +'assert len(z.namelist())==5; print(z.namelist())',zip,output],{encoding:'utf8'});
  const manifest=JSON.parse(await readFile(path.join(output,'motion-manifest.json'),'utf8'));
  assert.equal(manifest.sceneIndex,1);
  assert.equal(manifest.projectId,model.id);
  assert.equal(manifest.outputFile,'animated-scene-02.mp4');
  assert.equal(manifest.externalAIRequestsFromStudio,0);
  const generated=spawnSync('python3',['gpu-wan-runner.py','--dry-run'],
   {cwd:output,encoding:'utf8',timeout:10000});
  assert.equal(generated.status,0,String(generated.stderr));
  assert.match(generated.stdout,/DRY RUN verified/);
  const graph=JSON.parse(await readFile(path.join(output,'wan22-resolved-api.json'),'utf8'));
  assert.equal(graph['56'].inputs.image,'scene-first-frame.jpg');
  assert.deepEqual(graph['55'].inputs.start_image,['56',0]);
  assert.match(await readFile(path.join(output,'README.txt'),'utf8'),/GPU/);
  assert.ok((await stat(path.join(output,'scene-first-frame.jpg'))).size>1000);
  assert.throws(()=>k.manifest({...model,id:'invalid'},0),/проект/);
  await assert.rejects(k.pack(model,0,new Uint8Array(900),'jpg',pyRunner),/1 КБ/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('safe source gate prevents archive animation from masquerading as real documentary newsreel',()=>{
 const generated={source:'original-illustration',format:'png',path:'/generated.png'};
 assert.equal(wanSourceGate(generated).requiresReconstructionLabel,true);
 assert.throws(()=>wanSourceGate({source:'commons',format:'jpg'}),/Archive/);
 assert.throws(()=>wanSourceGate({source:'commons-video',format:'mp4'}),/original/);
 assert.throws(()=>wanSourceGate({source:'uploaded',format:'jpg'}),/Archive/);
 assert.equal(wanSourceGate({source:'uploaded',format:'jpg'},{manualDeclaration:true}).source,'uploaded');
 assert.throws(()=>wanSourceGate({source:'original-illustration',format:'mp4'}),/JPG/);
 const meta=wanSourceMetadata(generated,{sourcePath:'/generated.png',
  motionPath:'/generated-motion.mp4',seconds:4.1});
 assert.equal(meta.source,'wan-image-to-video');
 assert.equal(meta.originSource,'original-illustration');
 assert.equal(meta.originalImagePath,'/generated.png');
 assert.equal(meta.sourceHistoricallyAuthenticVideo,false);
});
test('real moving H264 MP4 probe passes media gate, sound and wrong dimensions fail',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'wan-media-'));
 try{
  const file=path.join(dir,'generated.mp4');
  const ff=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',
   '-f','lavfi','-i','testsrc2=size=720x1280:rate=24:duration=3',
   '-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-an',file],{timeout:60000});
  assert.equal(ff.status,0,String(ff.stderr));
  const media=await probeMp4(file);
  assert.equal(media.hasAudio,false);
  assert.equal(media.codec,'h264');
  assert.equal(media.width,720);
  assert.equal(media.height,1280);
  const result=validateWanMotionMedia(media);
  assert.equal(result.aiReconstruction,true);
  assert.throws(()=>validateWanMotionMedia({...media,hasAudio:true}),/silent/);
  assert.throws(()=>validateWanMotionMedia({...media,codec:'vp9'}),/H.264/);
  assert.throws(()=>validateWanMotionMedia({...media,durationSeconds:12}),/2–7/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('website ships the Wan controls and exact secure import path but no cloud paid SDK',async()=>{
 const server=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
 const html=await readFile(new URL('../video.html',import.meta.url),'utf8');
 const ui=await readFile(new URL('../free-wan-motion-ui.js',import.meta.url),'utf8');
 const docker=await readFile(new URL('../Dockerfile',import.meta.url),'utf8');
 for(const id of ['wan-scene','wan-export','wan-import-file','wan-preview',
   'wan-confirm-reconstruction','wan-import','wan-revert','wan-own-ai','wan-status']){
  assert.ok(html.includes('id="'+id+'"'),id);
 }
 assert.match(html,/__studioWanMotionUI\?\.init/);
 assert.match(server,/bodyRoute==='wan-import'/);
 assert.match(server,/bodyRoute==='wan-revert'/);
 assert.match(server,/wanSourceGate\(old/);
 assert.match(server,/validateWanMotionMedia\(await probeMp4\(staged\)\)/);
 assert.match(server,/originalImagePath/);
 assert.match(ui,/approved','1'/);
 assert.match(ui,/\/api\/video\/render\/parallax-source/);
 assert.match(docker,/free-wan-motion-ui\.js/);
 assert.match(docker,/wan-motion-verify\.mjs/);
 assert.doesNotMatch(kitCode,/https:\/\/cloud\.comfy\.org|api\.openai\.com|stripe/);
 assert.doesNotMatch(pyRunner,/cloud\.comfy\.org|COMFY_API_KEY|hf_token/);
});

test('V26 batch ZIP validates every scene using existing real diffusion runner without GPU',async()=>{
 const kit=load(),dir=await mkdtemp(path.join(tmpdir(),'wan-batch-'));
 try{
  const frame=new Uint8Array(3000).fill(17);
  const entries=[0,1,2].map(index=>({index,bytes:frame,format:'jpg'}));
  const batch=kit.packBatch(model,entries,pyRunner);
  assert.equal(batch.manifest.scenes.length,3);
  assert.equal(batch.manifest.studioPaysGpu,false);
  assert.throws(()=>kit.packBatch(model,[entries[0],entries[0]],pyRunner),/Повтор/);
  const zip=path.join(dir,'batch.zip');await writeFile(zip,batch.bytes);
  execFileSync('python3',['-c','import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert len(z.namelist())==11; z.extractall(sys.argv[2])',zip,dir]);
  const result=spawnSync('python3',['gpu-wan-runner.py','--dry-run'],{cwd:dir,encoding:'utf8',timeout:20000});
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/BATCH VERIFIED 3 scenes DRY RUN/);
  const report=JSON.parse(await readFile(path.join(dir,'wan-batch-report.json'),'utf8'));
  assert.equal(report.length,3);assert.ok(report.every(x=>x.status==='PASS'));
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('V28 result archive is bound to project and source, accepts partial outputs, rejects corrupted bytes',()=>{
 const window={},context={window,TextEncoder,TextDecoder,Uint8Array,DataView,Error,Buffer};
 runInNewContext(zipCode,context);runInNewContext(kitCode,context);
 const k=window.__studioWanMotionKit,z=window.__studioGpuKit;
 const frame=new Uint8Array(5500);frame.set([0,0,0,24,102,116,121,112],0);
 const batch=k.packBatch(model,[0,1,2].map(index=>({index,bytes:new Uint8Array(3000),format:'jpg',sourceHash:'a'.repeat(64)})),pyRunner).manifest;
 const zip=z.zipFiles([['wan-batch.json',JSON.stringify(batch)],['animated-scene-02.mp4',frame]]);
 const got=k.readResults(zip,model);
 assert.equal(got.length,1);assert.equal(got[0].index,1);assert.equal(got[0].sourceHash,'a'.repeat(64));
 assert.throws(()=>k.readResults(zip,{...model,id:'different-project-0001'}),/другому проекту/);
 assert.throws(()=>k.readResults(z.zipFiles([['wan-batch.json',JSON.stringify(batch)],['animated-scene-09.mp4',frame]]),model),/подходящих MP4/);
 const bad=zip.slice();bad[50]^=1;
 assert.throws(()=>k.readResults(bad,model));
 assert.throws(()=>k.readResults(z.zipFiles([['wan-batch.json',JSON.stringify(batch)],['evil.py','bad']]),model),/Неизвестный/);
});
