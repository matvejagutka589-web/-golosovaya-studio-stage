import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {
 videoConfigured,imageDataUri,makeVideoRequest,safeVideoUrl,callVideoProvider,
 downloadVideo,VIDEO_MODEL,VIDEO_DURATION,VIDEO_ESTIMATED_COST_USD
} from '../video-provider.mjs';
const env={
 STUDIO_VIDEO_GENERATION_ENABLED:'1',
 CLOUDFLARE_ACCOUNT_ID:'0123456789abcdef0123456789abcdef',
 CLOUDFLARE_API_TOKEN:'test-token-for-mocked-video-only-123456789000'
};
const url='https://video.cf.vidu.com/infer/tasks/creation-01/video.mp4';
function asset(fmt){
 const args=fmt==='mp4'?['-f','lavfi','-i','color=c=0x192b38:s=288x512:r=12','-t','1','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+frag_keyframe+empty_moov','-f','mp4','pipe:1']:
 ['-f','lavfi','-i','color=c=0x192b38:s=64x96:r=1','-frames:v','1','-f','image2pipe','-vcodec','mjpeg','pipe:1'];
 const out=spawnSync('ffmpeg',['-hide_banner','-loglevel','error',...args],{maxBuffer:4000000});
 assert.equal(out.status,0,'ffmpeg must generate test '+fmt);
 return out.stdout;
}
test('video provider never starts unless explicitly configured',()=>{
 assert.equal(videoConfigured({}),false);
 assert.equal(videoConfigured({...env,STUDIO_VIDEO_GENERATION_ENABLED:'0'}),false);
 assert.equal(videoConfigured(env),true);
 assert.equal(VIDEO_DURATION,5);
 assert.equal(VIDEO_ESTIMATED_COST_USD,0.30);
});
test('binary reference image is encoded as protected base64 and used with correct Vidu parameters',async()=>{
 const jpg=asset('jpg');
 const encoded=imageDataUri(jpg);
 assert.ok(encoded.startsWith('data:image/jpeg;base64,'));
 const payload=makeVideoRequest({image:jpg,prompt:'Woman turns towards the doorway and begins walking'});
 assert.equal(payload.model,VIDEO_MODEL);
 assert.equal(payload.input.duration,5);
 assert.equal(payload.input.resolution,'720p');
 assert.equal(payload.input.audio,false);
 assert.equal(payload.input.start_image,encoded);
 const folder=await mkdtemp(path.join(os.tmpdir(),'gstudio-motion-test-'));
 try{
  const file=path.join(folder,'image.jpg');await writeFile(file,jpg);
  const result=await callVideoProvider({referenceFile:file,prompt:'Woman turns towards the doorway and begins walking',env,
   fetcher:async(endpoint,init)=>{
    assert.ok(endpoint.endsWith('/ai/run'));
    assert.equal(init.method,'POST');
    assert.equal(init.headers.Authorization,'Bearer '+env.CLOUDFLARE_API_TOKEN);
    const p=JSON.parse(init.body);
    assert.equal(p.model,'vidu/q3-turbo');
    assert.equal(p.input.audio,false);
    assert.ok(p.input.start_image.startsWith('data:image/jpeg;base64,'));
    return {ok:true,status:200,text:async()=>JSON.stringify({state:'Completed',result:{video:url}})};
   }
  });
  assert.equal(result.model,VIDEO_MODEL);
  assert.equal(result.url,url);
 }finally{await rm(folder,{recursive:true,force:true});}
});
test('malicious remote video URLs are never fetched',()=>{
 for(const bad of ['http://video.cf.vidu.com/video.mp4','https://localhost/test.mp4','https://video.cf.vidu.com.evil.com/a.mp4','https://example.com/a.mp4','file:///etc/passwd','https://user:password@video.cf.vidu.com/a.mp4']){
  assert.throws(()=>safeVideoUrl(bad));
 }
 assert.equal(safeVideoUrl(url),url);
});
test('MP4 downloads are validated and bounded; no redirects to unexpected hosts',async()=>{
 const bytes=asset('mp4');
 const ResponseClass=Response;
 const received=await downloadVideo(url,{fetcher:async(dest,init)=>{
  assert.equal(dest,url);assert.equal(init.redirect,'manual');
  return new ResponseClass(bytes,{status:200,headers:{'Content-Type':'video/mp4'}});
 }});
 assert.ok(received.equals(bytes));
 await assert.rejects(()=>downloadVideo(url,{fetcher:async()=>new ResponseClass('redirect',{status:302,headers:{Location:'http://127.0.0.1/'}})}),/безопасно/);
 await assert.rejects(()=>downloadVideo(url,{fetcher:async()=>new ResponseClass('not a video'.repeat(150),{status:200})}),/не MP4/);
});
test('no API charge when the reference image or motion prompt is invalid',async()=>{
 let called=false;
 await assert.rejects(()=>callVideoProvider({referenceFile:'/nonexistent/image.jpg',prompt:'A woman makes a sharp left turn',env,fetcher:async()=>{called=true;}}));
 assert.equal(called,false);
 assert.throws(()=>makeVideoRequest({image:asset('jpg'),prompt:'bad'}),/движение/);
});
