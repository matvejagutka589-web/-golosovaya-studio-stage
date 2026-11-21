// Offline integration test of the real FLUX.2 Cloudflare API adapter.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {imagesConfigured,makeVisualPrompt,imageFormat,callImageProvider,IMAGE_MODEL,IMAGE_WIDTH,IMAGE_HEIGHT} from '../images.mjs';

const mockEnv={
 NODE_ENV:'test',STUDIO_IMAGE_GENERATION_ENABLED:'1',
 CLOUDFLARE_ACCOUNT_ID:'0123456789abcdef0123456789abcdef',
 CLOUDFLARE_API_TOKEN:'test-token-is-not-a-real-cloudflare-token-1234567890'
};
const fakeImage=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=0x273f57:s=64x96:r=1','-frames:v','1','-f','image2pipe','-vcodec','mjpeg','pipe:1'],{encoding:null,maxBuffer:2000000});
assert.equal(IMAGE_WIDTH*16,IMAGE_HEIGHT*9,'FLUX frames must be EXACTLY 9:16, not approximately vertical');
assert.equal(fakeImage.status,0,'FFmpeg must be available for image smoke');
assert.ok(fakeImage.stdout.length>200);
const fakeResp=(image,okay=true)=>({ok:okay,status:okay?200:403,headers:{get:()=>null},text:async()=>JSON.stringify(
 okay?{success:true,result:{image:image.toString('base64')}}:{success:false,errors:[{message:'Token not authorized'}]}
)});
test('disabled without explicit owner config',()=>{
 assert.equal(imagesConfigured({}),false);
 assert.equal(imagesConfigured({...mockEnv,STUDIO_IMAGE_GENERATION_ENABLED:'0'}),false);
 assert.equal(imagesConfigured(mockEnv),true);
});
test('visual prompt is 9:16, style-specific, bounded and reference-aware',()=>{
 const reference=makeVisualPrompt({kind:'reference',topic:'Заброшенная станция',style:'cinematic',world:'male investigator in brown coat'});
 const scene=makeVisualPrompt({kind:'scene',topic:'Заброшенная станция',style:'cinematic',world:'male investigator in brown coat',prompt:'detective walks past underground train'});
 assert.ok(reference.includes('Vertical 9:16'));
 assert.ok(scene.includes('reference image 0'));
 assert.ok(scene.includes('detective walks'));
 assert.ok(scene.length<=2048);
 assert.throws(()=>makeVisualPrompt({kind:'scene',topic:'station',prompt:'ok'}),/подробный/);
});
test('validated jpeg and no spoofed output',()=>{
 assert.deepEqual(imageFormat(fakeImage.stdout),{extension:'jpg',mime:'image/jpeg'});
 assert.throws(()=>imageFormat(Buffer.alloc(1500,0x41)),/неизвестный формат/);
});
test('Cloudflare multipart generation creates portrait image and sends no token to frontend',async()=>{
 let seen=false;
 const response=await callImageProvider({
  prompt:'Vertical 9:16 cinematic image of an abandoned train station',
  seed:77,env:mockEnv,
  fetcher:async(url,init)=>{
   seen=true;
   assert.equal(init.method,'POST');
   assert.equal(init.headers.Authorization,'Bearer '+mockEnv.CLOUDFLARE_API_TOKEN);
   assert.ok(url.endsWith('/ai/run/'+IMAGE_MODEL));
   assert.equal(init.body.get('width'),String(IMAGE_WIDTH));
   assert.equal(init.body.get('height'),String(IMAGE_HEIGHT));
   assert.equal(init.body.get('seed'),'77');
   assert.equal(init.body.get('input_image_0'),null);
   return fakeResp(fakeImage.stdout);
  }
 });
 assert.equal(seen,true);
 assert.deepEqual(response.format,{extension:'jpg',mime:'image/jpeg'});
 assert.equal(response.bytes.length,fakeImage.stdout.length);
});
test('reference conditioned scene passes binary image 0 below 512px',async()=>{
 const temp=await mkdtemp(path.join(os.tmpdir(),'studio-images-test-'));
 try{
  const source=path.join(temp,'reference.jpg');await writeFile(source,fakeImage.stdout);
  await callImageProvider({
   prompt:'Continue the same character and costume in a dark tunnel',
   seed:89,referenceFile:source,env:mockEnv,
   fetcher:async(_url,init)=>{
    const image=init.body.get('input_image_0');
    assert.ok(image instanceof Blob);
    assert.equal(image.type,'image/png');
    const buffer=Buffer.from(await image.arrayBuffer());
    assert.ok(buffer.length>200);
    const probe=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0','pipe:0'],{input:buffer,encoding:'utf8'});
    assert.equal(probe.status,0);
    const [w,h]=probe.stdout.trim().split(',').map(Number);
    assert.ok(w<=480&&h<=480);
    return fakeResp(fakeImage.stdout);
   }
  });
 }finally{await rm(temp,{recursive:true,force:true});}
});
test('provider errors are reported and unsafe output rejected',async()=>{
 await assert.rejects(()=>callImageProvider({prompt:'Clear portrait cinematic illustration scene',seed:4,env:mockEnv,fetcher:async()=>fakeResp(fakeImage.stdout,false)}),/Cloudflare AI 403/);
 await assert.rejects(()=>callImageProvider({prompt:'Clear portrait cinematic illustration scene',seed:4,env:mockEnv,fetcher:async()=>fakeResp(Buffer.alloc(2000,0x42))}),/неизвестный формат/);
});
