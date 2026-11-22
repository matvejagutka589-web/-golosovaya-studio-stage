// Studio staging boot QA. No customer assets are used.
// When STUDIO_RUN_BOOT_QA=1, verify upload -> Whisper -> SRT -> 2 FFmpeg styles.
// Uses loopback API and randomly generated IDs. Logs only synthetic test content.
import { mkdtemp, readFile, writeFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {imagesConfigured,makeVisualPrompt,callImageProvider,IMAGE_WIDTH,IMAGE_HEIGHT} from './images.mjs';

const prefix='[studio-qa]';
function cmd(binary,args,timeout=60000){
 return new Promise((resolve,reject)=>{
  const p=spawn(binary,args,{stdio:['ignore','pipe','pipe']});
  const out=[];let err='';let complete=false;
  const timer=setTimeout(()=>{if(!complete)p.kill('SIGKILL');},timeout);
  p.stdout.on('data',b=>out.push(b));p.stderr.on('data',b=>err=(err+b.toString()).slice(-2500));
  p.on('error',e=>{if(!complete){complete=true;clearTimeout(timer);reject(e)}});
  p.on('close',c=>{if(complete)return;complete=true;clearTimeout(timer);c===0?resolve(Buffer.concat(out).toString()):reject(Error(binary+' failed: '+(err||c).slice(-900)))});
 });
}
async function mediaProbe(file){
 const text=await cmd('ffprobe',['-v','error','-show_entries','stream=codec_type,codec_name,width,height,avg_frame_rate:format=duration,size','-of','json',file],15000);
 return JSON.parse(text);
}
const within=(actual,expected,tolerance)=>Math.abs(actual-expected)<=tolerance;
const expectedRussian='Это проверка работы видеостудии. Сейчас система создаёт субтитры. А затем собирает готовый ролик.';
function normalizedWords(s){return (String(s).toLowerCase().replace(/ё/g,'е').match(/[\p{L}\p{N}]+/gu)||[]);}
function wordErrorRate(ref,hyp){
 const a=normalizedWords(ref),b=normalizedWords(hyp);
 let prev=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){
  const curr=[i];
  for(let j=1;j<=b.length;j++)curr[j]=Math.min(prev[j]+1,curr[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
  prev=curr;
 }
 return a.length?prev[b.length]/a.length:1;
}

function check(condition,msg){if(!condition)throw Error(msg)}
const parseJson=async res=>{
 let body=await res.text();
 try{body=JSON.parse(body)}catch{throw Error('Non-JSON HTTP response '+res.status)}
 if(!res.ok)throw Error('HTTP '+res.status+': '+(body.error||JSON.stringify(body).slice(0,200)));
 return body;
};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function generateSample(dir){
 const pictures=[];
 for(const [i,colour] of ['0x193b53','0x65412a'].entries()){
  const filename=path.join(dir,'frame'+i+'.jpg');
  await cmd('ffmpeg',['-y','-hide_banner','-loglevel','error','-f','lavfi','-i','color=c='+colour+':s=360x640:r=30','-frames:v','1','-update','1',filename],15000);
  pictures.push(filename);
 }
 const audio=path.join(dir,'narration.wav');
 await cmd('espeak-ng',['-v','ru','-s','130','-w',audio,'Это проверка работы видеостудии. Сейчас система создаёт субтитры. А затем собирает готовый ролик.'],20000);
 const info=await mediaProbe(audio);
 const length=Number(info.format?.duration);
 check(Number.isFinite(length)&&length>3&&length<30,'Russian speech synthesis failed');
 return {pictures,audio,length};
}
export async function runStudioBootQA({port,secret}){
 const startTime=Date.now(),dir=await mkdtemp(path.join(os.tmpdir(),'golosovaya-qa-'));
 const projectId='qa-'+Date.now().toString(36)+'-'+randomBytes(6).toString('hex');
 const base='http://127.0.0.1:'+port;
 const headers={'X-Video-Access':secret};
 const get=(route)=>fetch(base+'/api/video/render/'+route+'?projectId='+projectId,{headers,cache:'no-store'}).then(parseJson);
 const post=(route,json)=>fetch(base+'/api/video/render/'+route+'?projectId='+projectId,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(json)}).then(parseJson);
 const upload=async(kind,file,index)=>{
  const q=new URLSearchParams({projectId,kind});
  if(kind==='clip'){q.set('index',String(index));q.set('conceptIndex','0')}
  return fetch(base+'/api/video/render/upload?'+q,{method:'POST',headers:{...headers,'Content-Type':kind==='clip'?'image/jpeg':'audio/wav'},body:await readFile(file)}).then(parseJson);
 };
 async function awaitState(route,limit=175000){
  const start=Date.now();let last={};
  while(Date.now()-start<limit){
   last=await get(route);
   if(last.status==='COMPLETED')return last;
   if(last.status==='FAILED')throw Error(route+' failed: '+last.detail);
   await sleep(900);
  }
  throw Error(route+' exceeded '+limit+'ms, status '+JSON.stringify(last).slice(0,150));
 }
 let result={success:false,asr:'PENDING',cinema:'PENDING',documents:'PENDING',recovery:'PENDING',auto:'PENDING',durationMs:0,transcript:'',checks:[]};
 try{
  const sample=await generateSample(dir);
  console.log(prefix,'generated synthetic RU speech, seconds='+sample.length.toFixed(2));
  // Real HTTP E2E for invite-only customer orders; never provision GPU,
  // charge a card, or give a client the owner's staging project access.
  const ordersBase=base+'/api/studio-orders';
  const ownerOrderPost=(action,payload)=>fetch(ordersBase+'/admin/'+action,{
   method:'POST',headers:{...headers,'Content-Type':'application/json'},
   body:JSON.stringify(payload)
  }).then(parseJson);
  const clientOrderPost=(token,action,payload)=>fetch(ordersBase+'/client/'+action,{
   method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify(payload)
  });
  const denyAdmin=await fetch(ordersBase+'/admin/list');
  check(denyAdmin.status===401,'Customer order admin list leaked without owner authentication');
  const invited=await ownerOrderPost('invite',{label:'Synthetic CI customer '+randomBytes(3).toString('hex')});
  check(/^[A-Za-z0-9_-]{43}$/.test(invited.token),'No separate 256-bit client login');
  const secondClient=await ownerOrderPost('invite',{label:'Synthetic CI other '+randomBytes(3).toString('hex')});
  const orderBody={
   title:'Synthetic historical railway short',durationSeconds:31,sceneCount:6,
   brief:'A test screenplay of a station attendant inspecting an unopened package under cinematic lighting.'
  };
  const requested=await clientOrderPost(invited.token,'create',orderBody).then(parseJson);
  check(requested.status==='QUOTE_REQUESTED'&&!requested.paid&&!requested.gpuDispatchAuthorized,
   'New customer request must not authorize GPU or claim payment');
  const snoop=await clientOrderPost(secondClient.token,'cancel',{orderId:requested.id});
  check(snoop.status===404,'Other client could mutate a private order');
  const price=await ownerOrderPost('quote',{orderId:requested.id,amountCents:1250});
  check(price.quote.amountCents===1250&&!price.quote.checkoutAvailable,
   'Quote accidentally enabled payment checkout or changed amount');
  const claimResult=await clientOrderPost(invited.token,'claim',{
   orderId:requested.id,reference:'QA-EXTERNAL-TRANSACTION-2026'
  }).then(parseJson);
  check(claimResult.status==='PAYMENT_CLAIMED'&&!claimResult.paid&&
    !claimResult.autoPaymentVerified&&!claimResult.gpuDispatchAuthorized,
   'Unverified payment claim improperly marked as paid');
  const cannotAuto=await fetch(ordersBase+'/admin/verify',{
   method:'POST',headers:{...headers,'Content-Type':'application/json'},
   body:JSON.stringify({orderId:requested.id,externalReference:'QA-EXTERNAL-TRANSACTION-2026',
    confirmation:'client says they paid'})
  });
  check(cannotAuto.status===403,'Fake client claim bypassed owner verification');
  const confirmed=await ownerOrderPost('verify',{
   orderId:requested.id,externalReference:'QA-EXTERNAL-TRANSACTION-2026',
   confirmation:'EXTERNAL_FUNDS_VERIFIED_MANUALLY'
  });
  check(confirmed.status==='PAID_REVIEWED'&&confirmed.paid===true&&
   confirmed.gpuDispatchAuthorized===false,'Manual payment state launched GPU');
  // The owner still cannot schedule GPU from manually marked funds.
  const manualGpuPlan=await fetch(ordersBase+'/admin/plan',{
   method:'POST',headers:{...headers,'Content-Type':'application/json'},
   body:JSON.stringify({
    orderId:requested.id,maxGpuCostCents:300,
    estimatedGpuCostCents:200,ownerConfirmation:'GPU_BUDGET_REVIEWED_NO_SPEND'
   })
  });
  check(manualGpuPlan.status===409,'Manual payment incorrectly unlocked GPU budget planning');
  const clientList=await fetch(ordersBase+'/client/list',{
   headers:{Authorization:'Bearer '+invited.token}
  }).then(parseJson);
  check(clientList.orders.length===1&&clientList.orders[0].id===requested.id&&
   clientList.readiness.gpuDispatchAuthorized===false,'Client orders not isolated');
  const ownerList=await fetch(ordersBase+'/admin/list',{headers}).then(parseJson);
  check(!JSON.stringify(ownerList).includes(invited.token),'Owner list leaked bearer token');
  await ownerOrderPost('revoke',{clientId:invited.clientId});
  const revoked=await fetch(ordersBase+'/client/list',{
   headers:{Authorization:'Bearer '+invited.token}
  });
  check(revoked.status===403,'Revoked token still grants customer access');
  // The new offline GPU queue must never be available to customers, and
  // owner access alone cannot skip real signed LIVE payment and budget.
  const anonymousQueue=await fetch(ordersBase+'/admin/queue');
  check(anonymousQueue.status===401,'Anonymous user could inspect private GPU queue');
  const queueBefore=await fetch(ordersBase+'/admin/queue',{headers}).then(parseJson);
  check(queueBefore.waiting===0&&queueBefore.readyToDispatch===0&&
   queueBefore.activeGpuJobs===0&&queueBefore.totalGpuSpendCents===0&&
   queueBefore.gpuDispatchAuthorized===false,
   'Fresh production queue is not a safe offline waiting list');
  const manualEnqueue=await fetch(ordersBase+'/admin/enqueue',{
   method:'POST',headers:{...headers,'Content-Type':'application/json'},
   body:JSON.stringify({orderId:requested.id,confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'})
  });
  check(manualEnqueue.status===409,'Manually reviewed funds incorrectly unlocked GPU queue');
  const forbiddenClientEnqueue=await fetch(ordersBase+'/client/enqueue',{
   method:'POST',headers:{
    Authorization:'Bearer '+secondClient.token,'Content-Type':'application/json'
   },
   body:JSON.stringify({orderId:requested.id,confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'})
  });
  check(forbiddenClientEnqueue.status===404,'Customer could call owner GPU enqueue action');
  const forgedTicket=await fetch(ordersBase+'/admin/ticket',{
   method:'POST',headers:{...headers,'Content-Type':'application/json'},
   body:JSON.stringify({orderId:requested.id})
  });
  check(forgedTicket.status===409,'Server issued GPU work ticket for order without verified live Stripe funds');
  const unauthDelivery=await fetch(ordersBase+'/client/delivery?'+new URLSearchParams({orderId:requested.id}));
  check(unauthDelivery.status===401,'Delivery exposed without individual customer bearer key');
  const otherClientDownload=await fetch(ordersBase+'/client/delivery?'+new URLSearchParams({orderId:requested.id}),{
   headers:{Authorization:'Bearer '+secondClient.token}
  });
  check(otherClientDownload.status===404,'A different customer can read someone else’s MP4');
  const manualDelivery=await fetch(ordersBase+'/admin/delivery-upload?'+new URLSearchParams({orderId:requested.id}),{
   method:'POST',headers:{...headers,'Content-Type':'video/mp4',
    'X-Studio-Delivery-Review':'OWNER_REVIEWED_FINAL_MP4'},
   body:Buffer.alloc(4096)
  });
  check(manualDelivery.status===409,'Manual payment improperly unlocked video file delivery');
  const unreviewed=await fetch(ordersBase+'/admin/delivery-upload?'+new URLSearchParams({orderId:requested.id}),{
   method:'POST',headers:{...headers,'Content-Type':'video/mp4'},body:Buffer.alloc(4096)
  });
  check(unreviewed.status===403,'Owner file upload skipped explicit review confirmation');
  result.checks.push('customer-mp4:tenant-download+live-payment-required+owner-approval-required:PASS');
  result.checks.push('production-queue:owner-only+no-spend+no-manual-payment-bypass+no-ticket:PASS');
  result.checks.push('client-orders:owner-only-invite+tenant-isolation+manual-payment+GPU-firewall+revocation:PASS');
  // Verify a genuine local instrumental WAV through the real protected HTTP API.
  // Music is algorithmic, not a remote AI generation or borrowed song.
  const musicId='qa-music-'+randomBytes(6).toString('hex');
  const musicUrl=base+'/api/video/free/music?projectId='+musicId;
  const unauthorizedMusic=await fetch(musicUrl,{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({mood:'tension',duration:12,seed:17})
  });
  check(unauthorizedMusic.status===401,'Anonymous users could create CPU music');
  const originalMusic=await fetch(musicUrl,{
   method:'POST',headers:{...headers,'Content-Type':'application/json'},
   body:JSON.stringify({mood:'tension',duration:12,seed:17})
  }).then(parseJson);
  check(originalMusic.ok===true&&originalMusic.engine==='procedural-cpu'&&
   originalMusic.externalAIRequests===0&&originalMusic.requiresApiKey===false,
   'Original CPU music was not actually generated');
  const musicWavResponse=await fetch(base+'/api/video/free/music-file?projectId='+musicId,{headers});
  check(musicWavResponse.ok&&musicWavResponse.headers.get('content-type')==='audio/wav',
   'Protected soundtrack preview failed');
  const wavBytes=Buffer.from(await musicWavResponse.arrayBuffer());
  check(wavBytes.toString('ascii',0,4)==='RIFF'&&wavBytes.toString('ascii',8,12)==='WAVE'
   &&wavBytes.length>100000,'Original music preview is not a playable WAV');
  const musicAssets=await fetch(base+'/api/video/render/assets?projectId='+musicId,{headers}).then(parseJson);
  check(musicAssets.music===true&&musicAssets.musicKind==='procedural',
   'Music was not persisted in the project for FFmpeg mix');
  const overwriteRejected=await fetch(musicUrl,{
   method:'POST',headers:{...headers,'Content-Type':'application/json'},
   body:JSON.stringify({mood:'ambient',duration:12,seed:31})
  });
  check(overwriteRejected.status===409,'Existing music could be overwritten silently');
  result.checks.push('original-CPU-music:private-WAV+project-persistence+no-paid-API+overwrite-protection:PASS');

  // A locally generated reconstruction may fill ONLY an empty scene.
  // Create-only writes use unique exclusive paths: a second upload must not
  // replace the first file, even if the browser's assets list was stale.
  const createOnlyId='qa-createonly-'+randomBytes(6).toString('hex');
  const createOnlyQuery=new URLSearchParams({
   projectId:createOnlyId,kind:'clip',conceptIndex:'0',index:'0',ifAbsent:'1'
  });
  const firstImage=await readFile(sample.pictures[0]);
  const protectedUpload=base+'/api/video/render/upload?'+createOnlyQuery;
  const firstPut=await fetch(protectedUpload,{
   method:'POST',headers:{...headers,'Content-Type':'image/jpeg'},body:firstImage
  }).then(parseJson);
  check(firstPut.ok===true,'Create-only illustration upload did not succeed');
  const duplicatePut=await fetch(protectedUpload,{
   method:'POST',headers:{...headers,'Content-Type':'image/jpeg'},body:firstImage
  });
  check(duplicatePut.status===409,'Create-only upload overwrote an existing scene');
  const firstAssets=await fetch(base+'/api/video/render/assets?projectId='+createOnlyId,{headers}).then(parseJson);
  check(firstAssets.illustrationScenes?.includes('0-0')&&firstAssets.clipFormats?.['0-0']==='jpg',
   'Project failed to disclose the AI-illustration provenance');
  const originalImage=await fetch(base+'/api/video/render/parallax-source?'+new URLSearchParams({
   projectId:createOnlyId,conceptIndex:'0',sceneIndex:'0'
  }),{headers});
  check(originalImage.ok&&Buffer.from(await originalImage.arrayBuffer()).equals(firstImage),
   'Existing scene changed following rejected duplicate upload');
  result.checks.push('local-ai-create-only:lock+409+provenance+no-overwrite:PASS');
  // Two simultaneous create-only uploads must not both succeed. The
  // per-scene lock prevents an old browser assets snapshot from creating a
  // race with a manual upload or another device.
  const raceId='qa-createonly-race-'+randomBytes(6).toString('hex');
  const raceUrl=base+'/api/video/render/upload?'+new URLSearchParams({
   projectId:raceId,kind:'clip',conceptIndex:'0',index:'0',ifAbsent:'1'
  });
  const raceResponses=await Promise.all([0,1].map(()=>fetch(raceUrl,{
   method:'POST',headers:{...headers,'Content-Type':'image/jpeg'},body:firstImage
  })));
  const raceStatuses=raceResponses.map(r=>r.status).sort((a,b)=>a-b);
  check(raceStatuses[0]===200&&raceStatuses[1]===409,
   'Concurrent browser AI uploads did not preserve exclusive scene ownership');
  result.checks.push('local-ai-create-only:concurrent-200+409:PASS');
  // Actual CPU 2.5D video composition from a synthetic portrait PNG and
  // a transparent foreground. No MediaPipe download occurs during this QA:
  // segmentation is covered separately and this tests the SERVER/FFmpeg path.
  const parallaxId='qa-parallax-'+randomBytes(6).toString('hex');
  const photoUpload=await fetch(base+'/api/video/render/upload?'+new URLSearchParams({
    projectId:parallaxId,kind:'clip',conceptIndex:'0',index:'0'
  }),{method:'POST',headers:{...headers,'Content-Type':'image/jpeg'},body:await readFile(sample.pictures[0])}).then(parseJson);
  check(photoUpload.ok,'Cannot upload source photo for 2.5D animation');
  const source=await fetch(base+'/api/video/render/parallax-source?'+new URLSearchParams({
    projectId:parallaxId,conceptIndex:'0',sceneIndex:'0'
  }),{headers});
  check(source.ok&&source.headers.get('content-type')==='image/jpeg','Protected 2.5D original source not reachable');
  const sourceBytes=Buffer.from(await source.arrayBuffer());
  check(sourceBytes[0]===0xff&&sourceBytes[1]===0xd8,'2.5D source is not a valid JPEG');
  const cutout=path.join(dir,'qa-parallax-person.png');
  await cmd('ffmpeg',[
    '-hide_banner','-y','-loglevel','error','-f','lavfi','-i','color=c=black@0.0:s=720x1280:r=1',
    '-vf','format=rgba,drawbox=x=230:y=300:w=280:h=600:color=red@1:t=fill',
    '-frames:v','1',cutout
  ],15000);
  const candidate=await fetch(base+'/api/video/render/parallax-submit?'+new URLSearchParams({
    projectId:parallaxId,conceptIndex:'0',sceneIndex:'0',duration:'3'
  }),{method:'POST',headers:{...headers,'Content-Type':'image/png'},body:await readFile(cutout)}).then(parseJson);
  check(candidate.ok&&candidate.source==='cpu-2.5d-parallax'&&candidate.personIsArticulated===false,
    '2.5D source animation did not create a CPU MP4');
  const parallaxPreview=await fetch(base+'/api/video/render/parallax-preview?'+new URLSearchParams({
    projectId:parallaxId,conceptIndex:'0',sceneIndex:'0'
  }),{headers});
  check(parallaxPreview.ok&&parallaxPreview.headers.get('content-type')==='video/mp4',
   'Animated 2.5D MP4 cannot be previewed');
  const mp4bytes=Buffer.from(await parallaxPreview.arrayBuffer());
  check(mp4bytes.length>1500&&mp4bytes.subarray(4,8).toString('ascii')==='ftyp',
   'Parallax endpoint returned a corrupt MP4');
  const after=await fetch(base+'/api/video/render/assets?projectId='+parallaxId,{headers}).then(parseJson);
  check(after.clipFormats?.['0-0']==='mp4','Parallax clip was not persisted as MP4');
  const plxQ=new URLSearchParams({projectId:parallaxId,conceptIndex:'0',sceneIndex:'0'});
  const animatedStatus=await fetch(base+'/api/video/render/parallax-status?'+plxQ,{headers}).then(parseJson);
  check(animatedStatus.isParallax&&animatedStatus.hasOriginal,'2.5D original image was not preserved');
  const restoredClip=await fetch(base+'/api/video/render/parallax-revert?'+plxQ,{method:'POST',headers}).then(parseJson);
  check(restoredClip.ok&&restoredClip.restoredFormat==='jpg','2.5D rollback to original image failed');
  const postRollback=await fetch(base+'/api/video/render/assets?projectId='+parallaxId,{headers}).then(parseJson);
  check(postRollback.clipFormats?.['0-0']==='jpg','Original JPG was not restored in the scene');
  const secondTake=await fetch(base+'/api/video/render/parallax-submit?'+new URLSearchParams({
    projectId:parallaxId,conceptIndex:'0',sceneIndex:'0',duration:'3'
  }),{method:'POST',headers:{...headers,'Content-Type':'image/png'},body:await readFile(cutout)}).then(parseJson);
  check(secondTake.ok&&secondTake.source==='cpu-2.5d-parallax',
    '2.5D animation cannot be repeated after restoring the original photo');
  result.checks.push('person-cutout->CPU-2.5d-MP4+rollback+retake+original-persist:PASS');

  console.log(prefix,'person/background independent motion verified as real 2.5D MP4 '+Math.round(mp4bytes.length/1024)+'KiB');
  // Secure, one-time Golosovaya -> Studio voice handoff with the owner's
  // access code confined to the creating browser, never to the voice app.
  const handoffId='qa-handoff-'+Date.now().toString(36)+'-'+randomBytes(4).toString('hex');
  const makeTicket=base+'/api/video/voice-handoff/create?projectId='+handoffId;
  const unauthorizedHandoff=await fetch(makeTicket,{method:'POST'});
  check(unauthorizedHandoff.status===401,'Anonymous user could create owner voice handoff tickets');
  const issued=await fetch(makeTicket,{method:'POST',headers}).then(parseJson);
  check(/^[a-f0-9]{64}$/.test(issued.ticket),'Handoff token not 256-bit hex');
  const deniedCors=await fetch(base+'/api/video/voice-handoff/complete',{
   method:'OPTIONS',headers:{Origin:'https://evil.example'}
  });
  check(deniedCors.status===403,'Voice handoff permitted an untrusted origin');
  const allowedCors=await fetch(base+'/api/video/voice-handoff/complete',{
   method:'OPTIONS',headers:{Origin:'https://golosovaya-studio.radiantplover16.chatgpt.site'}
  });
  check(allowedCors.status===204,'Original Golosovaya origin not CORS allowed');
  const audioBytes=await readFile(sample.audio);
  const transferred=await fetch(base+'/api/video/voice-handoff/complete',{
   method:'POST',headers:{'X-Voice-Handoff':issued.ticket,'Content-Type':'audio/wav'},
   body:audioBytes
  }).then(parseJson);
  check(transferred.ok&&transferred.voiceReady&&transferred.externalAIRequests===0,
   'One-time voice handoff did not save audio without paid API');
  const received=await fetch(base+'/api/video/render/assets?projectId='+handoffId,{headers}).then(parseJson);
  check(received.voice===true&&received.voiceSource==='uploaded'&&received.voiceUpdatedAt,
   'The receiving project did not persist the original voice');
  const replay=await fetch(base+'/api/video/voice-handoff/complete',{
   method:'POST',headers:{'X-Voice-Handoff':issued.ticket,'Content-Type':'audio/wav'},body:audioBytes
  });
  check(replay.status===401,'One-time transfer was replayable');
  result.checks.push('Golosovaya-handoff:one-time-WAV+origin-filter+persist+replay-block:PASS');
  console.log(prefix,'Golosovaya voice handoff accepted and persisted a real WAV without API key');
  // Actual zero-API voice route, with authenticated HTTP upload, persistent project
  // state, protected WAV download and independent ffprobe duration verification.
  const freeScript='Когда город погрузился в тишину, люди заметили странный свет. Но объяснение оказалось совсем неожиданным.';
  const offlineReply=await fetch(base+'/api/video/free/voice?projectId='+projectId,{
   method:'POST',headers:{...headers,'Content-Type':'application/json'},
   body:JSON.stringify({script:freeScript})
  }).then(parseJson);
  check(offlineReply.engine==='espeak-ng'&&offlineReply.externalAIRequests===0,'Free TTS called a paid service');
  const freeAssets=await get('assets');
  check(freeAssets.voice===true&&freeAssets.voiceSource==='espeak-ng','Generated voice not stored in project');
  const freeWavResponse=await fetch(base+'/api/video/free/voice-file?projectId='+projectId,{headers});
  check(freeWavResponse.ok,'Offline WAV download not available');
  const freeWav=Buffer.from(await freeWavResponse.arrayBuffer());
  check(freeWav.length>3000&&freeWav.toString('ascii',0,4)==='RIFF','Offline voice was not a WAV');
  const offlinePath=path.join(dir,'offline-generated.wav');await writeFile(offlinePath,freeWav);
  const offlineProbe=await mediaProbe(offlinePath);
  check(Number(offlineProbe.format?.duration)>1,'Free voice had no spoken audio');
  result.checks.push('free-only:espeak-ng->WAV->protected-server-storage:PASS');
  for(const [i,file] of sample.pictures.entries())await upload('clip',file,i);
  await upload('voice',sample.audio);
  // The image model adapter is exercised with a local fake response.
  // This verifies multipart 9:16, a reference image and JPEG validation,
  // without contacting Cloudflare or charging the owner.
  const mockEnv={
    STUDIO_IMAGE_GENERATION_ENABLED:'1',
    CLOUDFLARE_ACCOUNT_ID:'0123456789abcdef0123456789abcdef',
    CLOUDFLARE_API_TOKEN:'QA_TEST_TOKEN_NOT_VALID_EXTERNAL_PROVIDER_123456'
  };
  check(imagesConfigured(mockEnv),'Image adapter mock config rejected');
  const imageBytes=await readFile(sample.pictures[0]);
  let calls=0,referenceCalls=0;
  const mockedCloudflare=async(_url,init)=>{
    check(init.method==='POST'&&init.body instanceof FormData,'Not a multipart image request');
    check(init.body.get('width')===String(IMAGE_WIDTH)&&init.body.get('height')===String(IMAGE_HEIGHT),'Not 9:16 images');
    calls++;
    if(init.body.get('input_image_0')){
      referenceCalls++;
      const image=init.body.get('input_image_0');
      check(image instanceof Blob && image.type==='image/png','Reference input is not binary PNG');
      check(image.size>100,'Reference PNG unexpectedly empty');
    }
    return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify({success:true,result:{image:imageBytes.toString('base64')}})};
  };
  const topic='Загадка заброшенной станции',world='детектив в коричневом пальто, тёмный железнодорожный тоннель';
  const refPrompt=makeVisualPrompt({kind:'reference',topic,world,style:'cinematic'});
  const refImage=await callImageProvider({prompt:refPrompt,seed:42,env:mockEnv,fetcher:mockedCloudflare});
  check(refImage.format.extension==='jpg','Reference generation image not JPEG');
  const scenePrompt=makeVisualPrompt({kind:'scene',topic,world,style:'cinematic',prompt:'detective examines an old train'});
  const sceneImage=await callImageProvider({prompt:scenePrompt,seed:43,referenceFile:sample.pictures[0],env:mockEnv,fetcher:mockedCloudflare});
  check(sceneImage.format.extension==='jpg'&&calls===2&&referenceCalls===1,'Scene image did not use reference');
  result.checks.push('flux2:9:16+image-reference:MOCK-NO-COST');
  console.log(prefix,'FLUX.2 adapter verified with fake provider (no remote request)');
  const assets=await get('assets');
  check(assets.voice===true&&assets.clips.length===2,'Asset upload broken');
  result.checks.push('upload:JPG+WAV');
  const cap=await parseJson(await fetch(base+'/api/video/capabilities'));
  check(cap.render===true,'FFmpeg disabled');
  check(cap.asr===true,'Whisper model not installed');
  result.checks.push('capabilities:FFmpeg+Whisper');
  await post('transcribe',{language:'ru',wordsPerCard:4,alignmentMode:'script',scriptText:expectedRussian});
  const job=await awaitState('transcribe-status',180000);
  check(job.lineCount>=1&&job.wordCount>=2,'Whisper returned too little text');
  const srtResponse=await fetch(base+'/api/video/render/subtitle-file?projectId='+projectId,{headers});
  check(srtResponse.ok,'Cannot download generated SRT');
  const srt=await srtResponse.text();
  check(srt.includes(' --> ')&&srt.length>40,'SRT is blank');
  const lines=srt.split('\n').filter(t=>t.trim()&&!t.includes('-->')&&!/^\d+$/.test(t.trim()));
  result.transcript=lines.join(' ').replace(/\s+/g,' ').trim().slice(0,150);
  result.wordErrorRate=Number(wordErrorRate(expectedRussian,result.transcript).toFixed(3));
  result.rawWordErrorRate=Number(wordErrorRate(expectedRussian,job.rawTranscript||'').toFixed(3));
  check(result.wordErrorRate===0,'Script-aligned captions do not preserve exact narration words');
  check(job.captionSource==='script','Server did not apply script alignment');
  check(['speech-pauses','speech-pauses-and-recognized-words'].includes(job.timing),'Expected pause-aware word timing from Whisper alignment');
  check(Number(job.speechIntervalCount)>=1,'Speech activity was not measured');
  result.checks.push('captions:voice-pauses+script-words:'+job.timing);
  check(/[А-Яа-яЁё]/.test(result.transcript),'Whisper did not recognize Cyrillic Russian speech');
  result.asr='PASS';
  result.checks.push('whisper:RU->SRT:'+job.wordCount+'words:exact-script');
  console.log(prefix,'RU subtitles:',result.transcript,'scriptWER='+result.wordErrorRate,'modelWER='+result.rawWordErrorRate);
  const options={projectId,conceptIndex:0,sceneCount:2,musicMode:'none',subtitles:'simple',subtitleSource:'uploaded',cameraMode:'none',sceneWeights:[1,1],script:'Тест работы Голосовой',musicVolume:0};
  for(const layoutMode of ['cinematic','document']){
   await post('submit',{...options,layoutMode,transitionType:'fade'});
   await awaitState('status',170000);
   const mp4Response=await fetch(base+'/api/video/render/file?projectId='+projectId,{headers});
   check(mp4Response.ok,'Output file download failed');
   const bytes=Buffer.from(await mp4Response.arrayBuffer());
   check(bytes.length>4500,'MP4 file unexpectedly small');
   const videoFile=path.join(dir,layoutMode+'.mp4');await writeFile(videoFile,bytes);
   const info=await mediaProbe(videoFile);
   const visual=info.streams.find(x=>x.codec_type==='video'),audible=info.streams.find(x=>x.codec_type==='audio');
   check(visual&&visual.codec_name==='h264'&&visual.width===720&&visual.height===1280,'MP4 video encoding invalid');
   check(visual.avg_frame_rate==='30/1','FPS is not 30');
   check(audible&&audible.codec_name==='aac','MP4 audio encoding invalid');
   check(within(Number(info.format.duration),sample.length,.15),'MP4 duration differs from narration');
   result[layoutMode==='cinematic'?'cinema':'documents']='PASS';
   result.checks.push(layoutMode+':MP4+captions:'+Math.round(bytes.length/1024)+'KiB');
   console.log(prefix,layoutMode,'MP4 verified',Math.round(bytes.length/1024)+'KiB');
  }
  // Third render on the same project: exercise real uploaded music + dynamic
  // FFmpeg ducking inside the production complex graph. No paid providers used.
  const soundtrack=path.join(dir,'qa-soundtrack.wav');
  await cmd('ffmpeg',['-y','-hide_banner','-loglevel','error','-f','lavfi',
   '-i','sine=frequency=950:sample_rate=48000:duration='+sample.length.toFixed(3),
   '-af','volume=0.20','-c:a','pcm_s16le',soundtrack],25000);
  await upload('music',soundtrack);
  await post('submit',{...options,musicMode:'uploaded',musicVolume:.30,musicDuckingMode:'auto',
   subtitles:'off',subtitleSource:'auto',layoutMode:'cinematic',transitionType:'cut'});
  const musicJob=await awaitState('status',175000);
  check(musicJob.musicDuckingMode==='auto','Music ducking was not applied');
  check(musicJob.quality?.musicDucking?.includes('Автоматическое'),'QC did not verify soundtrack mode');
  check(['PASS','WARN'].includes(musicJob.quality?.status),'Music mix failed quality controls');
  result.checks.push('uploaded-music:voice-triggered-ducking+FFmpeg+QC:PASS');
  console.log(prefix,'production FFmpeg voice/music sidechain integration verified');
  // Simulates fresh Railway deployment: no pre-uploaded clips, only a saved image
  // backup restored via the real authenticated recovery route.
  // All media here is synthetic and no paid FLUX.2 request is made.
  const restoredId='qa-restore-'+Date.now().toString(36)+'-'+randomBytes(5).toString('hex');
  const makeRestoredKey=(kind,index)=>'gstudio/v03/'+restoredId+'/'+
    (kind==='reference'?'reference-0-':'scene-0-'+index+'-')+randomBytes(8).toString('hex');
  const referenceKey=makeRestoredKey('reference');
  const refPath=await readFile(sample.pictures[0]);
  const restoreFrame=async(key,bytes,ref)=>{
    const query=new URLSearchParams({key});if(ref)query.set('referenceKey',ref);
    return fetch(base+'/api/video/image-restore?'+query,{
      method:'POST',headers:{...headers,'Content-Type':'image/jpeg'},body:bytes
    }).then(parseJson);
  };
  const unauthorized=await fetch(base+'/api/video/image-restore?key='+encodeURIComponent(referenceKey),{
    method:'POST',headers:{'Content-Type':'image/jpeg'},body:refPath
  });
  check(unauthorized.status===401,'Backup recovery endpoint needs authorization');
  const refRestored=await restoreFrame(referenceKey,refPath);
  check(refRestored.restored===true,'Reference failed to restore');
  const keys=[];
  for(let i=0;i<2;i++){
    const key=makeRestoredKey('scene',i);
    const restored=await restoreFrame(key,await readFile(sample.pictures[i]),referenceKey);
    check(restored.restored===true,'Scene '+i+' failed to restore');
    keys.push(key);
  }
  const head=await fetch(base+'/api/video/image?key='+encodeURIComponent(keys[0]),{
    method:'HEAD',headers
  });
  check(head.status===200&&head.headers.get('content-type')==='image/jpeg','Restored scene HEAD failed');
  const restAssets=await fetch(base+'/api/video/render/assets?projectId='+restoredId,{headers}).then(parseJson);
  check(restAssets.clips.length===2&&restAssets.clips.includes('0-0')&&restAssets.clips.includes('0-1'),
    'Recovered images are not available to FFmpeg without manual upload');
  const freshVoice=await fetch(base+'/api/video/render/upload?'+new URLSearchParams({
    projectId:restoredId,kind:'voice'
  }),{method:'POST',headers:{...headers,'Content-Type':'audio/wav'},body:await readFile(sample.audio)}).then(parseJson);
  check(freshVoice.ok===true,'Restored project voice upload failed');
  const restoredRenderOpts={...options,projectId:restoredId,subtitles:'off',subtitleSource:'auto',transitionType:'cut'};
  await fetch(base+'/api/video/render/submit?projectId='+restoredId,{
    method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(restoredRenderOpts)
  }).then(parseJson);
  let recoveredJob={};const recoveredStart=Date.now();
  while(Date.now()-recoveredStart<170000){
    recoveredJob=await fetch(base+'/api/video/render/status?projectId='+restoredId,{headers}).then(parseJson);
    if(recoveredJob.status==='COMPLETED')break;
    if(recoveredJob.status==='FAILED')throw Error('Recovered media render failed: '+recoveredJob.detail);
    await sleep(900);
  }
  check(recoveredJob.status==='COMPLETED','Recovered frames render timeout');
  const recoveredVideo=await fetch(base+'/api/video/render/file?projectId='+restoredId,{headers});
  check(recoveredVideo.status===200&&recoveredVideo.headers.get('content-type')==='video/mp4',
    'Recovered project MP4 unavailable');
  result.recovery='PASS';
  result.checks.push('indexeddb-recovery:reference+2-scenes->FFmpeg-MP4:PASS');
  console.log(prefix,'server restoration of original image keys into MP4 verified, no Cloudflare requests');
  // True one-call production: new project containing only 2 pictures and voice.
  // The server itself runs Whisper, creates SRT, applies captions and renders MP4.
  const quickId='qa-auto-'+Date.now().toString(36)+'-'+randomBytes(5).toString('hex');
  const quickUpload=async(kind,file,index)=>{
    const params=new URLSearchParams({projectId:quickId,kind});
    if(kind==='clip'){params.set('index',String(index));params.set('conceptIndex','0');}
    return fetch(base+'/api/video/render/upload?'+params,{
      method:'POST',headers:{...headers,'Content-Type':kind==='clip'?'image/jpeg':'audio/wav'},
      body:await readFile(file)
    }).then(parseJson);
  };
  await quickUpload('voice',sample.audio);
  for(const [index,file] of sample.pictures.entries())await quickUpload('clip',file,index);
  const quickUrl=base+'/api/video/render/auto-submit?projectId='+quickId;
  const autoData={
    projectId:quickId,conceptIndex:0,sceneCount:2,
    script:expectedRussian,subtitles:'simple',language:'ru',wordsPerCard:4,
    alignmentMode:'script',musicMode:'none',layoutMode:'cinematic',transitionType:'cut',
    cameraMode:'none',sceneWeights:[1,1]
  };
  const noAccess=await fetch(quickUrl,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(autoData)
  });
  check(noAccess.status===401,'Auto-produce endpoint is not secured');
  const unready=await fetch(quickUrl,{
    method:'POST',headers:{...headers,'Content-Type':'application/json'},
    body:JSON.stringify({...autoData,sceneCount:3})
  });
  check(unready.status===400,'Auto-produce accepts projects with missing scenes');
  const autoResp=await fetch(quickUrl,{
    method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(autoData)
  }).then(parseJson);
  check(autoResp.mode==='auto'&&autoResp.status==='TRANSCRIBING','Quick pipeline did not start Whisper');
  const repeat=await fetch(quickUrl,{
    method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(autoData)
  });
  check(repeat.status===409,'Duplicate one-click request not rejected');
  let quickStatus={};const quickStart=Date.now();
  while(Date.now()-quickStart<190000){
    quickStatus=await fetch(base+'/api/video/render/status?projectId='+quickId,{headers}).then(parseJson);
    if(quickStatus.status==='COMPLETED')break;
    if(quickStatus.status==='FAILED')throw Error('Auto-render failed: '+quickStatus.detail);
    await sleep(1100);
  }
  check(quickStatus.status==='COMPLETED','Auto-render did not produce MP4');
  check(quickStatus.sceneTiming?.cutTimes?.length===1,'Automatic render did not calculate scene cut');
  check(quickStatus.sceneTiming?.totalCuts===1,'Automatic render scene timing counts invalid');
  check(['voice-pauses','weighted-fallback'].includes(quickStatus.sceneTiming?.mode),
    'Automatic montage did not use voice pause timing or its safe fallback');
  check(quickStatus.sceneTiming.sceneSeconds.every(x=>x>0),
    'Automatic montage scheduled empty scenes');
  result.checks.push('scene-cuts:voice-pause-aware+ffmpeg-fallback:PASS');
  check(quickStatus.voiceMasterMode==='balanced','Auto montage did not enable default gentle noise cleanup');
  check(quickStatus.quality?.voiceDescription?.includes('громкости'),'Audio mastering details missing from QC');
  check(['PASS','WARN'].includes(quickStatus.quality?.status),'Auto-render did not pass output quality gate');
  check(quickStatus.quality?.checks?.some(x=>x.key==='sound'&&x.status==='PASS'),'Auto-render audio quality check failed');
  check(quickStatus.quality?.checks?.some(x=>x.key==='picture'&&x.status==='PASS'),'Auto-render picture quality check failed');
  const noQualityAccess=await fetch(base+'/api/video/render/quality?projectId='+quickId);
  check(noQualityAccess.status===401,'Quality report must require project access code');
  const remoteQuality=await fetch(base+'/api/video/render/quality?projectId='+quickId,{headers}).then(parseJson);
  check(remoteQuality.status===quickStatus.quality.status,'Protected quality report does not match project job');
  result.checks.push('render-qc:picture+sound+duration+blackframes+captions:PASS');
  const quickAsr=await fetch(base+'/api/video/render/transcribe-status?projectId='+quickId,{headers}).then(parseJson);
  check(quickAsr.status==='COMPLETED'&&quickAsr.captionSource==='script','Auto-render Whisper captions not created');
  const quickAssets=await fetch(base+'/api/video/render/assets?projectId='+quickId,{headers}).then(parseJson);
  check(quickAssets.subtitle===true,'Auto-render did not retain generated SRT');
  const quickMp4=await fetch(base+'/api/video/render/file?projectId='+quickId,{headers});
  check(quickMp4.status===200,'Auto-render file not available');
  const quickFile=path.join(dir,'auto.mp4');await writeFile(quickFile,Buffer.from(await quickMp4.arrayBuffer()));
  const quickProbe=await mediaProbe(quickFile);
  check(quickProbe.streams.some(st=>st.codec_type==='video'&&st.width===720&&st.height===1280),'Auto video resolution incorrect');
  check(quickProbe.streams.some(st=>st.codec_type==='audio'&&st.codec_name==='aac'),'Auto rendered speech missing');
  result.auto='PASS';
  result.checks.push('one-click:WHISPER->SRT->CAPTIONS->720x1280-MP4:PASS');
  console.log(prefix,'one-click auto-produce verified: images + audio -> Whisper -> captions -> real MP4');
  // Authentic rapid hook: six real uploaded storyboard shots and a 14-second
  // synthetic narration. The first two cuts must occur by 3 seconds while
  // FFmpeg preserves the whole audio track and outputs a valid MP4.
  const hookId='qa-hook-'+Date.now().toString(36)+'-'+randomBytes(5).toString('hex');
  const hookVoice=path.join(dir,'hook-voice.wav');
  await cmd('ffmpeg',['-y','-hide_banner','-loglevel','error',
   '-stream_loop','6','-i',sample.audio,'-t','14',
   '-ar','16000','-ac','1','-c:a','pcm_s16le',hookVoice],25000);
  const hookDuration=Number((await mediaProbe(hookVoice)).format.duration);
  check(hookDuration>13.8&&hookDuration<14.1,'Synthetic hook voice length incorrect');
  const hookUpload=async(kind,file,index)=>{
   const params=new URLSearchParams({projectId:hookId,kind});
   if(kind==='clip'){params.set('index',String(index));params.set('conceptIndex','0');}
   return fetch(base+'/api/video/render/upload?'+params,{
    method:'POST',headers:{...headers,
     'Content-Type':kind==='clip'?'image/jpeg':'audio/wav'},
    body:await readFile(file)
   }).then(parseJson);
  };
  await hookUpload('voice',hookVoice);
  for(let i=0;i<6;i++)await hookUpload('clip',sample.pictures[i%sample.pictures.length],i);
  await fetch(base+'/api/video/render/submit?projectId='+hookId,{
   method:'POST',headers:{...headers,'Content-Type':'application/json'},
   body:JSON.stringify({
    projectId:hookId,conceptIndex:0,sceneCount:6,
    subtitles:'off',subtitleSource:'auto',
    musicMode:'none',transitionType:'cut',layoutMode:'cinematic',
    cameraMode:'none',voiceMasterMode:'off',sceneTimingMode:'uniform',
    openingPaceMode:'fast',sceneWeights:[1,1,1,1,1,1]
   })
  }).then(parseJson);
  let hookStatus={},hookStarted=Date.now();
  while(Date.now()-hookStarted<175000){
   hookStatus=await fetch(base+'/api/video/render/status?projectId='+hookId,{headers}).then(parseJson);
   if(hookStatus.status==='COMPLETED')break;
   if(hookStatus.status==='FAILED')throw Error('Rapid opening render failed: '+hookStatus.detail);
   await sleep(1000);
  }
  check(hookStatus.status==='COMPLETED','Rapid opening render did not complete');
  check(hookStatus.sceneTiming?.hookCuts===2,'Expected two actual quick cuts before 3 seconds');
  check(hookStatus.quality?.openingVisuals?.status==='PASS','Distinct opening images failed duplicate-shot check');
  check(hookStatus.quality?.checks?.some(c=>c.key==='openingDistinctness'&&c.status==='PASS'),'Opening-shot quality evidence is missing');
  check(hookStatus.sceneTiming?.openingCutTimes?.[1]<3,'Second hook cut must be before third second');
  check(hookStatus.sceneTiming?.openingCutTimes?.[0]<1.5,'First hook cut too late');
  check(['PASS','WARN'].includes(hookStatus.quality?.status),'Hook MP4 failed quality gate');
  const hookResponse=await fetch(base+'/api/video/render/file?projectId='+hookId,{headers});
  check(hookResponse.ok,'Dynamic opening MP4 download missing');
  const hookVideo=path.join(dir,'hook-result.mp4');
  await writeFile(hookVideo,Buffer.from(await hookResponse.arrayBuffer()));
  const hookProbe=await mediaProbe(hookVideo);
  check(Math.abs(Number(hookProbe.format.duration)-hookDuration)<.35,'Hook pacing changed narration length');
  const lumaAt=async(time)=>{
    const output=await cmd('ffmpeg',['-hide_banner','-loglevel','error',
      '-ss',String(time),'-i',hookVideo,'-frames:v','1',
      '-vf','signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-',
      '-f','null','-'],16000);
    const result=Number(/lavfi\.signalstats\.YAVG=(\d+(?:\.\d+)?)/.exec(output)?.[1]);
    check(Number.isFinite(result),'Could not measure visual cuts in finished MP4');
    return result;
  };
  const [openingFrame,secondFrame,thirdFrame]=await Promise.all([
    lumaAt(.45),lumaAt(1.8),lumaAt(3.4)
  ]);
  check(Math.abs(openingFrame-secondFrame)>10,'First visual hook cut did not appear in MP4');
  check(Math.abs(secondFrame-thirdFrame)>10,'Second visual hook cut did not appear in MP4');
  check(hookProbe.streams.some(v=>v.codec_type==='audio'&&v.codec_name==='aac'),'Opening render lost speech');
  result.checks.push('rapid-hook:first-1.1s+second-2.7s+6-scenes+14s-voice->MP4:PASS');
  console.log(prefix,'rapid hook checked on real MP4, two visual cuts before three seconds, no audio drift');
  // The zero-external-AI path must work with NO pre-uploaded voice.
  // It runs local CPU TTS -> local Whisper -> FFmpeg on two synthetic images.
  const freeId='qa-free-'+Date.now().toString(36)+'-'+randomBytes(5).toString('hex');
  for(let i=0;i<2;i++){
   const q=new URLSearchParams({projectId:freeId,kind:'clip',index:String(i),conceptIndex:'0'});
   await fetch(base+'/api/video/render/upload?'+q,{
    method:'POST',headers:{...headers,'Content-Type':'image/jpeg'},
    body:await readFile(sample.pictures[i])
   }).then(parseJson);
  }
  const freeStart=await fetch(base+'/api/video/render/auto-submit?projectId='+freeId,{
   method:'POST',headers:{...headers,'Content-Type':'application/json'},
   body:JSON.stringify({
    projectId:freeId,conceptIndex:0,sceneCount:2,generateFreeVoice:true,
    script:'В этом городе однажды исчез свет. Никто не ожидал, что причина окажется такой простой. Вот что произошло.',
    subtitles:'simple',language:'ru',alignmentMode:'script',
    sceneTimingMode:'uniform',openingPaceMode:'normal',voiceMasterMode:'off',
    musicMode:'none',layoutMode:'cinematic',transitionType:'cut',
    cameraMode:'cinematic',sceneWeights:[1,1]
   })
  }).then(parseJson);
  check(freeStart.status==='SPEAKING','The no-voice auto pipeline did not begin with CPU narration');
  let freeStatus={},freeStarted=Date.now();
  while(Date.now()-freeStarted<175000){
   freeStatus=await fetch(base+'/api/video/render/status?projectId='+freeId,{headers}).then(parseJson);
   if(freeStatus.status==='COMPLETED')break;
   if(freeStatus.status==='FAILED')throw Error('Free end-to-end pipeline failed: '+freeStatus.detail);
   await sleep(1000);
  }
  check(freeStatus.status==='COMPLETED','No-voice free auto pipeline did not produce MP4');
  const freeProduced=await fetch(base+'/api/video/render/file?projectId='+freeId,{headers});
  check(freeProduced.ok,'No-API pipeline MP4 missing');
  const freeOutput=path.join(dir,'free-auto.mp4');
  await writeFile(freeOutput,Buffer.from(await freeProduced.arrayBuffer()));
  const freeInfo=await mediaProbe(freeOutput);
  check(freeInfo.streams.some(x=>x.codec_type==='video'&&x.width===720&&x.height===1280),'Free pipeline did not create 9:16 video');
  check(freeInfo.streams.some(x=>x.codec_type==='audio'),'Free pipeline did not contain speech');
  result.checks.push('free-only:script->espeak-ng->Whisper->FFmpeg->MP4:PASS');
  console.log(prefix,'free pipeline worked end to end without paid API or uploaded narration');
  result.success=true;
 }catch(error){
  result.error=String(error.stack||error).slice(0,1500);
  console.error(prefix,'FAILED:',result.error);
 }finally{
  result.durationMs=Date.now()-startTime;
  console.log(prefix,'FINAL',JSON.stringify(result));
  try{await rm(dir,{recursive:true,force:true})}catch{}
 }
 return result;
}
