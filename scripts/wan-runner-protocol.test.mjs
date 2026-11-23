// Full local ComfyUI PROTOCOL integration, not fake image-to-video inference.
// Exercises actual exported Python worker with a mocked localhost ComfyUI:
// portrait JPEG upload, start_image wiring, two candidate jobs, selecting
// a moving video over a frozen one, FFprobe verification and no cloud calls.
// The artificial fixtures never claim to be real diffusion model output.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp,writeFile,readFile,rm,copyFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync,spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {probeMp4} from '../client-deliverables.mjs';
const worker=fileURLToPath(new URL('../gpu-wan-runner.py',import.meta.url));
const runFF=(args,timeout=45000)=>{
 const r=spawnSync('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-y',...args],
  {encoding:'utf8',timeout});
 assert.equal(r.status,0,String(r.stderr).slice(-650));
};
const processPython=(args,cwd,timeoutMs=110000)=>new Promise((resolve,reject)=>{
 const p=spawn('python3',[join(cwd,'gpu-wan-runner.py'),...args],{
  cwd,stdio:['ignore','pipe','pipe'],env:{...process.env,HTTP_PROXY:'http://127.0.0.1:9'}});
 let stdout='',stderr='';
 p.stdout.on('data',x=>stdout=(stdout+String(x)).slice(-12000));
 p.stderr.on('data',x=>stderr=(stderr+String(x)).slice(-12000));
 let done=false;
 const timer=setTimeout(()=>{p.kill('SIGKILL');if(!done){done=true;reject(Error('Wan mock worker timed out'))}},timeoutMs);
 p.once('error',e=>{if(done)return;done=true;clearTimeout(timer);reject(e)});
 p.once('close',code=>{if(done)return;done=true;clearTimeout(timer);resolve({code,stdout,stderr})});
});
const collect=req=>new Promise((resolve,reject)=>{
 let size=0;const chunks=[];
 req.on('data',b=>{size+=b.length;if(size>5*1024*1024){reject(Error('Mock received too much'));req.destroy()}else chunks.push(b)});
 req.on('end',()=>resolve(Buffer.concat(chunks)));
 req.on('error',reject);
});
const createMock=(staticBytes,movingBytes)=>{
 const submissions=[],uploads=[],views=[],allRequests=[];
 let sendRedirect=false;
 const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  allRequests.push(url.pathname);
  const reply=(status,data,type='application/json')=>{
   const bytes=Buffer.isBuffer(data)?data:Buffer.from(JSON.stringify(data));
   res.writeHead(status,{'Content-Type':type,'Content-Length':bytes.length});res.end(bytes);
  };
  try{
   if(url.pathname==='/upload/image'&&req.method==='POST'){
    if(sendRedirect){res.writeHead(302,{Location:'https://example.com/steal-client-photo'});res.end();return;}
    const body=await collect(req);
    assert.ok(body.includes(Buffer.from([255,216,255])), 'real JPG uploaded through multipart');
    assert.match(String(req.headers['content-type']),/multipart\/form-data/);
    uploads.push(body.length);
    return reply(200,{name:'input_cosmonaut.jpg',subfolder:'',type:'input'});
   }
   if(url.pathname==='/prompt'&&req.method==='POST'){
    const data=JSON.parse((await collect(req)).toString('utf8'));
    const graph=data.prompt;
    assert.equal(graph['56'].inputs.image,'input_cosmonaut.jpg');
    assert.deepEqual(graph['55'].inputs.start_image,['56',0]);
    assert.equal(graph['55'].class_type,'Wan22ImageToVideoLatent');
    assert.equal(graph['58'].class_type,'SaveVideo');
    assert.match(graph['6'].inputs.text,/four seconds|four-second|Four Seconds/i);
    const id='11111111-2222-3333-4444-00000000000'+(submissions.length+1);
    submissions.push({id,seed:graph['3'].inputs.seed,graph});
    return reply(200,{prompt_id:id,number:submissions.length-1,node_errors:{}});
   }
   if(url.pathname.startsWith('/history/')&&req.method==='GET'){
    const id=url.pathname.slice('/history/'.length);
    const idx=submissions.findIndex(s=>s.id===id);
    if(idx<0)return reply(200,{});
    const name=idx===0?'frozen.mp4':'moving.mp4';
    return reply(200,{[id]:{status:{status_str:'success',completed:true},
     outputs:{'58':{videos:[{filename:name,subfolder:'video',type:'output'}]}}}});
   }
   if(url.pathname==='/view'&&req.method==='GET'){
    const name=url.searchParams.get('filename');
    if(!['frozen.mp4','moving.mp4'].includes(name))return reply(404,{error:'unknown file'});
    views.push(name);
    return reply(200,name==='frozen.mp4'?staticBytes:movingBytes,'video/mp4');
   }
   return reply(404,{error:'unknown local path'});
  }catch(error){return reply(500,{error:String(error.message||error)})}
 });
 return {server,submissions,uploads,views,allRequests,setRedirect(v){sendRedirect=v;}};
};
test('local Wan worker handles two ComfyUI submissions, rejects frozen candidate, selects moving one and never calls outside GPU', {timeout:140000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'studio-wan-comfy-proto-'));
 let mock=null;
 try{
  const source=join(dir,'scene-first-frame.jpg');
  const frozen=join(dir,'frozen.mp4'),motion=join(dir,'moving.mp4');
  runFF(['-f','lavfi','-i','testsrc2=size=720x1280:rate=1',
   '-frames:v','1','-update','1','-q:v','4',source]);
  runFF(['-f','lavfi','-i','color=c=gray:s=720x1280:r=24:d=3',
   '-an','-c:v','libx264','-preset','veryfast','-crf','24',frozen]);
  runFF(['-f','lavfi','-i','testsrc2=s=720x1280:r=24:d=3',
   '-an','-c:v','libx264','-preset','veryfast','-crf','24',motion]);
  await copyFile(worker,join(dir,'gpu-wan-runner.py'));
  const prompt='Animate the visible character moving independently of the camera over four seconds. This is an artistic historical reconstruction, not archival video.';
  const graph={
   '3':{class_type:'KSampler',inputs:{seed:92345}},
   '6':{class_type:'CLIPTextEncode',inputs:{text:prompt}},
   '37':{class_type:'UNETLoader',inputs:{unet_name:'wan2.2_ti2v_5B_fp16.safetensors'}},
   '55':{class_type:'Wan22ImageToVideoLatent',inputs:{start_image:['56',0]}},
   '56':{class_type:'LoadImage',inputs:{image:'scene-first-frame.jpg'}},
   '58':{class_type:'SaveVideo',inputs:{filename_prefix:'video/wan'}}
  };
  const manifest={
   schema:'golosovaya-wan-motion-v1',model:'Wan2.2-TI2V-5B',studioPaysGpu:false,
   inputFile:'scene-first-frame.jpg',outputFile:'animated-scene-01.mp4',
   prompt,seed:92345,frames:97
  };
  await writeFile(join(dir,'motion-manifest.json'),JSON.stringify(manifest));
  await writeFile(join(dir,'wan22-api-workflow.json'),JSON.stringify(graph));
  const fake=createMock(await readFile(frozen),await readFile(motion));mock=fake.server;
  await new Promise(resolve=>mock.listen(0,'127.0.0.1',resolve));
  const port=mock.address().port;
  const r=await processPython(['--host','127.0.0.1','--port',String(port),'--candidates','2'],dir);
  assert.equal(r.code,0,r.stderr+'\n'+r.stdout);
  assert.equal(fake.uploads.length,1,'original first frame should be uploaded exactly once');
  assert.equal(fake.submissions.length,2,'explicit approval authorizes exactly two generations');
  assert.notEqual(fake.submissions[0].seed,fake.submissions[1].seed,'change only seed between candidates');
  assert.deepEqual(fake.views,['frozen.mp4','moving.mp4']);
  const report=JSON.parse(await readFile(join(dir,'wan-candidate-review.json'),'utf8'));
  assert.equal(report.selectedCandidate,2,JSON.stringify(report));
  assert.equal(report.attempts,2);
  assert.equal(report.allCandidates[0].motion.frozen,true);
  assert.equal(report.allCandidates[1].motion.frozen,false);
  assert.equal(report.verifiedArtisticQuality,false);
  assert.equal(report.automaticPaidProviderCharges,false);
  const video=await probeMp4(join(dir,'animated-scene-01.mp4'));
  assert.equal(video.codec,'h264');
  assert.equal(video.width,720);assert.equal(video.height,1280);
  assert.equal(video.hasAudio,false);
  assert.ok(video.durationSeconds>2.5&&video.durationSeconds<3.5);
  assert.ok(fake.allRequests.every(x=>['/upload/image','/prompt','/view'].includes(x)||x.startsWith('/history/')));
  fake.setRedirect(true);
  const blocked=await processPython(['--host','127.0.0.1','--port',String(port),'--candidates','1'],dir);
  assert.notEqual(blocked.code,0,'must NEVER follow external redirects');
  assert.match(blocked.stderr,/redirected|denied/i);
  const evil=await processPython(['--host','example.com','--port',String(port)],dir);
  assert.notEqual(evil.code,0);
  assert.match(evil.stderr,/LOCAL|local/i);
 }finally{
  if(mock)await new Promise(resolve=>mock.close(resolve));
  await rm(dir,{recursive:true,force:true});
 }
});
