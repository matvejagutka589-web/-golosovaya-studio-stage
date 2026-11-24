// End-to-end LIVE Studio server test: actual unchanged JPG, rejected frozen MP4,
// accepted moving MP4, private preview and restoration. Synthetic moving fixture
// is NOT an AI generation; the test proves validation/integration only.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

const host=process.env.STUDIO_E2E_HOST||'http://127.0.0.1:18777';
const key=process.env.STUDIO_STAGING_ACCESS_CODE;
if(!key||key.length<24)throw Error('Isolated test code must be provided');
const projectId='qa-wan-http-'+process.pid.toString(36)+'-source';
const q=new URLSearchParams({projectId,conceptIndex:'0',sceneIndex:'0'});
const headers={'X-Video-Access':key};
const req=async(path,{method='GET',body=null,type=null}={})=>{
 const res=await fetch(host+path,{method,
  headers:{...headers,...(type?{'Content-Type':type}:{})},body});
 const bytes=Buffer.from(await res.arrayBuffer());
 const obj=res.headers.get('content-type')?.includes('json')?JSON.parse(bytes.toString()):null;
 return {ok:res.ok,status:res.status,data:obj,bytes};
};
const ff=(args)=>{
 const r=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y',...args],
  {timeout:70000,encoding:'utf8'});
 assert.equal(r.status,0,'FFmpeg fixture: '+r.stderr?.slice(-500));
};
const folder=await mkdtemp(join(tmpdir(),'studio-wan-http-qa-'));
try{
 const first=join(folder,'first.jpg'),frozen=join(folder,'fake-static.mp4'),moving=join(folder,'real-motion-fixture.mp4');
 ff(['-f','lavfi','-i','testsrc2=size=720x1280:rate=24',
  '-frames:v','1','-update','1','-q:v','3',first]);
 ff(['-loop','1','-framerate','24','-t','3','-i',first,
  '-c:v','libx264','-preset','veryfast','-crf','23','-pix_fmt','yuv420p','-an',frozen]);
 ff(['-f','lavfi','-i','testsrc2=size=720x1280:rate=24:duration=3',
  '-c:v','libx264','-preset','veryfast','-crf','23','-pix_fmt','yuv420p','-an',moving]);
 const original=await readFile(first);
 const firstUpload=await req('/api/video/render/upload?'+new URLSearchParams({projectId,kind:'clip',
  conceptIndex:'0',index:'0',ifAbsent:'1'}),{method:'POST',type:'image/jpeg',body:original});
 assert.equal(firstUpload.status,200,JSON.stringify(firstUpload.data));
 const start=await req('/api/video/render/assets?'+new URLSearchParams({projectId}));
 assert.equal(start.status,200);
 assert.ok(start.data.illustrationScenes.includes('0-0'));
 const gate=await req('/api/video/render/wan-import?'+q,{method:'POST',
  type:'video/mp4',body:await readFile(moving)});
 assert.equal(gate.status,422,'Never import a generated reconstruction without explicit review');
 const frozenTest=await req('/api/video/render/wan-import?'+q+'&approved=1&reconstruction=1',{
  method:'POST',type:'video/mp4',body:await readFile(frozen)});
 assert.equal(frozenTest.status,422,JSON.stringify(frozenTest.data));
 assert.match(frozenTest.data.error,/почти не содержит движения/);
 const stillHere=await req('/api/video/render/assets?'+new URLSearchParams({projectId}));
 assert.equal(stillHere.data.clipFormats['0-0'],'jpg');
 assert.ok(!stillHere.data.wanMotionScenes.includes('0-0'));
 const stale=await req('/api/video/render/wan-import?'+q+'&approved=1&reconstruction=1&sourceHash='+'0'.repeat(64),{
  method:'POST',type:'video/mp4',body:await readFile(moving)});
 assert.equal(stale.status,422);assert.match(stale.data.error,/Исходное изображение изменилось/);
 const sourceHash=createHash('sha256').update(original).digest('hex');
 const valid=await req('/api/video/render/wan-import?'+q+'&approved=1&reconstruction=1&sourceHash='+sourceHash,{
  method:'POST',type:'video/mp4',body:await readFile(moving)});
 assert.equal(valid.status,200,JSON.stringify(valid.data));
 assert.equal(valid.data.source,'wan-image-to-video');
 assert.equal(valid.data.preservedOriginal,true);
 assert.equal(valid.data.generatedOnStudioGpu,false);
 assert.equal(valid.data.quality.status,'PASS');
 assert.ok(valid.data.quality.samples>=12);
 const changed=await req('/api/video/render/assets?'+new URLSearchParams({projectId}));
 assert.equal(changed.data.clipFormats['0-0'],'mp4');
 assert.ok(changed.data.wanMotionScenes.includes('0-0'));
 const rendered=await req('/api/video/render/wan-preview?'+q);
 assert.equal(rendered.status,200);
 assert.ok(rendered.bytes.length>4000);
 assert.equal(rendered.bytes.toString('ascii',4,8),'ftyp');
 const back=await req('/api/video/render/wan-revert?'+q,{method:'POST'});
 assert.equal(back.status,200);
 assert.equal(back.data.restoredOriginal,true);
 const restored=await req('/api/video/render/parallax-source?'+q);
 assert.equal(restored.status,200);
 assert.deepEqual(restored.bytes,original,'original image bytes must survive the animation and revert byte-for-byte');
 const last=await req('/api/video/render/assets?'+new URLSearchParams({projectId}));
 assert.equal(last.data.clipFormats['0-0'],'jpg');
 assert.equal(last.data.wanMotionScenes.length,0);
 const external=join(folder,'external-format.mp4');
 ff(['-f','lavfi','-i','testsrc2=size=480x864:rate=16:duration=3',
  '-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-an',external]);
 const strict=await req('/api/video/render/wan-import?'+q+'&approved=1&reconstruction=1',{
  method:'POST',type:'video/mp4',body:await readFile(external)});
 assert.equal(strict.status,422);
 const normalized=await req('/api/video/render/wan-import?'+q+'&approved=1&reconstruction=1&normalizeExternal=1',{
  method:'POST',type:'video/mp4',body:await readFile(external)});
 assert.equal(normalized.status,200,JSON.stringify(normalized.data));
 assert.equal(normalized.data.normalizedExternal,true);
 const externalQuality=await req('/api/video/render/wan-quality?'+q);
 assert.equal(externalQuality.data.engine,'external-ai-claimed-unverified');
 const finalRevert=await req('/api/video/render/wan-revert?'+q,{method:'POST'});
 assert.equal(finalRevert.status,200);
 const finalImage=await req('/api/video/render/parallax-source?'+q);
 assert.deepEqual(finalImage.bytes,original);

 console.log('VERIFIED END-TO-END: image import → frozen movie REJECT → moving movie PASS → private preview → exact-byte restore');
 console.log(JSON.stringify({imageBytes:original.length,fakeRejected:frozenTest.status,
  acceptedCodec:'h264',verifiedSeconds:valid.data.duration,
  status:valid.data.quality.status,motionP90:valid.data.quality.p90Difference,
  movieBytes:rendered.bytes.length,restoredBytes:restored.bytes.length,zeroPaidAI:true},null,2));
}catch(e){console.error(e);process.exitCode=1;}
finally{await rm(folder,{force:true,recursive:true});}
