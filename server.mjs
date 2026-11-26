import http from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, stat, rm } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { timingSafeEqual, randomBytes, createHash } from 'node:crypto';
import { asrAvailable, transcribeVoice } from './asr.mjs';
import {narrationRequest,renderNarration} from './motion-narration.mjs';
import {motionWriterConfig,topicRequest,writeMotionTopic} from './motion-topic.mjs';
import { srtToAss } from './captions.mjs';
import { runStudioBootQA } from './qa.mjs';
import { imagesConfigured, makeVisualPrompt, callImageProvider, IMAGE_WIDTH, IMAGE_HEIGHT } from './images.mjs';
import {writerConfigured, generateScript, generateStoryboards} from './writer.mjs';
import {runLiveProviderQA} from './live-provider-qa.mjs';
import {videoConfigured, callVideoProvider, downloadVideo, VIDEO_MODEL, VIDEO_DURATION, VIDEO_ESTIMATED_COST_USD} from './video-provider.mjs';
import {verifyLiveVideo} from './video-live-qa.mjs';
import {inspectRenderedVideo} from './quality.mjs';
import {inspectMotionMedia,validateMotionMedia,verifiedConversion} from './motion-final-quality.mjs';
import {reviewClipSources} from './editorial-media.mjs';
import {checkOpeningVisuals,checkMontageVisuals} from './hook-quality.mjs';
import {buildVoiceMasterFilter,voiceMasterMode,voiceModeDescription} from './voice-master.mjs';
import {buildMusicMixFilter,musicDuckingMode} from './audio-mix.mjs';
import {detectNarrationPauses,planSceneTiming,sceneTimingMode,openingPaceMode} from './scene-timing.mjs';
import {createPwaIcon} from './pwa-icon.mjs';
import {loadProjectState,saveProjectState} from './studio-storage.mjs';
import {openClientOrders,OrderError} from './client-orders.mjs';
import {createClientDeliverables,DeliveryError,probeMp4,validateVideoBytes} from './client-deliverables.mjs';
import {wanSourceGate,validateWanMotionMedia,validateExternalMotionMedia,wanSourceMetadata} from './wan-motion-verify.mjs';
import {inspectWanMotion} from './wan-motion-quality.mjs';
import {BudgetGateError} from './production-budget.mjs';
import {checkoutConfig,publicCheckoutReadiness,createCheckout,verifyStripeWebhook,paidSessionEvent,adverseStripeEvent,StripeBridgeError} from './stripe-checkout.mjs';
import {paidAIAllowed,freeStackCapabilities,offlineVoiceAvailable,synthesizeOfflineVoice,normalizeNarration} from './free-stack.mjs';
import {searchCommons,resolveCommonsPhoto,downloadCommonsPhoto,commonsCredits,inspectCommonsSearch} from './free-commons.mjs';
import {searchCommonsVideos,resolveCommonsVideo,downloadCommonsVideo,transcodeCommonsExcerpt,validateExtractWindow} from './free-commons-video.mjs';
import {inspectProjectForRender} from './studio-preflight.mjs';
import {createVoiceHandoffRegistry,studioVoiceOriginAllowed} from './voice-handoff.mjs';
import {cameraFilter,CAMERA_MODES} from './camera-motion.mjs';
import {probeStillDimensions,buildStillSceneFilter,buildVideoSceneFilter} from './smart-framing.mjs';
import {planVideoPacing,reviewVideoPacing,planWanMontage} from './clip-pacing.mjs';
import {runParallaxVideo,validPng} from './parallax-video.mjs';
import {renderProceduralMusic,validateMusicSettings,MUSIC_MOODS} from './free-music.mjs';
import {renderOriginalIllustration,makeOriginalIllustration} from './free-illustration.mjs';

const port = Number(process.env.PORT || 10000);
const secret = process.env.STUDIO_STAGING_ACCESS_CODE || '';
if (secret.length < 24) { console.error('STUDIO_STAGING_ACCESS_CODE must contain at least 24 characters'); process.exit(1); }
const persistentRoot=process.env.RAILWAY_VOLUME_MOUNT_PATH||process.env.STUDIO_STORAGE_ROOT||'';
const temp=persistentRoot?path.join(persistentRoot,'studio'):path.join(os.tmpdir(),'golosovaya-stage-'+randomBytes(5).toString('hex'));
const qaTemp=path.join(os.tmpdir(),'golosovaya-studio-qa-'+randomBytes(5).toString('hex'));
await Promise.all([mkdir(temp,{recursive:true}),mkdir(qaTemp,{recursive:true})]);
// Separate, persisted, invite-only client ledger. No client token can read owner Studio assets.
const clientOrders=await openClientOrders({root:temp});
const clientDeliverables=await createClientDeliverables({root:temp});
const stripeConfig=checkoutConfig();
let volumeState=persistentRoot?'initializing':'temporary';
if(persistentRoot){
 const marker=path.join(temp,'.volume-persistence-proof.json');
 try{
  const saved=JSON.parse(await readFile(marker,'utf8'));
  if(saved?.kind!=='studio-volume-proof')throw Error('Invalid volume proof');
  volumeState='recovered';
 }catch(error){
  if(error?.code!=='ENOENT')throw error;
  await writeFile(marker,JSON.stringify({kind:'studio-volume-proof',createdAt:new Date().toISOString()}),{mode:0o600,flag:'wx'});
  volumeState='initialized';
 }
 console.log('[studio-storage] persistent volume '+volumeState+' (read/write check passed)');
}
const projectRoot=id=>id.startsWith('qa-')?qaTemp:temp;
const persist=project=>saveProjectState(project,projectRoot(project.id));
const projects = new Map();
let running = false;
let asrBusy = false;
let autoBusy = false;
let imageBusy = false;
let motionBusy = false;
const motionQueue=[];
let motionDay={date:'',used:0};
const maxMotionDaily=Math.max(1,Math.min(8,Number(process.env.STUDIO_VIDEO_DAILY_LIMIT)||8));
let freeVoiceBusy=false,motionWriterBusy=false;
const localWriter=motionWriterConfig();
let freeMusicBusy=false;
let freeMusicDay={day:'',count:0};
let illustrationBusy=false;
let illustrationDay={day:'',count:0};
const voiceHandoffs=createVoiceHandoffRegistry();
let voiceTransferBusy=false;
let parallaxBusy=false;
let motionLabConvertBusy=false;
let parallaxDay={day:'',count:0};
const guardedClipWrites=new Set();
let commonsBusy=false;
let commonsDay={day:'',searches:0,imports:0};
// Video imports have a separate budget: failed photo lookups must not exhaust
// the genuine-newsreel pipeline before its scene is reached.
let commonsVideoDay={day:'',searches:0,imports:0};
let writerBusy = false;
let writerDay = {date:'',used:0};
const maxWritingDaily=Math.max(1,Math.min(24,Number(process.env.STUDIO_WRITER_DAILY_LIMIT)||12));
let imageDay={date:'',used:0};
let imageApiStatus='not_checked';
// Check the owner token through a read-only Cloudflare endpoint.
// This verifies authorization without running or billing an image model.
async function verifyWorkersAiAccess(){
  if(!paidAIAllowed()){imageApiStatus='disabled_free_only';return;}
  if(!imagesConfigured()){imageApiStatus='not_configured';return;}
  imageApiStatus='checking';
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  try{
    const resp=await fetch('https://api.cloudflare.com/client/v4/accounts/'+process.env.CLOUDFLARE_ACCOUNT_ID+'/ai/models/search',{
      method:'GET',headers:{Authorization:'Bearer '+process.env.CLOUDFLARE_API_TOKEN},signal:controller.signal
    });
    const data=await resp.json().catch(()=>null);
    if(resp.ok && data?.success!==false){
      imageApiStatus='verified';
      console.log('[studio-images] Cloudflare Workers AI token VERIFIED by read-only model search (no inference)');
    }else{
      imageApiStatus=resp.status===401||resp.status===403?'unauthorized':'provider_error';
      console.error('[studio-images] Cloudflare credential check failed: HTTP '+resp.status+' (no token logged)');
    }
  }catch(e){
    imageApiStatus='network_error';
    console.error('[studio-images] Cloudflare credential check network error: '+(e?.name==='AbortError'?'timeout':String(e?.code||e?.name||'request failed')));
  }finally{clearTimeout(timer);}
}

const maxImagesDaily=Math.max(1,Math.min(80,Number(process.env.STUDIO_IMAGE_DAILY_LIMIT)||20));
const matchId = x => typeof x === 'string' && /^[\w-]{10,80}$/.test(x);
function authed(req) {
  const value = String(req.headers['x-video-access'] || '');
  const a = Buffer.from(value), b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a,b);
}
function json(res, code, obj) {
  res.writeHead(code, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(obj));
}
function fail(res, code, message) { json(res,code,{error:message}); }
function limitBody(req, max) {
  return new Promise((resolve,reject)=>{
    const chunks=[]; let size=0; let done=false;
    req.on('data',chunk=>{size+=chunk.length; if(size>max){if(!done){done=true;reject(new Error('File too large'));req.destroy();}}else chunks.push(chunk);});
    req.on('end',()=>{if(!done){done=true;resolve(Buffer.concat(chunks));}});
    req.on('error',e=>{if(!done){done=true;reject(e);}});
  });
}
function store(id) {
  let obj=projects.get(id);
  if(!obj){obj={id,files:{},clips:{},formats:{},job:{status:'EMPTY',attempts:0},asrJob:{status:'EMPTY',attempts:0},images:new Map(),imageAttempts:{},imageTotal:0,motionJobs:{},motionTotal:0,...(loadProjectState(id,projectRoot(id))||{})};projects.set(id,obj);}
  return obj;
}
async function processMotionQueue(){
 if(motionBusy)return;
 motionBusy=true;
 while(motionQueue.length){
  const {project,job,scene,concept,index,prompt,frameKey}=motionQueue.shift();
  job.status='IN_PROGRESS';job.updatedAt=new Date().toISOString();
  try{
   if(!paidAIAllowed())throw Error('Платная видеоанимация отключена');
   const result=await callVideoProvider({referenceFile:scene.path,prompt});
   job.status='SAVING';job.updatedAt=new Date().toISOString();
   const bytes=await downloadVideo(result.url);
   const file=path.join(projectRoot(project.id),project.id+'-motion-'+concept+'-'+index+'-'+job.attempts+'.mp4');
   await writeFile(file,bytes);
   const duration=await secondsOf(file);
   if(!Number.isFinite(duration)||duration<2||duration>18)throw Error('Неверная длительность MP4 от видеомодели');
   // A changed keyframe must never inherit the video made from its predecessor.
   if(project.images.get(frameKey)!==scene)throw Error('Исходный кадр изменился во время генерации');
   const key=concept+'-'+index;
   project.clips[key]={path:file,format:'mp4',source:'ai-motion',frameKey};
   project.formats[key]='mp4';
   job.path=file;job.status='COMPLETED';job.duration=duration;
   job.model=result.model;job.estimatedCostUsd=result.estimatedCostUsd;
   job.updatedAt=new Date().toISOString();
   console.log('[studio-motion] MP4 complete for scene '+(index+1)+' (no media or secrets logged)');
  }catch(error){
   job.status='FAILED';
   job.error=String(error?.message||error).replace(/Bearer\s+\S+/gi,'[redacted]').slice(0,220);
   job.updatedAt=new Date().toISOString();
   console.error('[studio-motion] scene '+(index+1)+' failed: '+job.error);
  }
  await persist(project).catch(e=>console.error('[studio-storage] motion snapshot: '+String(e?.code||e?.message).slice(0,100)));
 }
 motionBusy=false;
}
function motionParams(raw){
 const projectId=raw?.projectId,concept=Number(raw?.conceptIndex),index=Number(raw?.sceneIndex);
 if(!matchId(projectId)||!Number.isInteger(concept)||concept<0||concept>2||!Number.isInteger(index)||index<0||index>9)
  return null;
 return {projectId,concept,index,key:concept+'-'+index};
}
function extFor(kind,type,b) {
  // Android's document picker often sends application/octet-stream or an empty MIME type.
  // Identify only supported signatures; never trust the filename or user-supplied MIME alone.
  const prefix = b.subarray(0,16);
  const str=String(type||'').split(';')[0].trim().toLowerCase();
  const riff=b.subarray(0,4).toString('ascii')==='RIFF';
  const ftyp=b.subarray(4,8).toString('ascii')==='ftyp';
  const ogg=b.subarray(0,4).toString('ascii')==='OggS';
  const flac=b.subarray(0,4).toString('ascii')==='fLaC';
  const webm=b.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
  const mp3=b.subarray(0,3).toString('ascii')==='ID3' ||
    (b[0]===0xff && (b[1]&0xe0)===0xe0 && (b[1]&0x18)!==0x08 && (b[1]&0x06)!==0);
  const aac=b[0]===0xff && (b[1]===0xf1 || b[1]===0xf9);
  const amr=b.subarray(0,6).toString('ascii')==='#!AMR\n';
  if(kind==='clip') {
    if(b[0]===0xff && b[1]===0xd8 && b[2]===0xff) return 'jpg';
    if(prefix.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'png';
    if(ftyp && ['video/mp4','application/octet-stream',''].includes(str)) return 'mp4';
    return null;
  }
  if(riff && b.subarray(8,12).toString('ascii')==='WAVE') return 'wav';
  if(mp3)return 'mp3';
  if(ftyp)return 'm4a';
  if(ogg)return 'ogg';
  if(flac)return 'flac';
  if(aac)return 'aac';
  if(webm)return 'webm';
  if(amr)return 'amr';
  return null;
}
function exec(cmd,args,timeout=180000) {
  return new Promise((resolve,reject)=>{
    const p=spawn(cmd,args,{stdio:['ignore','ignore','pipe']});
    let stderr='',closed=false;
    const timer=setTimeout(()=>{p.kill('SIGKILL');},timeout);
    p.stderr.on('data',x=>{stderr=(stderr+x.toString()).slice(-3000);});
    p.on('error',e=>{if(!closed){closed=true;clearTimeout(timer);reject(e);}});
    p.on('close',c=>{if(!closed){closed=true;clearTimeout(timer);c===0?resolve(stderr):reject(new Error(stderr||'Exit '+c));}});
  });
}
async function secondsOf(file) {
  return new Promise((resolve,reject)=>{
    let out='',err='';
    const p=spawn('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',file]);
    p.stdout.on('data',x=>out+=x);p.stderr.on('data',x=>err+=x);
    p.on('close',code=>code===0?resolve(Number(out.trim())):reject(new Error(err||'Invalid audio')));
    p.on('error',reject);
  });
}
function safeCaption(text) {
  return String(text||'').replace(/\s+/g,' ').trim().slice(0,2600);
}
function timecode(s){
  const ms=Math.round(s*1000),h=Math.floor(ms/3600000),m=Math.floor(ms/60000)%60,sec=Math.floor(ms/1000)%60;
  return [String(h).padStart(2,'0'),String(m).padStart(2,'0'),String(sec).padStart(2,'0')].join(':')+','+String(ms%1000).padStart(3,'0');
}
async function subtitles(file,script,duration) {
  // Caption timing is proportional to word count, NOT forced alignment. A user can turn captions off.
  const words=safeCaption(script).replace(/<[^>]*>/g,'').split(/\s+/).filter(Boolean);
  if(words.length<2)return false;
  const chunks=[];for(let i=0;i<words.length;i+=4)chunks.push(words.slice(i,i+4).join(' '));
  const weights=chunks.map(c=>Math.max(1,c.length));
  const total=weights.reduce((a,b)=>a+b,0);
  let time=0;
  const srt=chunks.map((txt,i)=>{
    const start=time;time+=(duration*weights[i]/total);
    return (i+1)+'\n'+timecode(start)+' --> '+timecode(Math.min(duration,time))+'\n'+txt+'\n';
  }).join('\n');
  await writeFile(file,srt);return true;
}

function srtSeconds(code){
 const p=code.replace('.',',').split(/[:,]/).map(Number);
 if(p.length!==4||p.some(v=>!Number.isFinite(v)))throw Error('Некорректное время SRT');
 return p[0]*3600+p[1]*60+p[2]+p[3]/1000;
}
function cleanSrt(raw,limit=70){
 const input=String(raw).replace(/^\uFEFF/,'').replace(/\r/g,'').trim();
 if(!input||input.length>300000)throw Error('Пустой или слишком большой SRT');
 const blocks=input.split(/\n\s*\n/);
 if(blocks.length>300)throw Error('Слишком много строк субтитров (максимум 300)');
 let previous=0;
 const cues=[];
 for(const block of blocks){
  const lines=block.split('\n').map(x=>x.trim());
  const timeIndex=lines.findIndex(x=>x.includes('-->'));
  if(timeIndex<0)throw Error('SRT содержит блок без времени');
  const t=lines[timeIndex].match(/^(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/);
  if(!t)throw Error('Неправильная строка времени в SRT');
  const start=srtSeconds(t[1]),end=srtSeconds(t[2]);
  if(start<previous-0.03||end<=start||end>limit+0.35)throw Error('Неверная последовательность таймингов SRT');
  if(start>=limit)continue;
  const caption=lines.slice(timeIndex+1).join(' ').replace(/<[^>]*>/g,'').replace(/\{[^}]*\}/g,'').replace(/[\u0000-\u001f\u007f]/g,' ').trim();
  if(!caption||caption.length>180)throw Error('Пустая или слишком длинная строка SRT');
  cues.push({start,end:Math.min(end,limit),caption});previous=end;
 }
 if(!cues.length)throw Error('В SRT нет субтитров');
 return cues.map((x,i)=>(i+1)+'\n'+timecode(x.start)+' --> '+timecode(x.end)+'\n'+x.caption+'\n').join('\n');
}
function clipDurations(count,total,raw) {
  const weights=Array.isArray(raw)&&raw.length===count
    ?raw.map(Number):Array(count).fill(1);
  if(weights.some(x=>!Number.isFinite(x)||x<0.5||x>4))throw Error('Недопустимые пропорции длительности сцен');
  const all=weights.reduce((a,b)=>a+b,0);
  return weights.map(x=>total*x/all);
}
async function runVoiceRecognition(project,settings){
  asrBusy=true;
  const job=project.asrJob;
  job.status='PROCESSING';job.detail='Whisper распознаёт речь';job.updatedAt=new Date().toISOString();
  try{
    const duration=await secondsOf(project.files.voice);
    if(!Number.isFinite(duration)||duration<1||duration>65)throw Error('Для распознавания нужна озвучка продолжительностью 1–65 секунд');
    const base=path.join(projectRoot(project.id),project.id+'-whisper-'+job.attempts);
    const result=await transcribeVoice({file:project.files.voice,basePath:base,duration,language:settings.language||'ru',wordsPerCard:settings.wordsPerCard||4,alignmentMode:settings.alignmentMode||'whisper',scriptText:settings.scriptText||''});
    project.files.subtitle=result.file;
    project.subtitleOrigin='whisper';
    project.asrJob={status:'COMPLETED',attempts:job.attempts,wordCount:result.wordCount,lineCount:result.lineCount,captionSource:result.captionSource,rawTranscript:result.rawTranscript,timing:result.timing||'whisper-estimated',anchorCount:result.anchorCount||0,speechIntervalCount:result.speechIntervalCount||0,detail:result.captionSource==='script'?'Слова из сценария · Whisper рассчитал приблизительные таймкоды':'Текст распознан Whisper · проверь слова и тайминги',updatedAt:new Date().toISOString()};
  }catch(error){
    job.status='FAILED';job.detail=String(error.message).slice(0,260);job.updatedAt=new Date().toISOString();
  }finally{
    asrBusy=false;
    await persist(project).catch(e=>console.error('[studio-storage] ASR snapshot: '+String(e?.code||e?.message).slice(0,100)));
  }
}
async function autoProduce(proj,opts,settings){
 const job=proj.job;
 try{
  if(settings.generateFreeVoice&&!proj.files.voice){
   job.status='SPEAKING';job.detail='Создаём бесплатную локальную озвучку';
   job.updatedAt=new Date().toISOString();
   const voiceFile=path.join(projectRoot(proj.id),proj.id+'-auto-voice-'+randomBytes(6).toString('hex')+'.wav');
   try{
    await synthesizeOfflineVoice({text:settings.scriptText,output:voiceFile});
    const voiceDuration=await secondsOf(voiceFile);
    if(!Number.isFinite(voiceDuration)||voiceDuration<1||voiceDuration>65)throw Error('Длительность озвучки должна быть 1–65 секунд');
    proj.files.voice=voiceFile;proj.voiceSource='espeak-ng';proj.voiceUpdatedAt=new Date().toISOString();
    delete proj.files.subtitle;proj.subtitleOrigin=null;
    proj.asrJob={status:'EMPTY',attempts:0};
    await persist(proj);
   }catch(error){await rm(voiceFile,{force:true}).catch(()=>{});throw error;}
  }
  if(opts.subtitles!=='off'&&!proj.files.subtitle){
   job.status='TRANSCRIBING';job.detail='Whisper создаёт субтитры';job.updatedAt=new Date().toISOString();
   proj.asrJob={status:'QUEUED',attempts:proj.asrJob.attempts+1,detail:'Ожидает Whisper',updatedAt:new Date().toISOString()};
   await runVoiceRecognition(proj,{
    language:settings.language,
    wordsPerCard:settings.wordsPerCard,
    alignmentMode:settings.alignmentMode,
    scriptText:settings.scriptText
   });
   if(proj.asrJob.status!=='COMPLETED'||!proj.files.subtitle)
    throw Error('Whisper: '+String(proj.asrJob.detail||'Не удалось создать субтитры').slice(0,180));
  }
  job.status='QUEUED';job.detail='Субтитры готовы; запускаем FFmpeg';
  job.updatedAt=new Date().toISOString();
  await render(proj,{...opts,subtitleSource:opts.subtitles==='off'?'auto':'uploaded'});
 }catch(error){
  job.status='FAILED';job.detail=String(error?.message||error).slice(0,260);
  job.updatedAt=new Date().toISOString();
  console.error('[studio-auto] '+job.detail);
 }finally{autoBusy=false;await persist(proj).catch(e=>console.error('[studio-storage] auto snapshot: '+String(e?.code||e?.message).slice(0,100)));}
}
async function render(proj,opts) {
  if(running||asrBusy)throw new Error('Renderer busy, retry later');
  running=true;
  const job=proj.job;
  job.status='PROCESSING';job.updatedAt=new Date().toISOString();
  try {
    const count=Math.min(10,Math.max(1,Number(opts.sceneCount)||1));
    const concept=Number(opts.conceptIndex);
    if(!Number.isInteger(concept)||concept<0||concept>2)throw new Error('Invalid storyboard');
    const clips=[];
    for(let i=0;i<count;i++){const item=proj.clips[concept+'-'+i];if(!item)throw new Error('Missing scene '+(i+1));clips.push(item);}
    if(!proj.files.voice)throw new Error('Voice file missing');
    job.voiceMasterMode=voiceMasterMode(opts.voiceMasterMode);
    job.musicDuckingMode=musicDuckingMode(opts.musicDuckingMode);
    const rawTime=await secondsOf(proj.files.voice);
    if(!Number.isFinite(rawTime)||rawTime<1||rawTime>65)throw new Error('Voice duration must be 1–65 sec');
    // Leave a short intentional closing hold so the final spoken syllable
    // is not cut at the exact last video packet. Keep the final picture on
    // screen (never a black frame) and do not exceed the 65-second limit.
    const duration=Math.min(65,rawTime+0.28);
    const voiceTailSeconds=Math.max(0,duration-rawTime);
    const documentMode=opts.layoutMode==='document';
    // Text-heavy screenshots use a dedicated caption panel and hard cuts to avoid ghosted labels.
    const transitionType=documentMode?'cut':['fade','smoothleft'].includes(opts.transitionType)?opts.transitionType:'cut';
    const hasTransition=transitionType!=='cut'&&count>1;
    const transitionSeconds=hasTransition?Math.min(.28,Math.max(.08,duration/count*.15)):0;
    // Cuts follow actual speech pauses where available, with a safe weighted
    // fallback. Crossfade midpoints (rather than starts) align to pauses.
    const timingMode=opts.layoutMode==='document'?'uniform':sceneTimingMode(opts.sceneTimingMode);
    const pauses=timingMode==='voice'&&count>1
      ?await detectNarrationPauses(proj.files.voice,duration):[];
    // Avoid truncating actual motion clips or rushing text-heavy screenshots.
    // The rapid 3-second opener is intended for distinct still storyboard shots.
    const hookEligible=!documentMode&&clips.slice(0,3).every(c=>c.format!=='mp4');
    const sourceDurations=await Promise.all(clips.map(c=>
      c.format==='mp4'?secondsOf(c.path).catch(()=>null):Promise.resolve(null)));
    const montagePlan=documentMode?{mode:'document',weights:opts.sceneWeights,adjusted:false}:
      planWanMontage(clips,duration,sourceDurations,opts.sceneWeights,transitionSeconds);
    const schedule=planSceneTiming({
      duration,count,weights:montagePlan.weights,transition:transitionSeconds,
      pauses,mode:timingMode,
      openingPace:hookEligible?openingPaceMode(opts.openingPaceMode):'normal'
    });
    const sceneTimes=schedule.durations;
    const openingVisuals=schedule.hookCuts>=2
      ?await checkOpeningVisuals(clips.slice(0,3)):null;
    const montageVisuals=await checkMontageVisuals(clips);
    job.sceneTiming={
      mode:schedule.mode,alignedCuts:schedule.alignedCuts,totalCuts:schedule.totalCuts,
      cutTimes:schedule.cutTimes,sceneSeconds:sceneTimes,
      openingPace:schedule.openingPace,hookCuts:schedule.hookCuts,
      openingCutTimes:schedule.openingCutTimes,montagePlan
    };
    if(hasTransition&&Math.min(...sceneTimes)<transitionSeconds+.10)throw Error('Сцены слишком короткие для перехода; выбери прямую склейку.');
    const camera=documentMode?'none':CAMERA_MODES.includes(opts.cameraMode)?opts.cameraMode:'cinematic';
    const captionMode=['simple','top','off'].includes(opts.subtitles)?opts.subtitles:'off';
    // Preserve original faces and surrounding context in landscape/square
    // archival photos and widescreen videos. Never rewrite the source photo or force a paid model.
    const framingPlans=await Promise.all(clips.map(c=>
      !documentMode?probeStillDimensions(c.path):Promise.resolve(null)));
    // Human-selected genuine footage can use a close-up 9:16 crop, unlike
    // automatic landscape preservation. Never make that editorial choice
    // implicitly for user clips or historical photos.
    for(let i=0;i<clips.length;i++){
      if(!documentMode&&clips[i].source==='commons-video'&&clips[i].videoFramingMode==='fill')
        framingPlans[i]={...(framingPlans[i]||{}),mode:'classic',reason:'reviewed-vertical-closeup'};
    }
    // Probe real clip lengths only. Footage can be gently slowed locally, but
    // the spoken words always retain their original pitch, pace and timing.
    const pacingReport=reviewVideoPacing(clips,sceneTimes,sourceDurations);
    job.scenePacing=pacingReport;
    job.sceneFraming={
      mode:'automatic-offline',
      preservedWideSceneNumbers:framingPlans.map((p,i)=>p?.mode==='preserve-wide'?i+1:null).filter(Boolean),
      details:framingPlans.map((p,i)=>({scene:i+1,mode:p?.mode||'unchanged',aspect:p?.aspect??null}))
    };

    const args=['-hide_banner','-y','-nostdin','-loglevel','error'];
    for(let i=0;i<clips.length;i++){
      const c=clips[i];
      if(c.format!=='mp4')args.push('-loop','1','-framerate','30','-t',String(sceneTimes[i]+0.15));
      args.push('-i',c.path);
    }
    const voiceIndex=clips.length;args.push('-i',proj.files.voice);
    const usingMusic=opts.musicMode==='uploaded'&&!!proj.files.music;
    const musicIndex=clips.length+1;if(usingMusic)args.push('-stream_loop','-1','-i',proj.files.music);
    let filters='';
    for(let i=0;i<clips.length;i++){
      const clip=clips[i],len=sceneTimes[i],end=len.toFixed(5);
      if(documentMode){
        // Preserve the entire screen/document without cropping. The bottom 340px is
        // a dedicated opaque caption area (not part of the uploaded screenshot).
        const frameHeight=captionMode==='off'?1280:940;
        const panel='scale=720:'+frameHeight+':force_original_aspect_ratio=decrease,pad=720:'+frameHeight+':(ow-iw)/2:(oh-ih)/2:color=0x151919,'+(frameHeight<1280?'pad=720:1280:0:0:color=0x101318,':'')+'setsar=1,';
        const hold=clip.format==='mp4'?'tpad=stop_mode=clone:stop_duration=65,':'';
        filters+='['+i+':v]fps=30,'+panel+hold+'trim=duration='+end+',setpts=PTS-STARTPTS,fps=30,format=yuv420p,settb=AVTB[v'+i+'];';
      }else if(clip.format==='mp4'){
        // A 3 s uploaded clip can fill a 5 s scene: hold its last frame, don't show black.
        filters+=buildVideoSceneFilter({index:i,seconds:len,
          framing:framingPlans[i]?.mode||'classic',
          slowdown:planVideoPacing(len,sourceDurations[i]).slowdown,
          grade:clip.source==='wan-image-to-video'?'wan-soft':'none'});
      }else{
        filters+=buildStillSceneFilter({index:i,seconds:len,camera,
          framing:framingPlans[i]?.mode||'classic'});
      }
    }
    if(!hasTransition){
      filters+=clips.map((_,i)=>'[v'+i+']').join('')+'concat=n='+clips.length+':v=1:a=0[vmerged];';
    }else{
      let previous='v0',elapsed=sceneTimes[0];
      for(let i=1;i<count;i++){
        const target=i===count-1?'vmerged':'transition'+i;
        filters+='['+previous+'][v'+i+']xfade=transition='+transitionType+':duration='+transitionSeconds.toFixed(3)+':offset='+(elapsed-transitionSeconds).toFixed(4)+'['+target+'];';
        previous=target;
        elapsed+=sceneTimes[i]-transitionSeconds;
      }
    }
    const subtitleFile=path.join(projectRoot(proj.id),proj.id+'-'+job.attempts+'.srt');
    let hasCaptions=false;
    if(captionMode!=='off'){
      if(opts.subtitleSource==='uploaded'){
        if(!proj.files.subtitle)throw Error('Сначала загрузи SRT');
        await writeFile(subtitleFile,cleanSrt(await readFile(proj.files.subtitle,'utf8'),duration));
        hasCaptions=true;
      }else{
        hasCaptions=await subtitles(subtitleFile,opts.script,duration);
      }
    }
    if(hasCaptions){
      // ASS explicitly specifies PlayRes 720x1280. SRT force_style alone used to
      // scale the font unpredictably on Android-sized video, hiding the content.
      const assFile=path.join(projectRoot(proj.id),proj.id+'-'+job.attempts+'.ass');
      const originalSrt=await readFile(subtitleFile,'utf8');
      await writeFile(assFile,srtToAss(originalSrt,{position:documentMode?'document':captionMode==='top'?'top':'bottom',fontSize:38}),'utf8');
      const filepath=assFile.replace(/\\/g,'/').replace(/:/g,'\\:').replace(/'/g,"\\'");
      filters+='[vmerged]ass='+filepath+'[vfinal];';
    }else filters+='[vmerged]null[vfinal];';
    const audible=Math.max(.06,duration-.15).toFixed(3);
    filters+='['+voiceIndex+':a]'+buildVoiceMasterFilter({mode:job.voiceMasterMode,duration,tailSeconds:voiceTailSeconds})+'[voice];';
    if(usingMusic){
      filters+=buildMusicMixFilter({musicIndex,duration,musicVolume:opts.musicVolume??.12,duckingMode:job.musicDuckingMode});
    }else filters+='[voice]anull[aout]';
    const output=path.join(projectRoot(proj.id),proj.id+'-'+job.attempts+'.mp4');
    args.push('-filter_complex',filters,'-map','[vfinal]','-map','[aout]','-c:v','libx264','-preset','veryfast','-crf','24','-threads','2','-pix_fmt','yuv420p','-r','30','-c:a','aac','-b:a','160k','-t',duration.toFixed(3),'-movflags','+faststart',output);
    await exec('ffmpeg',args,240000);
    const st=await stat(output);
    if(st.size<3000)throw new Error('Empty render');
    job.status='CHECKING';job.detail='Контроль качества изображения, звука и субтитров';
    job.updatedAt=new Date().toISOString();
    const quality=await inspectRenderedVideo({
      file:output,voiceFile:proj.files.voice,expectedDuration:duration,
      subtitleFile:hasCaptions?subtitleFile:null
    });
    if(openingVisuals){
      quality.openingVisuals=openingVisuals;
      if(openingVisuals.status==='WARN'){
        quality.warnings.push(openingVisuals.detail+' — быстрые склейки могут быть незаметны');
        quality.checks.push({key:'openingDistinctness',status:'WARN',detail:openingVisuals.detail});
        if(quality.status==='PASS')quality.status='WARN';
      }else{
        quality.checks.push({key:'openingDistinctness',status:openingVisuals.status,
          detail:openingVisuals.detail||openingVisuals.reason||''});
      }
    }
    // Technical PASS alone does not prove an attractive documentary.
    // Flag repeated archival sources and excessive blueprints/diagrams.
    const editorial=reviewClipSources(clips);
    quality.editorial=editorial;
    if(editorial.warnings.length){
      quality.warnings.push(...editorial.warnings);
      quality.checks.push({key:'editorialSources',status:'WARN',
        detail:'Обнаружены схемы или повторения архивных кадров'});
      if(quality.status==='PASS')quality.status='WARN';
    }
    quality.videoPacing=pacingReport;
    if(pacingReport.warnings.length){
      quality.warnings.push(...pacingReport.warnings);
      quality.checks.push({key:'scenePacing',status:'WARN',
        detail:pacingReport.warnings.join('; ')});
      if(quality.status==='PASS')quality.status='WARN';
    }else{
      quality.checks.push({key:'scenePacing',status:'PASS',
        detail:'Без затяжных остановок видео и пятиисекундных неподвижных сцен'});
    }
    quality.montageVisuals=montageVisuals;
    if(montageVisuals.status==='WARN'){
      quality.warnings.push('Визуальный аудит: '+montageVisuals.detail);
      quality.checks.push({key:'visualDuplication',status:'WARN',
        detail:montageVisuals.detail});
      if(quality.status==='PASS')quality.status='WARN';
    }else if(montageVisuals.status==='PASS'){
      quality.checks.push({key:'visualDuplication',status:'PASS',
        detail:'Не обнаружено почти одинаковых или однотонных сцен'});
    }
    job.quality=quality;
    job.quality.framing=job.sceneFraming;
    job.quality.voiceMode=job.voiceMasterMode;
    job.quality.voiceDescription=voiceModeDescription(job.voiceMasterMode);
    job.quality.musicDucking=usingMusic?(job.musicDuckingMode==='auto'?'Автоматическое приглушение музыки во время речи':'Музыка без автоприглушения'):'Без музыки';
    if(quality.status==='FAIL')throw Error('Контроль качества: '+quality.critical.join('; ').slice(0,210));
    proj.output=output;job.status='COMPLETED';
    job.detail='720×1280 · 30 FPS · MP4 готов'+(documentMode?' · Режим документов':hasTransition?' · Плавные переходы':'')+(opts.subtitleSource==='uploaded'&&hasCaptions?' · SRT':'')
      +(quality.status==='WARN'?' · Есть замечания по качеству':' · Проверка качества пройдена');
  }catch(e){job.status='FAILED';job.detail=String(e.message).slice(0,240);}
  finally{running=false;job.updatedAt=new Date().toISOString();await persist(proj).catch(e=>console.error('[studio-storage] render snapshot: '+String(e?.code||e?.message).slice(0,100)));}
}
const html=await readFile(new URL('./video.html',import.meta.url));
const freeStartPage=await readFile(new URL('./free-start/index.html',import.meta.url));
const freeStartLogic=await readFile(new URL('./free-start/logic.js',import.meta.url));
const freeStartWasm=await readFile(new URL('./free-start/wasm.js',import.meta.url));
const freeStartApp=await readFile(new URL('./free-start/app.js',import.meta.url));
const freeStartManifest=await readFile(new URL('./free-start/manifest.webmanifest',import.meta.url));
const freeStartIcon=await readFile(new URL('./free-start/icon.svg',import.meta.url));
const freeStartSw=await readFile(new URL('./free-start/sw.js',import.meta.url));
const clientPortalPage=await readFile(new URL('./client.html',import.meta.url));
const clientPortalScript=await readFile(new URL('./client-orders-portal.js',import.meta.url));
const clientAdminScript=await readFile(new URL('./client-orders-admin-ui.js',import.meta.url));
const shareWorker=await readFile(new URL('./voice-share-sw.js',import.meta.url));
const voiceInboxScript=await readFile(new URL('./voice-inbox.js',import.meta.url));
const freeQwenScript=await readFile(new URL('./free-qwen.js',import.meta.url));
const freeCommonsUiScript=await readFile(new URL('./free-commons-ui.js',import.meta.url));
const freeArchivePlanScript=await readFile(new URL('./free-archive-plan.js',import.meta.url));
const freeLocalImageScript=await readFile(new URL('./free-local-image.js',import.meta.url));
const freeLocalImageUiScript=await readFile(new URL('./free-local-image-ui.js',import.meta.url));
const freeImageBatchUiScript=await readFile(new URL('./free-image-batch-ui.js',import.meta.url));
const freeImageQualityScript=await readFile(new URL('./free-image-quality.js',import.meta.url));
const freeScenePromptScript=await readFile(new URL('./free-scene-prompt.js',import.meta.url));
const freeImageUpscaleScript=await readFile(new URL('./free-image-upscale.js',import.meta.url));
const freeGpuKitScript=await readFile(new URL('./free-gpu-kit.js',import.meta.url));
const freeGpuKitUiScript=await readFile(new URL('./free-gpu-kit-ui.js',import.meta.url));
const gpuZimageRunner=await readFile(new URL('./gpu-zimage-runner.py',import.meta.url));
const wanMotionKitScript=await readFile(new URL('./free-wan-motion-kit.js',import.meta.url));
const wanMotionUiScript=await readFile(new URL('./free-wan-motion-ui.js',import.meta.url));
const gpuWanRunner=await readFile(new URL('./gpu-wan-runner.py',import.meta.url));
const wanFreeColabNotebook=await readFile(new URL('./wan-free-colab.ipynb',import.meta.url));
const freePersonCutoutScript=await readFile(new URL('./free-person-cutout.js',import.meta.url));
const freeParallaxUiScript=await readFile(new URL('./free-parallax-ui.js',import.meta.url));
const freeMusicUiScript=await readFile(new URL('./free-music-ui.js',import.meta.url));
const freePipelineUiScript=await readFile(new URL('./free-pipeline-ui.js',import.meta.url));
const freeTopicUiScript=await readFile(new URL('./free-topic-ui.js',import.meta.url));
const voiceHandoffPage=await readFile(new URL('./voice-handoff.html',import.meta.url));
const appManifest=await readFile(new URL('./manifest.webmanifest',import.meta.url));
const appVectorIcon=await readFile(new URL('./studio-icon.svg',import.meta.url));
const png192=createPwaIcon(192),png512=createPwaIcon(512);
const home=Buffer.from('<!doctype html><html lang="ru"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/video.html"><a href="/video.html">Открыть Голосовая Studio</a></html>');
const server=http.createServer(async (req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    const pathname=url.pathname;
    // Strict allowlist for build-pinned public 3D assets. No proxy or arbitrary paths.
    if(req.method==='GET'&&(/^\/studio-assets\/(?:Male\/(?:Suit|Casual_2|Casual_Hoodie|Worker|Adventurer|Beach)|Female\/(?:Casual|Formal|Worker|Adventurer))\.glb$/.test(pathname)||/^\/studio-assets\/props\/(?:bookcaseopen|books|chairdesk|chaircushion|desk|computerscreen|computerkeyboard|computermouse|lamproundtable|lamproundfloor|pottedplant|cardboardboxclosed|cardboardboxopen|tableround|kitchencoffeemachine|bench|rock-largea|rock-largec|tree-pinedefaulta|tree-pinedefaultb|tree-palmdetailedtall|plant-bushdetailed|cup-coffee|cup-saucer|loungedesignsofa|rugrectangle|sidetabledrawers|stoolbar|lampwall|lampsquaretable|trashcan|radio|kitchencabinetdrawer|kitchenfridgesmall|glass|cake|plate-dinner|grass-large|flower-yellowa|stone-smalla|tree-oak|building-d|building-h)\.glb$/.test(pathname)||(/^\/studio-assets\/pilot\/(?:daniel_formal|sophia_formal|ethan_casual|emma_casual|arjun_smart|mia_smart)\.glb$/.test(pathname)&&process.env.STUDIO_REALISTIC_PILOT==='1')||pathname==='/studio-assets/pilot/NOTICE.txt'||pathname==='/studio-assets/LICENSE-Quaternius.txt'||pathname==='/studio-assets/manifest.json'||pathname==='/studio-assets/materials/manifest.json'||/^\/studio-assets\/materials\/(?:wood-floor|concrete-floor|masonry|plaster)-(?:diff|rough)\.jpg$/.test(pathname))){
      const content=await readFile(new URL('./'+pathname.slice(1),import.meta.url));
      res.writeHead(200,{'Content-Type':pathname.endsWith('.glb')?'model/gltf-binary':pathname.endsWith('.jpg')?'image/jpeg':pathname.endsWith('.json')?'application/json':'text/plain; charset=utf-8','Content-Length':content.length,'Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'});res.end(content);return;
    }
    // Public synthetic QA samples only. No user files or arbitrary paths.
    if(req.method==='GET'&&/^\/studio-visual-proof\/(?:report\.json|realistic-audit\.json|realistic-pilot\.jpg|realistic-pilot\.webm|realistic-fullhd\.(?:webm|mp4)|realistic-cast\.jpg|realistic-environment\.jpg|realistic-walk\.jpg|realistic-contact\.jpg|realistic-expressions\.jpg|realistic-actions\.jpg|realistic-looks\.jpg|realistic-camera\.jpg|realistic-physical\.jpg|realistic-ensemble\.jpg|realistic-objects\.jpg|realistic-period\.jpg|realistic-wardrobe\.jpg|studio-batch-report\.json|(?:history|mystery|science|technology|travel|friendship)\.jpg|(?:studio|diagnostic)-(?:history|mystery|science|technology|travel|friendship)\.webm)$/.test(pathname)){
      const file=new URL('.'+pathname,import.meta.url);let info;try{info=await stat(file);}catch{return fail(res,404,'Proof not available');}
      res.writeHead(200,{'Content-Type':pathname.endsWith('.json')?'application/json':pathname.endsWith('.jpg')?'image/jpeg':pathname.endsWith('.mp4')?'video/mp4':'video/webm','Content-Length':info.size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});createReadStream(file).pipe(res);return;
    }
    // Motion Lab is a standalone code-animation canvas. No external AI requests.
    if(req.method==='GET'&&['/motion-lab.html','/motion-engine.js','/motion-director.js','/motion-lab-ui.js','/motion-cinema.js','/motion-soundscape.js','/motion-audio-mixer.js','/motion-quality.js','/motion-offline-export.js','/motion-3d.js','/motion-assets.bundle.js'].includes(pathname)){
      const content=await readFile(new URL('./'+pathname.slice(1),import.meta.url));
      res.writeHead(200,{'Content-Type':pathname.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8',
        'Content-Length':content.length,'Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'self' blob: data:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' blob:; media-src 'self' blob:; img-src 'self' data: blob:; frame-ancestors 'none'"});
      res.end(content);return;
    }
    if(req.method==='GET'&&['/free-start','/free-start/','/free-start/index.html',
      '/free-start/logic.js','/free-start/wasm.js','/free-start/app.js','/free-start/sw.js',
      '/free-start/icon.svg','/free-start/manifest.webmanifest'].includes(pathname)){
      const mime=pathname.endsWith('.js')?'text/javascript; charset=utf-8':
       pathname.endsWith('.svg')?'image/svg+xml':
       pathname.endsWith('.webmanifest')?'application/manifest+json':
       'text/html; charset=utf-8';
      const content=pathname==='/free-start/logic.js'?freeStartLogic:
       pathname==='/free-start/wasm.js'?freeStartWasm:
       pathname==='/free-start/app.js'?freeStartApp:
       pathname==='/free-start/sw.js'?freeStartSw:
       pathname==='/free-start/icon.svg'?freeStartIcon:
       pathname==='/free-start/manifest.webmanifest'?freeStartManifest:
       freeStartPage;
      res.writeHead(200,{
       'Content-Type':mime,'Cache-Control':'no-store',
       'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
       'Content-Security-Policy':"default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; worker-src 'self' blob:; manifest-src 'self'; connect-src 'self' blob:; style-src 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'"
      });
      res.end(content);
      return;
    }
    if(pathname==='/client.html'&&req.method==='GET'){
      res.writeHead(200,{
       'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
       'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
       'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
      });
      res.end(clientPortalPage);return;
    }
    if(req.method==='GET'&&(pathname==='/client-orders-portal.js'||pathname==='/client-orders-admin-ui.js')){
      res.writeHead(200,{
       'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store',
       'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
      });
      res.end(pathname==='/client-orders-portal.js'?clientPortalScript:clientAdminScript);return;
    }
    if(pathname==='/api/studio-orders/stripe/webhook'){
      // Stripe sends the signature over raw bytes. Never JSON.parse before
      // verifying the authenticated HMAC and five-minute timestamp.
      if(req.method!=='POST')return fail(res,405,'Method not allowed');
      if(!stripeConfig.ready)return fail(res,503,'Платёжный провайдер не настроен.');
      if(!/^application\/json(?:;|$)/i.test(String(req.headers['content-type']||'')))
       return fail(res,415,'Expected application/json');
      try{
       const raw=await limitBody(req,65536);
       const event=verifyStripeWebhook(raw,req.headers['stripe-signature'],
        stripeConfig.webhookSecret);
       const paid=paidSessionEvent(event,stripeConfig);
       if(paid){
        const result=await clientOrders.confirmStripe(paid);
        return json(res,200,{received:true,...result,gpuDispatchAuthorized:false});
       }
       const adverse=adverseStripeEvent(event,stripeConfig);
       if(adverse){
        const result=await clientOrders.recordAdverseStripe(adverse);
        return json(res,200,{received:true,...result,gpuDispatchAuthorized:false});
       }
       return json(res,200,{received:true,ignored:true,gpuDispatchAuthorized:false});
      }catch(error){
       const code=error instanceof StripeBridgeError||error instanceof OrderError?
        error.statusCode:500;
       return fail(res,code,String(error?.message||error).slice(0,200));
      }
    }
    if(pathname==='/api/studio-orders/admin/delivery-upload'){
      if(req.method!=='POST')return fail(res,405,'Метод не разрешён.');
      if(!authed(req))return fail(res,401,'Требуется код владельца.');
      if(String(req.headers['x-studio-delivery-review']||'')!=='OWNER_REVIEWED_FINAL_MP4')
       return fail(res,403,'Требуется явное подтверждение проверки финального MP4 владельцем.');
      const origin=String(req.headers.origin||'');
      if(origin){
       let allowed=false;try{allowed=new URL(origin).host===req.headers.host;}catch{}
       if(!allowed)return fail(res,403,'Загрузка с внешнего сайта запрещена.');
      }
      if(String(req.headers['content-type']||'').split(';')[0].trim().toLowerCase()!=='video/mp4')
       return fail(res,415,'Ожидается video/mp4.');
      const orderId=url.searchParams.get('orderId');
      try{
       const expected=clientOrders.deliveryTarget({orderId,owner:true});
       if(expected.alreadyDelivered)return fail(res,409,'Готовый MP4 уже существует.');
       if(Number(req.headers['content-length']||0)>40*1024*1024)
        return fail(res,413,'Максимальный размер результата 40 МБ.');
       const buffer=await limitBody(req,40*1024*1024);
       const result=await clientDeliverables.publish({
        orderId,buffer,expectedSeconds:expected.durationSeconds,
        preflight:async()=>{
         const check=clientOrders.deliveryTarget({orderId,owner:true});
         if(check.alreadyDelivered)throw new DeliveryError(409,'Готовый MP4 уже существует.');
        },
        onCommitted:info=>clientOrders.confirmDelivery(info)
       });
       return json(res,200,{delivered:true,orderId,sha256:result.sha256,
        bytes:result.bytes,media:result.verified,
        gpuDispatchAuthorized:false,gpuSpentCents:0});
      }catch(error){
       return fail(res,error instanceof OrderError||error instanceof DeliveryError?
        error.statusCode:500,String(error?.message||error).slice(0,190));
      }
    }
    if(pathname==='/api/studio-orders/client/delivery'){
      if(req.method!=='GET')return fail(res,405,'Метод не разрешён.');
      const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(String(req.headers.authorization||''));
      if(!match)return fail(res,401,'Нужен личный ключ клиента.');
      const orderId=url.searchParams.get('orderId');
      try{
       // Tenant ownership and live paid status are checked before any
       // filesystem or stream operation.
       const approved=clientOrders.deliveryTarget({token:match[1],orderId});
       const output=await clientDeliverables.verifiedFile({
        orderId,expectedHash:approved.sha256,expectedBytes:approved.bytes
       });
       // Recheck after digest verification: refund/dispute can arrive while
       // reading a large media file.
       clientOrders.deliveryTarget({token:match[1],orderId});
       res.writeHead(200,{
        'Content-Type':'video/mp4','Content-Length':output.bytes,
        'Content-Disposition':'attachment; filename="golosovaya-'+orderId+'.mp4"',
        'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
        'Referrer-Policy':'no-referrer'
       });
       createReadStream(output.file).pipe(res);
       return;
      }catch(error){
       return fail(res,error instanceof OrderError||error instanceof DeliveryError?
        error.statusCode:500,String(error?.message||error).slice(0,190));
      }
    }
    if(pathname.startsWith('/api/studio-orders/')){
      // Strict access separation: only owner staging code may reach admin.
      // Bearer customer key can reach ONLY /client/*; it never enters
      // the existing /api/video/* model or rendering/project routes.
      const admin=pathname.startsWith('/api/studio-orders/admin/');
      const client=pathname.startsWith('/api/studio-orders/client/');
      if(!admin&&!client)return fail(res,404,'Неизвестная операция заявки.');
      if(admin&&!authed(req))return fail(res,401,'Требуется код владельца.');
      let token='';
      if(client){
        const bearer=String(req.headers.authorization||'');
        const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(bearer);
        if(!match)return fail(res,401,'Требуется индивидуальный ключ клиента.');
        token=match[1];
      }
      const action=pathname.slice((admin?'/api/studio-orders/admin/':'/api/studio-orders/client/').length);
      if(req.method==='GET'&&admin&&action==='queue'){
       return json(res,200,clientOrders.productionQueue());
      }
      if(req.method==='GET'&&action==='list'){
        try{
          const response=admin?clientOrders.listAdmin():clientOrders.listClient(token);
          response.readiness={...response.readiness,...publicCheckoutReadiness(stripeConfig),
           gpuProvisioningConfigured:false,gpuDispatchAuthorized:false};
          for(const item of response.orders){
           if(!item.quote)continue;
           item.quote={...item.quote,checkoutAvailable:Boolean(stripeConfig.ready)&&
            item.status==='AWAITING_PAYMENT'&&item.paid===false};
          }
          return json(res,200,response);
        }
        catch(error){return fail(res,error instanceof OrderError?error.statusCode:500,
         String(error?.message||error).slice(0,200));}
      }
      if(req.method!=='POST')return fail(res,405,'Метод не разрешён.');
      // Reject cross-site mutations and all simple HTML form content types.
      const origin=String(req.headers.origin||'');
      if(origin){
        let same=false;
        try{same=new URL(origin).host===req.headers.host;}catch{}
        if(!same)return fail(res,403,'Внешний сайт не может изменять заявки.');
      }
      if(!/^application\/json(?:;|$)/i.test(String(req.headers['content-type']||'')))
        return fail(res,415,'Требуется application/json.');
      let payload;
      try{
        const raw=await limitBody(req,4096);
        payload=JSON.parse(raw.toString('utf8'));
        if(!payload||typeof payload!=='object'||Array.isArray(payload))
          throw Error('Invalid JSON object');
      }catch{return fail(res,400,'Нужен корректный JSON до 4 КБ.');}
      try{
        let result;
        if(admin){
          switch(action){
           case 'invite':result=await clientOrders.invite(payload);break;
           case 'quote':result=await clientOrders.quote(payload);break;
           case 'plan':result=await clientOrders.planProduction(payload);break;
           case 'enqueue':result=await clientOrders.enqueueProduction(payload);break;
           case 'cancel-queue':result=await clientOrders.cancelProduction(payload);break;
           case 'ticket':result=clientOrders.productionTicket(payload);break;
           case 'verify':result=await clientOrders.verify(payload);break;
           case 'reject':result=await clientOrders.reject(payload);break;
           case 'revoke':result=await clientOrders.revoke(payload);break;
           default:return fail(res,404,'Неизвестная операция владельца.');
          }
        }else{
          switch(action){
           case 'create':result=await clientOrders.create({...payload,token});break;
           case 'checkout':{
            if(!stripeConfig.ready)return fail(res,503,'Stripe Checkout не подключён владельцем.');
            const target=clientOrders.checkoutTarget({token,orderId:payload.orderId});
            if(target.existingSession){
             result={url:target.existingSession.url,mode:target.existingSession.mode,
              orderId:target.id,existing:true};break;
            }
            const session=await createCheckout({
             order:target,clientId:target.clientId,config:stripeConfig
            });
            result=await clientOrders.attachCheckout({
             token,orderId:target.id,session
            });
            break;
           }
           case 'claim':result=await clientOrders.claim({...payload,token});break;
           case 'cancel':result=await clientOrders.cancel({...payload,token});break;
           default:return fail(res,404,'Неизвестная операция клиента.');
          }
        }
        return json(res,200,result);
      }catch(error){
        return fail(res,error instanceof OrderError||error instanceof StripeBridgeError||error instanceof BudgetGateError?error.statusCode:500,
         String(error?.message||error).slice(0,200));
      }
    }
    if(pathname==='/voice-handoff.html'&&req.method==='GET'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"});
      res.end(voiceHandoffPage);return;
    }
    if(pathname.startsWith('/api/video/voice-handoff/')){
      const action=pathname.slice('/api/video/voice-handoff/'.length);
      const origin=String(req.headers.origin||'');
      if(action==='complete'&&req.method==='OPTIONS'){
        if(!studioVoiceOriginAllowed(origin,'https://studio-ffmpeg-production.up.railway.app'))return fail(res,403,'Недоверенный сайт');
        res.writeHead(204,{
         'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS',
         'Access-Control-Allow-Headers':'Content-Type, X-Voice-Handoff',
         'Access-Control-Max-Age':'600','Vary':'Origin','Cache-Control':'no-store'
        });res.end();return;
      }
      if(action==='create'&&req.method==='POST'){
        if(!authed(req))return fail(res,401,'Неверный код доступа');
        const id=url.searchParams.get('projectId');
        if(!matchId(id))return fail(res,400,'Неверный идентификатор проекта');
        let item;
        try{item=voiceHandoffs.issue(id,url.searchParams.get('mode')==='motion'?'motion':'project');}catch(error){return fail(res,429,error.message);}
        return json(res,200,{ticket:item.token,expiresAt:new Date(item.expiresAt).toISOString(),
          expiresInSeconds:item.expiresInSeconds,uploadPage:'/voice-handoff.html#ticket='+item.token,
          projectId:id,externalAIRequests:0,requiresProviderApiKey:false});
      }
      if(action==='cancel'&&req.method==='POST'){
        if(!authed(req))return fail(res,401,'Неверный код доступа');
        return json(res,200,{cancelled:voiceHandoffs.cancel(String(req.headers['x-voice-handoff']||''))});
      }
      if(action==='motion-voice'&&req.method==='GET'){
        if(!authed(req))return fail(res,401,'Неверный код доступа');
        const id=url.searchParams.get('projectId');
        if(!matchId(id))return fail(res,400,'Неверный идентификатор проекта');
        const p=projects.get(id)||loadProjectState(id,projectRoot(id)),file=p?.files?.voice;
        if(!file||p.voiceSource!=='uploaded')return json(res,202,{ready:false});
        const info=await stat(file).catch(()=>null);
        if(!info?.isFile()||info.size<80||info.size>38e6)return fail(res,422,'Файл озвучки недоступен или превышает 38 МБ');
        const ext=path.extname(file).toLowerCase(),types={'.wav':'audio/wav','.mp3':'audio/mpeg','.m4a':'audio/mp4','.ogg':'audio/ogg','.opus':'audio/ogg','.flac':'audio/flac','.aac':'audio/aac','.webm':'audio/webm'};
        res.writeHead(200,{'Content-Type':types[ext]||'application/octet-stream','Content-Length':info.size,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});createReadStream(file).pipe(res);return;
      }
      if(action==='complete'&&req.method==='POST'){
        // Cross-origin is restricted to the original published voice app.
        // Standalone browser transfer on this origin has no Origin header.
        if(origin&&!studioVoiceOriginAllowed(origin,'https://studio-ffmpeg-production.up.railway.app'))
          return fail(res,403,'Сайт отправителя не разрешён');
        if(origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');}
        const ticket=String(req.headers['x-voice-handoff']||'');
        if(parallaxBusy||voiceTransferBusy||running||autoBusy||asrBusy||freeVoiceBusy||motionBusy||imageBusy)
          return fail(res,409,'Сервер занят. Передача голоса пока невозможна');
        const pending=voiceHandoffs.reserve(ticket);
        if(!pending)return fail(res,401,'Ссылка истекла, использована или недействительна');
        const max=pending.mode==='motion'?38e6:40*1024*1024;
        const size=Number(req.headers['content-length']||0);
        if(size>max){voiceHandoffs.release(ticket);return fail(res,413,'Аудиофайл больше 40 МБ');}
        voiceTransferBusy=true;
        let target=null;
        try{
          const project=store(pending.projectId);
          if(['QUEUED','PROCESSING','TRANSCRIBING','SPEAKING'].includes(project.job.status))
            throw Error('Монтаж проекта ещё выполняется');
          const bytes=await limitBody(req,max);
          if(bytes.length<80)throw Error('Аудиофайл пуст');
          const format=extFor('voice',String(req.headers['content-type']||''),bytes);
          if(!format)throw Error('Неизвестный формат аудио: нужны WAV, MP3, M4A, OGG, FLAC и другие поддерживаемые файлы');
          target=path.join(projectRoot(pending.projectId),pending.projectId+'-handoff-'+randomBytes(7).toString('hex')+'.'+format);
          await writeFile(target,bytes);
          const duration=await secondsOf(target);
          if(!Number.isFinite(duration)||duration<0.5||duration>300)throw Error('Неверная длительность аудио (0,5–300 сек.)');
          if(pending.mode==='motion'&&(duration<6||duration>60))throw Error('Для 3D Studio нужна озвучка 6–60 секунд');
          const previous=project.files.voice,priorSource=project.voiceSource,previousTime=project.voiceUpdatedAt,previousSubtitle=project.files.subtitle,previousOrigin=project.subtitleOrigin,previousASR=project.asrJob;
          project.files.voice=target;project.voiceSource='uploaded';project.voiceUpdatedAt=new Date().toISOString();
          delete project.files.subtitle;project.subtitleOrigin=null;
          project.asrJob={status:'EMPTY',attempts:0};
          try{await persist(project);}
          catch(error){if(previous===undefined)delete project.files.voice;else project.files.voice=previous;project.voiceSource=priorSource;project.voiceUpdatedAt=previousTime;if(previousSubtitle===undefined)delete project.files.subtitle;else project.files.subtitle=previousSubtitle;project.subtitleOrigin=previousOrigin;project.asrJob=previousASR;throw error;}
          voiceHandoffs.finish(ticket);
          if(previous&&previous!==target&&previous.includes('-handoff-')&&path.dirname(previous)===projectRoot(pending.projectId))await rm(previous,{force:true}).catch(()=>{});
          return json(res,200,{ok:true,voiceReady:true,projectId:pending.projectId,
            duration:Number(duration.toFixed(2)),format,externalAIRequests:0});
        }catch(error){
          if(target)await rm(target,{force:true}).catch(()=>{});
          voiceHandoffs.release(ticket);
          return fail(res,422,'Передача голоса: '+String(error?.message||error).slice(0,170));
        }finally{voiceTransferBusy=false;}
      }
      return fail(res,404,'Неизвестная операция передачи голоса');
    }
    if(req.method==='GET' && pathname==='/health')return json(res,200,{ok:true,service:'golosovaya-studio-stage',ai:paidAIAllowed()&&writerConfigured(),render:true,asr:asrAvailable(),images:paidAIAllowed()&&imagesConfigured(),imageAuthStatus:imageApiStatus,video:paidAIAllowed()&&videoConfigured(),storage:volumeState,freeOnly:!paidAIAllowed(),offlineVoice:offlineVoiceAvailable(),motionTopic:Boolean(localWriter),freeMusic:true});
    if(req.method==='GET' && pathname==='/api/video/capabilities')return json(res,200,{ai:paidAIAllowed()&&writerConfigured(),images:paidAIAllowed()&&imagesConfigured(),imageAuthStatus:imageApiStatus,video:paidAIAllowed()&&videoConfigured(),videoModel:paidAIAllowed()?VIDEO_MODEL:null,videoEstimatedCostUsd:paidAIAllowed()?VIDEO_ESTIMATED_COST_USD:0,videoBillingStatus:!paidAIAllowed()?'disabled_free_only':process.env.STUDIO_VIDEO_BILLING_STATUS==='insufficient_credits'?'insufficient_credits':videoConfigured()?'not_verified':'off',music:false,freeMusic:true,render:true,renderAssets:true,remoteStaging:true,localRender:false,asr:asrAvailable(),storage:volumeState,freeOnly:!paidAIAllowed(),freeVoice:offlineVoiceAvailable()});
    if(req.method==='GET' && pathname==='/api/video/free/engines')return json(res,200,{...freeStackCapabilities({render:true,whisper:asrAvailable()}),browserWriter:{engine:'Qwen3-0.6B-q4f16_1-MLC',status:'on-device-when-WebGPU-supported',requiresApiKey:false,execution:'client-device',network:'public-model-download-only'},browserImage:{engine:'onnx-community/Janus-Pro-1B-ONNX',status:'experimental-unverified-on-device',requiresApiKey:false,execution:'client-WebGPU',downloadGBApprox:2.4,sourceResolution:'384x384'},personMotion:{engine:'MediaPipe-SelfieSegmenter+FFmpeg',status:'CPU-2.5d-implemented-on-device-segmentation-unverified',requiresApiKey:false,execution:'browser-CPU-plus-server-FFmpeg',modelDownloadApproxKB:250,articulatedAnimation:false},proceduralMusic:{engine:'original-cpu-instrumental',status:'ready',moods:MUSIC_MOODS,requiresApiKey:false,externalAIRequests:0,aiGenerated:false}});
    // Offline original ART, never represented as factual archive material or AI.
    // Generates PNG with local FFmpeg and the built-in SVG rasterizer.
    if(pathname==='/api/video/free/illustration'&&req.method==='POST'){
      if(!authed(req))return fail(res,401,'Неверный код доступа');
      const projectId=url.searchParams.get('projectId');
      if(!matchId(projectId))return fail(res,400,'Неверный проект');
      if(illustrationBusy||commonsBusy||freeVoiceBusy||freeMusicBusy||autoBusy||
         motionBusy||running||asrBusy||parallaxBusy||imageBusy||voiceTransferBusy)
        return fail(res,409,'Сервер занят обработкой другого материала');
      let body;
      try{body=JSON.parse((await limitBody(req,1300)).toString('utf8'));}
      catch{return fail(res,400,'Некорректные параметры иллюстрации');}
      const concept=Number(body?.conceptIndex),index=Number(body?.sceneIndex);
      if(!Number.isInteger(concept)||concept<0||concept>2||
         !Number.isInteger(index)||index<0||index>11)
        return fail(res,400,'Некорректный номер сцены');
      let generated;
      try{generated=makeOriginalIllustration({topic:body.topic||'',
        hint:body.sceneHint||'',index,kind:body.kind||'auto'});}
      catch(error){return fail(res,400,String(error?.message||error).slice(0,150));}
      const project=store(projectId),key=concept+'-'+index,previous=project.clips[key];
      if(previous&&body.replace!==true)
        return fail(res,409,'Кадр уже существует. Без явного разрешения не заменяем');
      if(previous&&previous.source!=='original-illustration')
        return fail(res,409,'Нельзя случайно заменить архивное фото или исходник клиента. Выбери другой способ редактирования');
      if((project.illustrationAttempts||0)>=18)
        return fail(res,429,'Лимит оригинальных иллюстраций в проекте — 18');
      const today=new Date().toISOString().slice(0,10);
      if(illustrationDay.day!==today)illustrationDay={day:today,count:0};
      if(illustrationDay.count>=40)
        return fail(res,429,'Дневной лимит бесплатных иллюстраций исчерпан');
      illustrationBusy=true;illustrationDay.count++;
      const target=path.join(projectRoot(projectId),projectId+'-original-art-'+randomBytes(9).toString('hex')+'.png');
      const oldFormat=project.formats[key],oldAttempts=project.illustrationAttempts||0;
      try{
        const art=await renderOriginalIllustration({topic:body.topic||'',
          hint:body.sceneHint||'',index,kind:generated.kind,outputPath:target});
        project.clips[key]={path:target,format:'png',source:'original-illustration',
          illustrationKind:art.kind,accurateHistoricalArchive:false,aiGenerated:false};
        project.formats[key]='png';
        project.illustrationAttempts=oldAttempts+1;
        try{await persist(project);}
        catch(error){
          if(previous)project.clips[key]=previous;else delete project.clips[key];
          if(oldFormat)project.formats[key]=oldFormat;else delete project.formats[key];
          project.illustrationAttempts=oldAttempts;
          throw error;
        }
        if(previous&&previous.source==='original-illustration'&&previous.path!==target&&
           path.dirname(previous.path)===projectRoot(projectId))
          await rm(previous.path,{force:true}).catch(()=>{});
        return json(res,200,{ok:true,scene:key,kind:art.kind,
          source:'original-illustration',historicalPhoto:false,aiGenerated:false,
          externalAIRequests:0,license:'original illustration',bytes:art.bytes,
          note:'Оригинальный рисунок не является архивным доказательством событий'});
      }catch(error){
        await rm(target,{force:true}).catch(()=>{});
        return fail(res,422,'Не удалось создать бесплатный кадр: '+String(error?.message||error).slice(0,180));
      }finally{illustrationBusy=false;}
    }
    // Licensed historical MOVING footage. Source stays on trusted Wikimedia
    // host, only a silent short segment is re-encoded with the local FFmpeg.
    // Never pretend a newsreel depicts the moment described by the voice.
    if(pathname.startsWith('/api/video/free/commons-video/')){
      if(!authed(req))return fail(res,401,'Неверный код доступа');
      const action=pathname.slice('/api/video/free/commons-video/'.length);
      const day=new Date().toISOString().slice(0,10);
      if(commonsVideoDay.day!==day)commonsVideoDay={day,searches:0,imports:0};
      if(action==='search'&&req.method==='GET'){
        if(commonsBusy||imageBusy)return fail(res,409,'Выполняется предыдущий поиск');
        if(commonsVideoDay.searches>=30)return fail(res,429,'Дневной лимит поиска архива исчерпан');
        commonsBusy=true;commonsVideoDay.searches++;
        try{
          const items=await searchCommonsVideos(url.searchParams.get('q'));
          // No scene auto-match: titles and permissions do not establish
          // which exact people or historic moment a newsreel depicts.
          return json(res,200,{source:'Wikimedia Commons',kind:'original-historical-video',
            items,manualRelevanceApprovalRequired:true,noAiRequests:true});
        }catch(error){return fail(res,502,'Поиск хроники: '+String(error?.message||error).slice(0,165));}
        finally{commonsBusy=false;}
      }
      if(action==='import'&&req.method==='POST'){
        if(commonsBusy||imageBusy||autoBusy||motionBusy||running||asrBusy||parallaxBusy)
          return fail(res,409,'Подожди окончания предыдущей обработки');
        if(commonsVideoDay.imports>=20)return fail(res,429,'Дневной лимит архивных файлов исчерпан');
        let body;try{body=JSON.parse((await limitBody(req,3000)).toString('utf8'));}
        catch{return fail(res,400,'Некорректный запрос импорта хроники');}
        if(!matchId(body?.projectId))return fail(res,400,'Неверный проект');
        const concept=Number(body.conceptIndex),index=Number(body.sceneIndex);
        if(!Number.isInteger(concept)||concept<0||concept>2||!Number.isInteger(index)||index<0||index>11)
          return fail(res,400,'Неверный номер сцены');
        if(body.confirmedHistoricalContext!==true)return fail(res,422,
          'Перед импортом необходимо подтвердить, что хроника соответствует сюжету');
        if(body.framingMode!==undefined&&!['preserve','fill'].includes(body.framingMode))
          return fail(res,422,'Кадрирование хроники: только сохранить оригинал или заполнить вертикальный кадр');
        let excerpt;
        try{excerpt=validateExtractWindow(body.startSeconds??0,body.clipSeconds??4);}
        catch(error){return fail(res,422,error.message);}
        const project=store(body.projectId),key=concept+'-'+index,previous=project.clips[key];
        if(previous&&body.replace!==true)return fail(res,409,
          'Сцена уже содержит файл: подтверждение замены обязательно');
        if(Object.values(project.clips).filter(x=>x.source==='commons-video').length>=6&&!previous)
          return fail(res,429,'Для одного проекта доступно не более шести импортов хроники');
        commonsBusy=true;commonsVideoDay.imports++;
        const base=path.join(projectRoot(body.projectId),body.projectId+'-commons-motion-'+randomBytes(7).toString('hex'));
        let saved=null;
        try{
          const video=await resolveCommonsVideo(body.title);
          const bytes=await downloadCommonsVideo(video);
          const rawFile=base+'.'+video.format;
          saved=base+'.mp4';
          try{
            await writeFile(rawFile,bytes,{flag:'wx',mode:0o600});
            await transcodeCommonsExcerpt(rawFile,saved,{
              startSeconds:excerpt.start,clipSeconds:excerpt.duration});
          }finally{await rm(rawFile,{force:true}).catch(()=>{});}
          const duration=await secondsOf(saved);
          if(!Number.isFinite(duration)||duration<1.9||duration>7.4)
            throw Error('Выбранный отрывок не содержит нужной длительности видео');
          const clip={
            path:saved,format:'mp4',source:'commons-video',
            sourceTitle:video.title,sourcePage:video.sourceUrl,license:video.license,
            licenseUrl:video.licenseUrl,creator:video.creator,
            attributionRequired:video.attributionRequired,
            originalVideoDescription:video.description,
            excerptStartSeconds:excerpt.start,excerptSeconds:duration,
            videoFramingMode:body.framingMode==='fill'?'fill':'preserve'
          };
          project.clips[key]=clip;project.formats[key]='mp4';
          try{await persist(project);}
          catch(error){
            if(previous){project.clips[key]=previous;project.formats[key]=previous.format;}
            else{delete project.clips[key];delete project.formats[key];}
            throw error;
          }
          if(previous?.source==='commons-video'&&previous.path!==saved&&
             path.dirname(previous.path)===projectRoot(body.projectId))
            await rm(previous.path,{force:true}).catch(()=>{});
          return json(res,200,{ok:true,scene:key,kind:'historical-footage',
            source:video.sourceUrl,title:video.title,license:video.license,
            attributionRequired:video.attributionRequired,duration,
            originalAudioRemoved:true,size:(await stat(saved)).size,paidAIRequests:0});
        }catch(error){
          if(saved)await rm(saved,{force:true}).catch(()=>{});
          return fail(res,502,'Не удалось импортировать хронику: '+String(error?.message||error).slice(0,185));
        }finally{commonsBusy=false;}
      }
      return fail(res,404,'Неизвестный метод архива видео');
    }
    if(pathname.startsWith('/api/video/free/commons/')){
      if(!authed(req))return fail(res,401,'Неверный код доступа');
      const action=pathname.slice('/api/video/free/commons/'.length);
      const date=new Date().toISOString().slice(0,10);
      if(commonsDay.day!==date)commonsDay={day:date,searches:0,imports:0};
      if(action==='search'&&req.method==='GET'){
        if(commonsBusy||imageBusy)return fail(res,409,'Подождите окончания предыдущего поиска');
        if(commonsDay.searches>=30)return fail(res,429,'Дневной лимит поиска архивных кадров исчерпан');
        const q=url.searchParams.get('q')||'';
        commonsBusy=true;commonsDay.searches++;
        try{
          const items=await searchCommons(q);
          return json(res,200,{source:'Wikimedia Commons',licenseScope:'public-domain-CC0-and-CC-BY-with-credits',items,externalAIRequests:0});
        }catch(error){return fail(res,502,'Поиск Wikimedia: '+String(error?.message||error).slice(0,150));}
        finally{commonsBusy=false;}
      }
      if(action==='credits'&&req.method==='GET'){
        const projectId=url.searchParams.get('projectId');
        if(!matchId(projectId))return fail(res,400,'Неверный проект');
        const items=commonsCredits(store(projectId).clips);
        return json(res,200,{projectId,items,requiresAttribution:items.some(x=>x.attributionRequired)});
      }
      if(action==='import'&&req.method==='POST'){
        if(commonsBusy||imageBusy||autoBusy||motionBusy||running||asrBusy||parallaxBusy)return fail(res,409,'Сервер занят другой обработкой');
        if(commonsDay.imports>=20)return fail(res,429,'Дневной лимит архивных кадров исчерпан');
        let body;try{body=JSON.parse((await limitBody(req,3000)).toString('utf8'));}
        catch{return fail(res,400,'Некорректный запрос импорта архива');}
        if(!matchId(body?.projectId))return fail(res,400,'Неверный проект');
        const concept=Number(body.conceptIndex),index=Number(body.sceneIndex);
        if(!Number.isInteger(concept)||concept<0||concept>2||!Number.isInteger(index)||index<0||index>11)return fail(res,400,'Некорректный номер сцены');
        const project=store(body.projectId),key=concept+'-'+index,previous=project.clips[key];
        if(previous&&body.replace!==true)return fail(res,409,'На этой сцене уже есть файл. Замена требует подтверждения');
        if(Object.values(project.clips).filter(c=>c.source==='commons').length>=10&&!previous)return fail(res,429,'Лимит архива на проект — 10 изображений');
        commonsBusy=true;commonsDay.imports++;
        let target=null;
        const oldFormat=project.formats[key];
        try{
          const photo=await resolveCommonsPhoto(body.title);
          const downloaded=await downloadCommonsPhoto(photo);
          target=path.join(projectRoot(body.projectId),body.projectId+'-commons-'+randomBytes(8).toString('hex')+'.'+downloaded.extension);
          await writeFile(target,downloaded.bytes);
          project.clips[key]={
            path:target,format:downloaded.extension,source:'commons',
            sourceTitle:photo.title,sourcePage:photo.pageUrl,license:photo.license,
            licenseUrl:photo.licenseUrl,creator:photo.creator,attributionRequired:photo.attributionRequired
          };
          project.formats[key]=downloaded.extension;
          await persist(project);
          if(previous?.source==='commons'&&previous.path!==target&&path.dirname(previous.path)===projectRoot(body.projectId))await rm(previous.path,{force:true}).catch(()=>{});
          // Never destroy uploaded customer files or already rendered MP4 files.
          return json(res,200,{ok:true,scene:key,source:photo.pageUrl,license:photo.license,attributionRequired:photo.attributionRequired,size:downloaded.bytes.length,externalAIRequests:0});
        }catch(error){
          if(target){
            if(previous){project.clips[key]=previous;project.formats[key]=oldFormat;}
            else{delete project.clips[key];delete project.formats[key];}
            await rm(target,{force:true}).catch(()=>{});
          }
          return fail(res,502,'Не удалось импортировать изображение: '+String(error?.message||error).slice(0,170));
        }finally{commonsBusy=false;}
      }
      return fail(res,404,'Неизвестный метод архива');
    }
    if(req.method==='GET'&&(pathname==='/manifest.webmanifest'||pathname==='/voice-share-sw.js'||pathname==='/voice-inbox.js'||pathname==='/free-qwen.js'||pathname==='/free-commons-ui.js'||pathname==='/free-archive-plan.js'||pathname==='/free-local-image.js'||pathname==='/free-local-image-ui.js'||pathname==='/free-image-batch-ui.js'||pathname==='/free-image-quality.js'||pathname==='/free-scene-prompt.js'||pathname==='/free-image-upscale.js'||pathname==='/free-gpu-kit.js'||pathname==='/free-gpu-kit-ui.js'||pathname==='/gpu-zimage-runner.py'||pathname==='/free-wan-motion-kit.js'||pathname==='/free-wan-motion-ui.js'||pathname==='/gpu-wan-runner.py'||pathname==='/wan-free-colab.ipynb'||pathname==='/free-person-cutout.js'||pathname==='/free-parallax-ui.js'||pathname==='/free-music-ui.js'||pathname==='/free-pipeline-ui.js'||pathname==='/free-topic-ui.js'||pathname==='/studio-icon.svg'||pathname==='/studio-icon-192.png'||pathname==='/studio-icon-512.png')){
      const list={
        '/manifest.webmanifest':[appManifest,'application/manifest+json'],
        '/voice-share-sw.js':[shareWorker,'text/javascript; charset=utf-8'],
        '/voice-inbox.js':[voiceInboxScript,'text/javascript; charset=utf-8'],
        '/free-qwen.js':[freeQwenScript,'text/javascript; charset=utf-8'],
        '/free-commons-ui.js':[freeCommonsUiScript,'text/javascript; charset=utf-8'],
        '/free-archive-plan.js':[freeArchivePlanScript,'text/javascript; charset=utf-8'],
        '/free-local-image.js':[freeLocalImageScript,'text/javascript; charset=utf-8'],
        '/free-local-image-ui.js':[freeLocalImageUiScript,'text/javascript; charset=utf-8'],
        '/free-image-batch-ui.js':[freeImageBatchUiScript,'text/javascript; charset=utf-8'],
        '/free-image-quality.js':[freeImageQualityScript,'text/javascript; charset=utf-8'],
        '/free-scene-prompt.js':[freeScenePromptScript,'text/javascript; charset=utf-8'],
        '/free-image-upscale.js':[freeImageUpscaleScript,'text/javascript; charset=utf-8'],
        '/free-gpu-kit.js':[freeGpuKitScript,'text/javascript; charset=utf-8'],
        '/free-gpu-kit-ui.js':[freeGpuKitUiScript,'text/javascript; charset=utf-8'],
        '/gpu-zimage-runner.py':[gpuZimageRunner,'text/plain; charset=utf-8'],
        '/free-wan-motion-kit.js':[wanMotionKitScript,'text/javascript; charset=utf-8'],
        '/free-wan-motion-ui.js':[wanMotionUiScript,'text/javascript; charset=utf-8'],
        '/gpu-wan-runner.py':[gpuWanRunner,'text/plain; charset=utf-8'],
        '/wan-free-colab.ipynb':[wanFreeColabNotebook,'application/x-ipynb+json'],
        '/free-person-cutout.js':[freePersonCutoutScript,'text/javascript; charset=utf-8'],
        '/free-parallax-ui.js':[freeParallaxUiScript,'text/javascript; charset=utf-8'],
        '/free-music-ui.js':[freeMusicUiScript,'text/javascript; charset=utf-8'],
        '/free-pipeline-ui.js':[freePipelineUiScript,'text/javascript; charset=utf-8'],
        '/free-topic-ui.js':[freeTopicUiScript,'text/javascript; charset=utf-8'],
        '/studio-icon.svg':[appVectorIcon,'image/svg+xml'],
        '/studio-icon-192.png':[png192,'image/png'],
        '/studio-icon-512.png':[png512,'image/png']
      };
      const [data,type]=list[pathname];
      res.writeHead(200,{
        'Content-Type':type,'Content-Length':data.length,'Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Service-Worker-Allowed':'/',
        'Cross-Origin-Resource-Policy':'same-origin'
      });
      res.end(data);return;
    }
    // Android share data is accepted by the installed same-origin service worker.
    // Never let a public unauthenticated POST upload private voice audio.
    if(pathname==='/share-voice'&&req.method==='POST')return fail(res,405,'Установи Голосовая Studio как приложение и используй меню Поделиться');
    if(req.method==='GET' && (pathname==='/'||pathname==='/index.html'||pathname==='/video.html')){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"frame-ancestors 'none'"});res.end(pathname==='/video.html'?html:home);return;
    }
    if(pathname==='/api/video/image-restore'&&req.method==='POST'){
      if(!authed(req))return fail(res,401,'Неверный код доступа');
      if(imageBusy||motionBusy||running||asrBusy)return fail(res,409,'Сервер занят обработкой материалов');
      const key=url.searchParams.get('key')||'';
      const match=key.match(/^gstudio\/v03\/([A-Za-z0-9-]{10,80})\/(reference|scene)-([0-2])-(?:([0-9])-)?([a-f0-9]{16})$/);
      if(!match||match[2]==='reference'&&match[4]!==undefined||match[2]==='scene'&&match[4]===undefined)
        return fail(res,400,'Недопустимый ключ восстанавливаемого кадра');
      const projectId=match[1],kind=match[2],concept=Number(match[3]),index=kind==='scene'?Number(match[4]):null;
      const project=store(projectId),exists=project.images.get(key);
      if(exists)return json(res,200,{restored:true,key,alreadyPresent:true});
      if(project.images.size>=42)return fail(res,429,'Превышен лимит хранимых кадров');
      const referenceKey=url.searchParams.get('referenceKey')||'';
      if(kind==='scene'){
        if(!/^gstudio\/v03\/[A-Za-z0-9-]{10,80}\/reference-[0-2]-[a-f0-9]{16}$/.test(referenceKey))
          return fail(res,400,'Неверный ключ эталона');
        const reference=project.images.get(referenceKey);
        if(!reference||reference.kind!=='reference'||reference.concept!==concept)return fail(res,409,'Сначала восстанови эталон сцены');
      }
      const requestedType=String(req.headers['content-type']||'').split(';')[0].trim().toLowerCase();
      if(!['image/jpeg','image/png'].includes(requestedType))return fail(res,415,'Разрешены только JPEG/PNG');
      const bytes=await limitBody(req,14*1024*1024);
      if(bytes.length<200)return fail(res,400,'Пустое или повреждённое изображение');
      const extension=extFor('clip',requestedType,bytes);
      if(!['jpg','png'].includes(extension))return fail(res,415,'Неверная сигнатура изображения');
      if(requestedType!==(extension==='jpg'?'image/jpeg':'image/png'))return fail(res,415,'Тип изображения не соответствует содержимому');
      const filename=path.join(projectRoot(projectId),projectId+'-restored-'+randomBytes(9).toString('hex')+'.'+extension);
      await writeFile(filename,bytes);
      try{
        const dimension=await new Promise((resolve,reject)=>{
          const proc=spawn('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=s=x:p=0',filename]);
          let out='';proc.stdout.on('data',b=>out+=String(b).slice(0,120));proc.once('error',reject);
          proc.once('close',code=>code===0?resolve(out.trim()):reject(Error('invalid image')));
        });
        const [w,h]=dimension.split('x').map(Number);
        if(!Number.isInteger(w)||!Number.isInteger(h)||w<100||h<100||w>4096||h>4096)throw Error('Invalid image geometry');
      }catch{return fail(res,415,'Изображение повреждено или имеет неверный размер');}
      project.images.set(key,{path:filename,mime:requestedType,concept,kind,index,restored:true});
      if(kind==='scene'){
        const clipKey=concept+'-'+index;
        const prior=project.clips[clipKey];
        if(!prior||['generated','ai-motion'].includes(prior.source)){
          project.clips[clipKey]={path:filename,format:extension,source:'generated',frameKey:key};
          project.formats[clipKey]=extension;
        }
      }
      await persist(project);
      return json(res,200,{restored:true,key});
    }
    if(pathname==='/api/video/image'&&(req.method==='GET'||req.method==='HEAD')){
      if(!authed(req))return fail(res,401,'Неверный код доступа');
      const key=url.searchParams.get('key')||'';
      const m=key.match(/^gstudio\/v03\/([\w-]{10,80})\/(?:reference|scene)-[\w-]{5,80}$/);
      if(!m)return fail(res,400,'Некорректный ключ кадра');
      const p=projects.get(m[1]);
      const item=p?.images.get(key);
      if(!item)return fail(res,404,'Кадр не найден в проекте или хранилище');
      const st=await stat(item.path).catch(()=>null);
      if(!st||st.size>15*1024*1024)return fail(res,404,'Файл кадра недоступен');
      res.writeHead(200,{'Content-Type':item.mime,'Content-Length':st.size,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
      if(req.method==='HEAD'){res.end();return;}
      createReadStream(item.path).pipe(res);return;
    }
    if(pathname==='/api/video/image-generate'&&req.method==='POST'){
      if(!authed(req))return fail(res,401,'Неверный код доступа');
      if(!paidAIAllowed())return fail(res,503,'Платные AI API отключены: используем только бесплатные движки');
      if(!imagesConfigured())return fail(res,503,'Генерация кадров пока выключена: нужен серверный доступ Cloudflare Workers AI');
      if(imageBusy||asrBusy||running||motionBusy||motionQueue.length)return fail(res,409,'Другой монтаж или генерация уже выполняется');
      const raw=await limitBody(req,16000);
      let body;
      try{body=JSON.parse(raw.toString('utf8'))}catch{return fail(res,400,'Некорректный запрос генерации')}
      if(!matchId(body.projectId))return fail(res,400,'Некорректный проект');
      const kind=body.kind;
      if(!['reference','scene'].includes(kind))return fail(res,400,'Неизвестный тип кадра');
      const concept=Number(body.conceptIndex);
      const index=Number(body.sceneIndex);
      if(!Number.isInteger(concept)||concept<0||concept>2)return fail(res,400,'Некорректная раскадровка');
      if(kind==='scene'&&(!Number.isInteger(index)||index<0||index>=10))return fail(res,400,'Некорректный номер сцены');
      const p=store(body.projectId);
      const attemptKey=kind==='reference'?'reference-'+concept:'scene-'+concept+'-'+index;
      const prior=p.imageAttempts[attemptKey]||0;
      if(prior>=(kind==='reference'?2:3))return fail(res,429,'Достигнут лимит перегенераций этого кадра');
      if(p.imageTotal>=18)return fail(res,429,'Лимит 18 изображений на тестовый проект исчерпан');
      const day=new Date().toISOString().slice(0,10);
      if(imageDay.date!==day)imageDay={date:day,used:0};
      if(imageDay.used>=maxImagesDaily)return fail(res,429,'Лимит изображений на сегодня исчерпан');
      let referenceFile=null;
      if(kind==='scene'){
        const ref=p.images.get(body.referenceKey);
        if(!ref||ref.kind!=='reference'||ref.concept!==concept)return fail(res,400,'Эталон не найден на сервере: создай актуальный эталон');
        referenceFile=ref.path;
      }
      let prompt;
      try{prompt=makeVisualPrompt(body)}catch(error){return fail(res,400,String(error.message))}
      imageBusy=true;
      // Reserve the attempt before calling a metered external provider.
      p.imageAttempts[attemptKey]=prior+1;
      p.imageTotal++;
      imageDay.used++;
      try{
        const seed=(Math.abs([...body.projectId].reduce((h,c)=>Math.imul(h,31)+c.charCodeAt(0)|0,17))
          +concept*1009+(kind==='scene'?index*4099:0)+prior*70001)%2147483646+1;
        const generated=await callImageProvider({prompt,seed,referenceFile});
        const key='gstudio/v03/'+body.projectId+'/'+(kind==='reference'?'reference':'scene')+'-'+concept+'-'+(kind==='scene'?index+'-':'')+randomBytes(8).toString('hex');
        const target=path.join(projectRoot(body.projectId),body.projectId+'-image-'+randomBytes(9).toString('hex')+'.'+generated.format.extension);
        await writeFile(target,generated.bytes);
        if(kind==='reference'){
          for(const [oldKey,oldItem] of p.images){
            if(oldItem.concept!==concept)continue;
            p.images.delete(oldKey);
            if(oldItem.kind==='scene'&&['generated','ai-motion'].includes(p.clips[concept+'-'+oldItem.index]?.source)){
              delete p.clips[concept+'-'+oldItem.index];
              delete p.formats[concept+'-'+oldItem.index];
            }
          }
        }else{
          const clipKey=concept+'-'+index;
          p.clips[clipKey]={path:target,format:generated.format.extension,source:'generated'};
          p.formats[clipKey]=generated.format.extension;
        }
        p.images.set(key,{path:target,mime:generated.format.mime,concept,kind,index:kind==='scene'?index:null});
        await persist(p);
        return json(res,200,{source:'ai',key,model:generated.model,width:IMAGE_WIDTH,height:IMAGE_HEIGHT,attempt:prior+1,ephemeral:!persistentRoot});
      }catch(error){
        const msg=String(error.message||error).replace(/Bearer\s+\S+/gi,'[redacted]').slice(0,220);
        console.error('[studio-images]',msg);
        return fail(res,502,msg);
      }finally{imageBusy=false;await persist(p).catch(e=>console.error('[studio-storage] image snapshot: '+String(e?.code||e?.message).slice(0,100)));}
    }

    if(req.method==='POST'&&(pathname==='/api/video/script'||pathname==='/api/video/storyboards')){
      if(!authed(req))return fail(res,401,'Неверный код доступа');
      if(!paidAIAllowed())return fail(res,503,'Платные AI API отключены. Локальная Qwen ещё не установлена');
      if(!writerConfigured())return fail(res,503,'ИИ-сценарист пока не включён на сервере');
      if(writerBusy||imageBusy||asrBusy||running)return fail(res,409,'Другой ИИ-запрос уже выполняется');
      const date=new Date().toISOString().slice(0,10);
      if(writerDay.date!==date)writerDay={date,used:0};
      if(writerDay.used>=maxWritingDaily)return fail(res,429,'Дневной лимит генерации текста исчерпан');
      let body;
      try{body=JSON.parse((await limitBody(req,16000)).toString('utf8'));}
      catch{return fail(res,400,'Некорректный запрос ИИ')}
      if(!body||typeof body!=='object'||Array.isArray(body))return fail(res,400,'Некорректный запрос ИИ');
      writerBusy=true;writerDay.used++;
      try{
        const result=pathname==='/api/video/script'?await generateScript(body):await generateStoryboards(body);
        return json(res,200,result);
      }catch(error){
        const message=String(error?.message||error).replace(/Bearer\s+\S+/gi,'[redacted]').slice(0,230);
        console.error('[studio-writer] '+message);
        return fail(res,502,message);
      }finally{writerBusy=false;}
    }

    if(pathname.startsWith('/api/video/motion/')){
      if(!authed(req))return fail(res,401,'Неверный код доступа');
      const action=pathname.slice('/api/video/motion/'.length);
      if(action==='submit'&&req.method==='POST'){
        if(!paidAIAllowed())return fail(res,503,'Платная видеоанимация отключена. Локальная Wan ещё не установлена');
        if(!videoConfigured())return fail(res,503,'Видеомодель не включена на сервере');
        if(imageBusy||running||asrBusy||writerBusy)return fail(res,409,'Другая обработка выполняется');
        let body;
        try{body=JSON.parse((await limitBody(req,10000)).toString('utf8'));}catch{return fail(res,400,'Некорректный запрос анимации')}
        const p=motionParams(body);
        if(!p)return fail(res,400,'Неверный проект или номер сцены');
        if(body.acknowledgeBilling!==true)return fail(res,400,'Требуется подтверждение платной генерации');
        if(body.estimatedCostUsd!==VIDEO_ESTIMATED_COST_USD)return fail(res,400,'Изменилась стоимость генерации. Обнови страницу');
        if(motionQueue.length>=4)return fail(res,409,'Очередь анимации заполнена');
        const project=store(p.projectId),scene=project.images.get(body.frameKey);
        if(!scene||scene.kind!=='scene'||scene.concept!==p.concept||scene.index!==p.index)
         return fail(res,400,'Кадр отсутствует или уже устарел');
        const prompt=String(body.prompt||'').replace(/\s+/g,' ').trim();
        if(prompt.length<12||prompt.length>1200)return fail(res,400,'Описание движения должно содержать 12–1200 символов');
        const previous=project.motionJobs[p.key]||{status:'EMPTY',attempts:0};
        if(['IN_QUEUE','IN_PROGRESS','SAVING'].includes(previous.status))return fail(res,409,'Эта сцена уже создаётся');
        if(previous.attempts>=3||project.motionTotal>=12)return fail(res,429,'Лимит генераций сцены или проекта исчерпан');
        const today=new Date().toISOString().slice(0,10);
        if(motionDay.date!==today)motionDay={date:today,used:0};
        if(motionDay.used>=maxMotionDaily)return fail(res,429,'Дневной лимит платных анимаций исчерпан');
        // Reserve quota before any paid network request, including failed ones.
        motionDay.used++;project.motionTotal++;
        const job={status:'IN_QUEUE',attempts:previous.attempts+1,frameKey:body.frameKey,updatedAt:new Date().toISOString(),estimatedCostUsd:VIDEO_ESTIMATED_COST_USD};
        project.motionJobs[p.key]=job;
        motionQueue.push({project,job,scene,concept:p.concept,index:p.index,prompt,frameKey:body.frameKey});
        await persist(project);
        setImmediate(()=>processMotionQueue().catch(error=>console.error('[studio-motion] queue error '+String(error?.message||error).slice(0,160))));
        return json(res,202,{status:job.status,attempts:job.attempts,estimatedCostUsd:job.estimatedCostUsd,model:VIDEO_MODEL});
      }
      const p=motionParams(Object.fromEntries(url.searchParams));
      if(!p)return fail(res,400,'Некорректный идентификатор анимации');
      const project=store(p.projectId),job=project.motionJobs[p.key];
      if(action==='status'&&req.method==='GET')return json(res,200,job?{
       status:job.status,attempts:job.attempts,updatedAt:job.updatedAt,
       error:job.error||null,model:job.model||VIDEO_MODEL,estimatedCostUsd:job.estimatedCostUsd
      }:{status:'EMPTY',attempts:0});
      if(action==='file'&&req.method==='GET'){
       if(job?.status!=='COMPLETED'||!job.path)return fail(res,404,'Анимация ещё не готова');
       const st=await stat(job.path).catch(()=>null);
       if(!st||st.size<1000||st.size>34*1024*1024)return fail(res,404,'Видеоклип недоступен');
       res.writeHead(200,{'Content-Type':'video/mp4','Content-Length':st.size,'Cache-Control':'private,no-store','Content-Disposition':'attachment; filename="golosovaya-motion.mp4"','X-Content-Type-Options':'nosniff'});
       createReadStream(job.path).pipe(res);return;
      }
      return fail(res,404,'Неизвестный метод анимации');
    }
    if(pathname==='/api/video/free/music-file'&&req.method==='GET'){
      if(!authed(req))return fail(res,401,'Неверный код доступа');
      const projectId=url.searchParams.get('projectId');
      if(!matchId(projectId))return fail(res,400,'Неверный проект');
      const project=store(projectId),file=project.files.music;
      if(project.musicKind!=='procedural'||typeof file!=='string'||path.dirname(file)!==projectRoot(projectId)||
        !path.basename(file).startsWith(projectId+'-procedural-'))
        return fail(res,404,'Процедурная музыка ещё не создана');
      const st=await stat(file).catch(()=>null);
      if(!st||!st.isFile()||st.size<10000||st.size>8*1024*1024)
        return fail(res,404,'Музыкальный WAV отсутствует');
      res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':st.size,
       'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
       'Content-Disposition':'inline; filename="golosovaya-original-music.wav"'});
      createReadStream(file).pipe(res);return;
    }
    if(pathname==='/api/video/free/music'&&req.method==='POST'){
      if(!authed(req))return fail(res,401,'Неверный код доступа');
      const projectId=url.searchParams.get('projectId');
      if(!matchId(projectId))return fail(res,400,'Неверный проект');
      if(freeMusicBusy||freeVoiceBusy||running||autoBusy||asrBusy||motionBusy||imageBusy||parallaxBusy||voiceTransferBusy)
        return fail(res,409,'Сервер занят другой обработкой');
      let body;
      try{body=JSON.parse((await limitBody(req,700)).toString('utf8'));}
      catch{return fail(res,400,'Неверные настройки музыкального фона');}
      let settings;
      try{settings=validateMusicSettings(body);}
      catch(error){return fail(res,400,String(error.message).slice(0,120));}
      const project=store(projectId);
      if((project.musicAttempts||0)>=4)return fail(res,429,'Лимит: четыре оригинальные дорожки на проект');
      if(project.files.music&&body?.replace!==true)
        return fail(res,409,'Музыка уже добавлена. Для замены требуется явное подтверждение');
      const now=new Date().toISOString().slice(0,10);
      if(freeMusicDay.day!==now)freeMusicDay={day:now,count:0};
      if(freeMusicDay.count>=12)return fail(res,429,'Сегодня достигнут лимит бесплатной фоновой музыки');
      const previous=project.files.music,oldKind=project.musicKind||null,oldAttempts=project.musicAttempts||0;
      const target=path.join(projectRoot(projectId),projectId+'-procedural-'+randomBytes(8).toString('hex')+'.wav');
      freeMusicBusy=true;freeMusicDay.count++;
      try{
        const info=await renderProceduralMusic({outputPath:target,...settings});
        project.files.music=target;project.musicKind='procedural';project.musicAttempts=oldAttempts+1;
        try{await persist(project);}
        catch(error){project.files.music=previous;project.musicKind=oldKind;project.musicAttempts=oldAttempts;throw error;}
        if(oldKind==='procedural'&&previous&&previous!==target&&path.dirname(previous)===projectRoot(projectId))
          await rm(previous,{force:true}).catch(()=>{});
        return json(res,200,{ok:true,...info,musicReady:true,attempts:project.musicAttempts,
         remainingProjectAttempts:Math.max(0,4-project.musicAttempts)});
      }catch(error){
        await rm(target,{force:true}).catch(()=>{});
        return fail(res,422,'Создание фоновой музыки: '+String(error?.message||error).slice(0,170));
      }finally{freeMusicBusy=false;}
    }
    if(pathname==='/api/video/free/voice-file'&&req.method==='GET'){
      if(!authed(req))return fail(res,401,'Неверный код доступа');
      const projectId=url.searchParams.get('projectId');
      if(!matchId(projectId))return fail(res,400,'Неверный проект');
      const project=store(projectId);
      if(project.voiceSource!=='espeak-ng'||!project.files.voice)return fail(res,404,'Тестовая озвучка ещё не создана');
      const file=project.files.voice;
      const size=await stat(file).catch(()=>null);
      if(!size||size.size<2000||size.size>25*1024*1024)return fail(res,404,'Озвучка отсутствует в хранилище');
      res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':size.size,
       'Cache-Control':'private, no-store','Content-Disposition':'attachment; filename="golosovaya-free-voice.wav"',
       'X-Content-Type-Options':'nosniff'});
      createReadStream(file).pipe(res);
      return;
    }
    if(pathname==='/api/video/free/voice'&&req.method==='POST'){
      if(!authed(req))return fail(res,401,'Неверный код доступа');
      const projectId=url.searchParams.get('projectId');
      if(!matchId(projectId))return fail(res,400,'Неверный идентификатор проекта');
      if(!offlineVoiceAvailable())return fail(res,503,'Бесплатный CPU-движок espeak-ng не установлен');
      if(freeVoiceBusy||running||autoBusy||asrBusy||motionBusy)return fail(res,409,'Сервер занят другой обработкой');
      let data;
      try{data=JSON.parse((await limitBody(req,5500)).toString('utf8'));}
      catch{return fail(res,400,'Неверный текст для озвучки');}
      let script;
      try{script=normalizeNarration(data?.script);}catch(error){return fail(res,400,error.message);}
      const project=store(projectId);
      const priorVoice=project.files.voice,priorSource=project.voiceSource;
      const target=path.join(projectRoot(projectId),projectId+'-offline-'+randomBytes(6).toString('hex')+'.wav');
      freeVoiceBusy=true;
      try{
        const info=await synthesizeOfflineVoice({text:script,output:target,rate:148});
        const duration=await secondsOf(target);
        if(!Number.isFinite(duration)||duration<1||duration>65)throw Error('Длительность тестового голоса вне диапазона 1–65 секунд');
        project.files.voice=target;project.voiceSource='espeak-ng';project.voiceUpdatedAt=new Date().toISOString();
        delete project.files.subtitle;project.subtitleOrigin=null;
        project.asrJob={status:'EMPTY',attempts:0};
        await persist(project);
        if(priorSource==='espeak-ng'&&priorVoice&&priorVoice!==target)await rm(priorVoice,{force:true}).catch(()=>{});
        return json(res,200,{ok:true,engine:info.engine,quality:info.quality,duration:Number(duration.toFixed(2)),externalAIRequests:0,voiceReady:true});
      }catch(error){
        await rm(target,{force:true}).catch(()=>{});
        return fail(res,422,String(error.message||error).slice(0,180));
      }finally{freeVoiceBusy=false;}
    }
    if(pathname==='/api/video/motion-lab/script'&&req.method==='POST'){
      if(!authed(req))return fail(res,401,'Неверный код доступа к Studio');
      if(!localWriter)return fail(res,503,'Локальный сценарист не настроен');
      let request;
      try{request=topicRequest(JSON.parse((await limitBody(req,4000)).toString('utf8')));}
      catch(error){return fail(res,400,String(error.message||error).slice(0,180));}
      if(motionWriterBusy||motionLabConvertBusy||freeVoiceBusy||running||autoBusy||motionBusy||asrBusy)
        return fail(res,409,'Сервер занят другой обработкой');
      motionWriterBusy=true;
      try{return json(res,200,{script:await writeMotionTopic(localWriter,request),source:'local-model'});}
      catch(error){return fail(res,422,String(error.message||error).slice(0,180));}
      finally{motionWriterBusy=false;}
    }
    if(pathname==='/api/video/motion-lab/narrate'&&req.method==='POST'){
      if(!authed(req))return fail(res,401,'Неверный код доступа к Studio');
      if(!offlineVoiceAvailable())return fail(res,503,'Локальная озвучка недоступна');
      let request;
      try{request=narrationRequest(JSON.parse((await limitBody(req,16000)).toString('utf8')));}
      catch(error){return fail(res,400,String(error.message||error).slice(0,180));}
      if(freeVoiceBusy||running||autoBusy||asrBusy||motionBusy||motionLabConvertBusy)
        return fail(res,409,'Сервер занят другой обработкой');
      freeVoiceBusy=true;
      let directory;
      try{
        directory=await mkdtemp(path.join(qaTemp,'narration-'));
        const {wav,timeline}=await renderNarration(request,directory);
        res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':wav.length,'Cache-Control':'no-store',
          'X-Content-Type-Options':'nosniff','X-Studio-Narration-Timeline':JSON.stringify(timeline)});
        res.end(wav);
      }catch(error){return fail(res,422,String(error.message||error).slice(0,180));}
      finally{
        try{if(directory)await rm(directory,{recursive:true,force:true});}
        finally{freeVoiceBusy=false;}
      }
      return;
    }
    // Free code-motion conversion: authenticated CPU-only FFmpeg, no paid AI services.
    if(pathname==='/api/video/motion-lab/convert'){
      if(req.method!=='POST')return fail(res,405,'Метод не поддерживается');
      if(!authed(req))return fail(res,401,'Неверный код доступа к Studio');
      if(motionLabConvertBusy||running||autoBusy||motionBusy||asrBusy||freeVoiceBusy)
        return fail(res,409,'Видеоконвейер занят; повтори конвертацию позже');
      const withVoice=/^application\/octet-stream(?:;|$)/i.test(String(req.headers['content-type']||'')),videoBytes=Number(req.headers['x-studio-video-bytes']);
      const maxVideo=32*1024*1024,maxVoice=38e6,maxBody=withVoice?maxVideo+maxVoice:maxVideo;
      const nativeHeader=req.headers['x-studio-native-frames'],nativeFrames=nativeHeader===undefined?null:Number(nativeHeader);
      if(nativeFrames!==null&&(!Number.isSafeInteger(nativeFrames)||nativeFrames<180||nativeFrames>1800))return fail(res,400,'Некорректное число исходных кадров');
      if(!withVoice&&!/^video\/webm(?:;|$)/i.test(String(req.headers['content-type']||'')))
        return fail(res,415,'Конвертация принимает WebM или WebM с отдельной озвучкой');
      if(withVoice&&(!Number.isSafeInteger(videoBytes)||videoBytes<5000||videoBytes>maxVideo))
        return fail(res,400,'Неверный размер видеочасти');
      if(Number(req.headers['content-length']||0)>maxBody)
        return fail(res,413,'Превышен лимит размера видео и озвучки');
      motionLabConvertBusy=true;
      const job=randomBytes(10).toString('hex');
      const input=path.join(qaTemp,'motion-lab-'+job+'.webm');
      const output=path.join(qaTemp,'motion-lab-'+job+'.mp4'),voiceInput=path.join(qaTemp,'motion-lab-'+job+'.audio');
      try{
        const bytes=await limitBody(req,maxBody),video=withVoice?bytes.subarray(0,videoBytes):bytes,voice=withVoice?bytes.subarray(videoBytes):null;
        if(video.length<5000||video.length>maxVideo||!video.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])))
          return fail(res,422,'Пустой или неверный WebM');
        if(withVoice&&(voice.length<80||voice.length>maxVoice))return fail(res,422,'Пустая или слишком большая озвучка');
        await writeFile(input,video,{flag:'wx',mode:0o600});
        if(withVoice)await writeFile(voiceInput,voice,{flag:'wx',mode:0o600});
        // Chrome MediaRecorder WebM commonly has no duration in container metadata.
        // Inspect packet timestamps as a bounded fallback instead of rejecting valid uploads.
        let duration=await secondsOf(input);
        if(!Number.isFinite(duration)){
          duration=await new Promise((resolve,reject)=>{
            const probe=spawn('ffprobe',['-v','error','-select_streams','v:0','-show_entries',
              'packet=pts_time,duration_time','-of','csv=p=0',input]);
            let last=NaN,tail='';
            probe.stdout.on('data',bytes=>{
              const lines=(tail+String(bytes)).split(/\r?\n/);tail=lines.pop().slice(-120);
              for(const row of lines){
                const numbers=row.split(',').map(Number);
                if(Number.isFinite(numbers[0]))
                  last=Math.max(Number.isFinite(last)?last:0,numbers[0]+(Number.isFinite(numbers[1])?numbers[1]:0));
              }
            });
            probe.on('error',reject);
            probe.on('close',code=>code===0?resolve(last):reject(Error('ffprobe packet scan failed')));
          });
        }
        if(!Number.isFinite(duration)||duration<2||duration>62)
          return fail(res,422,'Видео должно длиться от 2 до 60 секунд');
        const geometry=await new Promise((resolve,reject)=>{
          const proc=spawn('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=s=x:p=0',input]);
          let buff='';proc.stdout.on('data',b=>buff=(buff+String(b)).slice(0,100));
          proc.on('error',reject);proc.on('close',code=>code===0?resolve(buff.trim()):reject(Error('Нет видеопотока')));
        });
        if(withVoice){
          const info=await new Promise((resolve,reject)=>{
           const proc=spawn('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-show_entries','stream=codec_type:format=duration','-of','json',voiceInput]);let out='',done=false;
           const finish=(e,v)=>{if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve(v);};
           const timer=setTimeout(()=>{proc.kill('SIGKILL');finish(Error('Проверка озвучки превысила лимит времени'));},12000);
           proc.stdout.on('data',b=>{out+=String(b);if(out.length>12000){proc.kill('SIGKILL');finish(Error('Слишком много потоков'));}});
           proc.on('error',finish);proc.on('close',code=>{if(code!==0)return finish(Error('Некорректный аудиофайл'));try{finish(null,JSON.parse(out));}catch(e){finish(e);}});
          });
          const seconds=Number(info.format?.duration);
          if(!info.streams?.some(x=>x.codec_type==='audio')||!Number.isFinite(seconds)||seconds<5.9||seconds>60.1||Math.abs(seconds-duration)>.45)
           return fail(res,422,'Озвучка должна соответствовать длительности видео');
        }
        const [w,h]=geometry.split('x').map(Number);
        if(!Number.isInteger(w)||!Number.isInteger(h)||w<180||h<320||w>2160||h>3840)
          return fail(res,422,'Неверное разрешение WebM');
        // Preserve the chosen 1080p export quality; 720p inputs remain 720p.
        const targetWidth=w>=1000?1080:720,targetHeight=targetWidth===1080?1920:1280;
        if(nativeFrames!==null){if(w!==targetWidth||h!==targetHeight||Math.abs(duration-nativeFrames/30)>.1)return fail(res,422,'Исходный покадровый экспорт не соответствует заявленным параметрам');validateMotionMedia(await inspectMotionMedia(input,{timeoutMs:Math.max(40000,nativeFrames*42)}),{width:w,height:h,duration:nativeFrames/30,frames:nativeFrames,output:false});}
        const conversionStarted=Date.now(),expectedDuration=nativeFrames===null?duration:nativeFrames/30;
        const encode=profile=>new Promise((resolve,reject)=>{
          const filter=profile.nativeClock?'settb=1/30,setpts=N,format=yuv420p':
            'fps=30,scale='+targetWidth+':'+targetHeight+':force_original_aspect_ratio=decrease,pad='+targetWidth+':'+targetHeight+':(ow-iw)/2:(oh-ih)/2:color=black,format=yuv420p';
          const args=['-hide_banner','-y','-nostdin','-loglevel','error','-protocol_whitelist','file,pipe','-i',input,
            ...(withVoice?['-protocol_whitelist','file,pipe','-i',voiceInput]:[]),
            '-map','0:v:0','-map',withVoice?'1:a:0':'0:a:0?',...(withVoice?['-af','apad','-t',String(expectedDuration)]:['-t',nativeFrames!==null?String(expectedDuration):'61']),'-vf',filter,
            ...(profile.nativeClock?['-r','30','-fps_mode','cfr','-nostats','-progress','pipe:1']:[]),'-c:v','libx264','-preset',profile.preset,'-crf','24','-pix_fmt','yuv420p',...(profile.name==='recovery'?['-threads','2','-filter_threads','1']:[]),
            '-c:a','aac','-b:a','128k','-movflags','+faststart',output];
          const proc=spawn('ffmpeg',args,{stdio:['ignore',profile.nativeClock?'pipe':'ignore','pipe']});
          let error='',progress='',done=false;
          const finish=e=>{if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve();};
          const timer=setTimeout(()=>{proc.kill('SIGKILL');finish(Error('Конвертация превысила лимит времени'));},Math.max(1000,Math.min(120000,220000-(Date.now()-conversionStarted))));
          proc.stdout?.on('data',b=>{progress=(progress+String(b)).slice(-1500);});
          proc.stderr.on('data',b=>error=(error+String(b)).slice(-400));
          proc.on('error',finish);
          proc.on('close',code=>{
            if(code!==0)return finish(Error('FFmpeg: '+(error||code)));
            if(profile.nativeClock){
              const last=progress.trimEnd().split('progress=continue').at(-1);
              if(!/(?:^|\n)dup_frames=0\r?\n/.test(last)||!/(?:^|\n)drop_frames=0\r?\n/.test(last)||!last.endsWith('progress=end'))
                return finish(Error('FFmpeg изменил исходную последовательность кадров'));
            }
            finish();
          });
        });
        const recovery=await verifiedConversion({nativeFrames,encode,reset:()=>rm(output,{force:true}),canRetry:()=>!res.destroyed&&Date.now()-conversionStarted<160000,verify:async()=>validateMotionMedia(await inspectMotionMedia(output,{timeoutMs:Math.max(1000,Math.min(Math.max(40000,(nativeFrames||0)*34),260000-(Date.now()-conversionStarted)))}),{width:targetWidth,height:targetHeight,duration:expectedDuration,frames:nativeFrames,audio:withVoice})});
        const checked=recovery.media;
        const {size}=await stat(output);
        if(size<1000||size>45*1024*1024)
          return fail(res,422,'Не удалось сформировать MP4');
        res.writeHead(200,{'Content-Type':'video/mp4','Content-Length':size,
          'Content-Disposition':'attachment; filename="motion-lab.mp4"','Cache-Control':'no-store','x-studio-verified-frames':String(checked.frames),'x-studio-verified-size':checked.width+'x'+checked.height,'x-studio-verified-audio':String(checked.audio),'x-studio-conversion-attempts':String(recovery.attempts),
          'X-Content-Type-Options':'nosniff'});
        await pipeline(createReadStream(output),res);return;
      }catch(error){if(res.headersSent||res.destroyed)return;return fail(res,422,'Конвертация: '+String(error?.message||error).slice(0,160));}
      finally{motionLabConvertBusy=false;await Promise.all([rm(input,{force:true}),rm(output,{force:true}),rm(voiceInput,{force:true})]);}
    }
    if(!pathname.startsWith('/api/video/render/'))return fail(res,404,'Route not available.');
    if(!authed(req))return fail(res,401,'Неверный код доступа к тестовой Studio');
    const projectId=url.searchParams.get('projectId');
    const bodyRoute=pathname.slice('/api/video/render/'.length);
    if(bodyRoute!=='submit'&&!matchId(projectId))return fail(res,400,'Invalid project ID');
    if(bodyRoute==='detach-generated'&&req.method==='POST'){
      const concept=Number(url.searchParams.get('conceptIndex'));
      if(!Number.isInteger(concept)||concept<0||concept>2)return fail(res,400,'Некорректный вариант раскадровки');
      if(running||autoBusy||asrBusy||imageBusy||motionBusy||parallaxBusy)return fail(res,409,'Сначала дождись завершения генерации');
      const project=store(projectId);
      let detached=0;
      for(let i=0;i<12;i++){
        const key=concept+'-'+i,clip=project.clips[key];
        if(clip&&['generated','ai-motion','commons','parallax','original-illustration'].includes(clip.source)){
          delete project.clips[key];
          delete project.formats[key];
          detached++;
        }
      }
      // Only unlink generated clips. Uploaded customer footage and previous
      // finished MP4 files are NEVER deleted or modified by this operation.
      await persist(project);
      return json(res,200,{ok:true,detached,preservedUploadedClips:true});
    }
    if(bodyRoute==='upload'&&req.method==='POST'){
      const kind=url.searchParams.get('kind');
      if(!['clip','voice','music','subtitle'].includes(kind))return fail(res,400,'Invalid asset type');
      const type=String(req.headers['content-type']||'');
      const max=kind==='clip'?24*1024*1024:kind==='subtitle'?512*1024:40*1024*1024;
      if(Number(req.headers['content-length']||0)>max)return fail(res,413,'File too large');
      const data=await limitBody(req,max);
      if(data.length<(kind==='subtitle'?15:80))return fail(res,400,'Empty file');
      let ext,bytes=data;
      if(kind==='subtitle'){
        try{
          const decoded=new TextDecoder('utf-8',{fatal:true}).decode(data);
          bytes=Buffer.from(cleanSrt(decoded));
          ext='srt';
        }catch(e){return fail(res,415,'SRT: '+e.message);}
      }else{
        ext=extFor(kind,type,data);
        if(!ext)return fail(res,415,kind==='clip'?'Поддерживаются MP4, JPG, PNG':'Неизвестный формат аудио. Поддерживаются MP3, WAV, M4A, OGG, OPUS, FLAC, AAC, WEBM, AMR, 3GP.');
      }
      const proj=store(projectId);
      if(parallaxBusy||voiceTransferBusy||freeVoiceBusy||freeMusicBusy||autoBusy||['PROCESSING','QUEUED','TRANSCRIBING'].includes(proj.job.status)||asrBusy&&kind==='voice')return fail(res,409,'Обработка аудио выполняется');
      let key=kind;
      if(kind==='clip'){
        const index=Number(url.searchParams.get('index')),concept=Number(url.searchParams.get('conceptIndex'));
        if(!Number.isInteger(index)||index<0||index>11||!Number.isInteger(concept)||concept<0||concept>2)return fail(res,400,'Invalid scene index');
        key=concept+'-'+index;
      }
      const clipLock=projectId+':'+key,onlyIfAbsent=kind==='clip'&&url.searchParams.get('ifAbsent')==='1';
      if(kind==='clip'&&guardedClipWrites.has(clipLock))
        return fail(res,409,'Эта сцена уже загружается; повтори запрос после завершения');
      if(onlyIfAbsent&&proj.clips[key])
        return fail(res,409,'В сцене уже есть файл; пакетная AI-генерация не может его заменить');
      // Only the opt-in local AI draft uploader uses exclusive creation. Legacy
      // manual uploads remain replaceable after explicit browser confirmation.
      if(kind==='clip')guardedClipWrites.add(clipLock);
      const filename=projectId+'-'+kind+'-'+key.replace(/[^a-z0-9-]/gi,'_')+
        (onlyIfAbsent?'-'+randomBytes(8).toString('hex'):'')+'.'+ext;
      const target=path.join(projectRoot(projectId),filename);
      let newFile=false;
      const oldClip=kind==='clip'?proj.clips[key]:null,oldFormat=kind==='clip'?proj.formats[key]:null;
      try{
        await writeFile(target,bytes,onlyIfAbsent?{flag:'wx',mode:0o600}:undefined);
        newFile=true;
        if(kind==='clip'){proj.clips[key]={path:target,format:ext,source:onlyIfAbsent?'user-declared-ai-illustration':'uploaded'};proj.formats[key]=ext;}
        else {
          proj.files[kind]=target;
          if(kind==='voice'){
            proj.voiceSource='uploaded';proj.voiceUpdatedAt=new Date().toISOString();
            delete proj.files.subtitle;
            proj.subtitleOrigin=null;
            proj.asrJob={status:'EMPTY',attempts:0};
          }else if(kind==='music')proj.musicKind='uploaded';
          else if(kind==='subtitle')proj.subtitleOrigin='manual';
        }
        await persist(proj);
        return json(res,200,{ok:true,kind,index:key});
      }catch(error){
        if(onlyIfAbsent){
          if(oldClip)proj.clips[key]=oldClip;else delete proj.clips[key];
          if(oldFormat)proj.formats[key]=oldFormat;else delete proj.formats[key];
          if(newFile)await rm(target,{force:true}).catch(()=>{});
        }
        throw error;
      }finally{if(kind==='clip')guardedClipWrites.delete(clipLock);}
    }
    if(bodyRoute==='preflight'&&req.method==='GET'){
      const conceptIndex=Number(url.searchParams.get('conceptIndex'));
      const sceneCount=Number(url.searchParams.get('sceneCount'));
      const subtitles=url.searchParams.get('subtitles')!=='off';
      const allowRobotVoice=url.searchParams.get('allowRobotVoice')==='1';
      try{
        const report=await inspectProjectForRender({
          project:store(projectId),conceptIndex,sceneCount,
          asrInstalled:asrAvailable(),renderBusy:running||autoBusy||asrBusy||motionBusy||imageBusy||freeVoiceBusy||freeMusicBusy||parallaxBusy,
          subtitles,allowRobotVoice
        });
        return json(res,200,report);
      }catch(error){return fail(res,400,String(error?.message||error).slice(0,180));}
    }
    // Genuine AI image-to-video is GENERATED OUTSIDE Railway on a user-owned
    // GPU. The upload is manually reviewed, validated and reversible.
    if(bodyRoute==='wan-import'&&req.method==='POST'){
      const concept=Number(url.searchParams.get('conceptIndex')),
        index=Number(url.searchParams.get('sceneIndex'));
      if(!Number.isInteger(concept)||concept<0||concept>2||!Number.isInteger(index)||index<0||index>11)
        return fail(res,400,'Некорректная сцена анимации');
      if(url.searchParams.get('approved')!=='1'||url.searchParams.get('reconstruction')!=='1')
        return fail(res,422,'Подтверди просмотр созданного клипа и статус AI-реконструкции');
      if(running||autoBusy||asrBusy||motionBusy||imageBusy||parallaxBusy||voiceTransferBusy)
        return fail(res,409,'Studio занята сборкой. Исходники не затронуты.');
      const key=concept+'-'+index,lock=projectId+':'+key,project=store(projectId),old=project.clips[key];
      if(guardedClipWrites.has(lock))return fail(res,409,'Сцена уже обновляется');
      try{wanSourceGate(old,{manualDeclaration:url.searchParams.get('ownAiImage')==='1'});}
      catch(error){return fail(res,422,String(error.message).slice(0,160));}
      if(!['video/mp4','application/octet-stream'].includes(String(req.headers['content-type']||'').split(';')[0]))
        return fail(res,415,'Требуется MP4 с H.264');
      const max=24*1024*1024;
      if(Number(req.headers['content-length']||0)>max)return fail(res,413,'Видео превышает 24 МБ');
      guardedClipWrites.add(lock);
      let staged=null,externalInput=null;
      try{
        const expectedHash=url.searchParams.get('sourceHash');
        if(expectedHash!==null&&(!/^[a-f0-9]{64}$/.test(expectedHash)||
           createHash('sha256').update(await readFile(old.path)).digest('hex')!==expectedHash))
          throw Error('Исходное изображение изменилось или неверная контрольная сумма');
        const bytes=await limitBody(req,max);
        validateVideoBytes(bytes);
        // Unique create-only path. Never overwrite the original image or MP4.
        staged=path.join(projectRoot(projectId),projectId+'-wan-'+randomBytes(8).toString('hex')+'.mp4');
        await writeFile(staged,bytes,{flag:'wx',mode:0o600});
        const external=url.searchParams.get('normalizeExternal')==='1';
        if(external){
          validateExternalMotionMedia(await probeMp4(staged));
          externalInput=staged;
          staged=path.join(projectRoot(projectId),projectId+'-wan-normalized-'+randomBytes(8).toString('hex')+'.mp4');
          await exec('ffmpeg',['-hide_banner','-nostdin','-loglevel','error','-n','-i',externalInput,
            '-map','0:v:0','-an','-sn','-dn','-vf','fps=24,scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1',
            '-t','7','-c:v','libx264','-preset','veryfast','-crf','21','-threads','2','-pix_fmt','yuv420p','-movflags','+faststart',staged],60000);
          const normalized=await stat(staged);
          if(normalized.size<5000||normalized.size>max)throw Error('Размер нормализованного видео недопустим');
        }
        const media=validateWanMotionMedia(await probeMp4(staged));
        const motionQuality=await inspectWanMotion(staged,{referenceImage:old.path});
        if(motionQuality.status==='REJECT')throw Error('AI-видео почти не содержит движения; статичный MP4 отклонён. Попробуй генерацию с более явным действием персонажа или объекта.');
        // Guard against concurrent manual uploads or archive replacements.
        if(project.clips[key]!==old)throw Error('Сцена изменилась во время проверки');
        const next=wanSourceMetadata(old,{
          sourcePath:old.path,motionPath:staged,seconds:media.durationSeconds,
          engine:external?'external-ai-claimed-unverified':'wan2.2-ti2v-5b'
        });
        next.motionQuality=motionQuality;
        project.clips[key]=next;project.formats[key]='mp4';
        try{await persist(project);}
        catch(error){project.clips[key]=old;project.formats[key]=old.format;throw error;}
        return json(res,200,{ok:true,scene:key,source:'wan-image-to-video',
          duration:media.durationSeconds,bytes:(await stat(staged)).size,aiReconstruction:true,normalizedExternal:external,
          realDiffusionAnimationClaimedByUploader:true,preservedOriginal:true,
          quality:motionQuality,
          generatedOnStudioGpu:false,automaticGpuBilling:false});
      }catch(error){
        if(staged)await rm(staged,{force:true}).catch(()=>{});
        return fail(res,422,'Wan MP4: '+String(error?.message||error).slice(0,170));
      }finally{if(externalInput)await rm(externalInput,{force:true}).catch(()=>{});guardedClipWrites.delete(lock);}
    }
    if(bodyRoute==='wan-quality'&&req.method==='GET'){
      const concept=Number(url.searchParams.get('conceptIndex')),index=Number(url.searchParams.get('sceneIndex'));
      if(!Number.isInteger(concept)||concept<0||concept>2||!Number.isInteger(index)||index<0||index>11)
        return fail(res,400,'Неверная сцена');
      const clip=store(projectId).clips[concept+'-'+index];
      if(!clip||clip.source!=='wan-image-to-video')return fail(res,404,'В сцене нет проверенной анимации Wan');
      return json(res,200,{scene:concept+'-'+index,kind:'AI-reconstruction',
        modelExecutionNotIndependentlyVerified:true,originalStillPreserved:true,
        motionQuality:clip.motionQuality||null,engine:clip.animationEngine||null});
    }
    if(bodyRoute==='wan-revert'&&req.method==='POST'){
      const concept=Number(url.searchParams.get('conceptIndex')),index=Number(url.searchParams.get('sceneIndex'));
      if(!Number.isInteger(concept)||concept<0||concept>2||!Number.isInteger(index)||index<0||index>11)
        return fail(res,400,'Неверная сцена');
      if(running||autoBusy||parallaxBusy||imageBusy)return fail(res,409,'Studio занята');
      const project=store(projectId),key=concept+'-'+index,clip=project.clips[key],original=clip?.originalImagePath;
      if(!clip||clip.source!=='wan-image-to-video'||typeof original!=='string'||
         path.dirname(original)!==projectRoot(projectId)||!['jpg','png'].includes(clip.originalImageFormat))
        return fail(res,404,'В сцене нет анимации Wan с сохранённым оригиналом');
      let originalInfo;
      try{originalInfo=await stat(original);}
      catch{return fail(res,404,'Оригинал не найден');}
      if(!originalInfo.isFile())return fail(res,404,'Оригинал повреждён');
      const restored={...clip,path:original,format:clip.originalImageFormat,source:clip.originSource||'uploaded'};
      for(const key of ['originalImagePath','originalImageFormat','originSource','isAiReconstruction',
        'animationEngine','sourceHistoricallyAuthenticVideo','seconds'])delete restored[key];
      project.clips[key]=restored;project.formats[key]=restored.format;
      try{await persist(project);}
      catch(error){project.clips[key]=clip;project.formats[key]='mp4';return fail(res,500,'Не удалось вернуть оригинал');}
      if(typeof clip.path==='string'&&path.dirname(clip.path)===projectRoot(projectId))
        await rm(clip.path,{force:true}).catch(()=>{});
      return json(res,200,{ok:true,scene:key,restoredOriginal:true});
    }
    if(bodyRoute==='wan-preview'&&req.method==='GET'){
      const concept=Number(url.searchParams.get('conceptIndex')),index=Number(url.searchParams.get('sceneIndex'));
      if(!Number.isInteger(concept)||concept<0||concept>2||!Number.isInteger(index)||index<0||index>11)
        return fail(res,400,'Неверная сцена');
      const clip=store(projectId).clips[concept+'-'+index];
      if(!clip||clip.source!=='wan-image-to-video'||clip.format!=='mp4'||typeof clip.path!=='string'
        ||path.dirname(clip.path)!==projectRoot(projectId))return fail(res,404,'Анимация отсутствует');
      try{
        const st=await stat(clip.path);
        res.writeHead(200,{'Content-Type':'video/mp4','Content-Length':st.size,
          'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
        createReadStream(clip.path).pipe(res);return;
      }catch{return fail(res,404,'Анимация недоступна');}
    }
    if(bodyRoute==='parallax-source'&&req.method==='GET'){
      const concept=Number(url.searchParams.get('conceptIndex')),index=Number(url.searchParams.get('sceneIndex'));
      if(!Number.isInteger(concept)||concept<0||concept>2||!Number.isInteger(index)||index<0||index>11)return fail(res,400,'Некорректная сцена');
      const key=concept+'-'+index,clip=store(projectId).clips[key];
      const imgPath=clip?.source==='parallax'?clip.originalImagePath:clip?.path;
      const imgFormat=clip?.source==='parallax'?(clip.originalImageFormat||path.extname(imgPath||'').slice(1)):clip?.format;
      if(!clip||!['jpg','png'].includes(imgFormat)||typeof imgPath!=='string'||path.dirname(imgPath)!==projectRoot(projectId))
        return fail(res,404,'В сцене нет оригинального JPEG/PNG для выделения человека');
      try{
        const info=await stat(imgPath);
        if(!info.isFile()||info.size<100||info.size>24*1024*1024)return fail(res,413,'Изображение слишком большое');
        res.writeHead(200,{
         'Content-Type':imgFormat==='png'?'image/png':'image/jpeg','Content-Length':info.size,
         'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
        });
        createReadStream(imgPath).pipe(res);return;
      }catch{return fail(res,404,'Исходный кадр недоступен');}
    }
    if(bodyRoute==='parallax-submit'&&req.method==='POST'){
      const concept=Number(url.searchParams.get('conceptIndex')),index=Number(url.searchParams.get('sceneIndex')),
       duration=Number(url.searchParams.get('duration')||4);
      if(!Number.isInteger(concept)||concept<0||concept>2||!Number.isInteger(index)||index<0||index>11
        ||!Number.isInteger(duration)||duration<3||duration>6)return fail(res,400,'Неверная сцена или длительность');
      if(running||autoBusy||asrBusy||motionBusy||imageBusy||parallaxBusy||voiceTransferBusy)
        return fail(res,409,'Сервер занят другой обработкой');
      const today=new Date().toISOString().slice(0,10);
      if(parallaxDay.day!==today)parallaxDay={day:today,count:0};
      if(parallaxDay.count>=18)return fail(res,429,'Сегодня достигнут лимит бесплатной 2.5D-анимации');
      const project=store(projectId),key=concept+'-'+index,old=project.clips[key];
      const originalPath=old?.source==='parallax'?old.originalImagePath:old?.path;
      const originalFormat=old?.source==='parallax'?(old.originalImageFormat||path.extname(originalPath||'').slice(1)):old?.format;
      if(!old||!['jpg','png'].includes(originalFormat)||typeof originalPath!=='string'||
        path.dirname(originalPath)!==projectRoot(projectId))
        return fail(res,400,'Нужен загруженный JPG/PNG в этой сцене; MP4 и другие форматы не подходят');
      if(!['image/png','application/octet-stream'].includes(String(req.headers['content-type']||'').split(';')[0]))
        return fail(res,415,'Передний план должен быть PNG с прозрачным фоном');
      if(Number(req.headers['content-length']||0)>6*1024*1024)return fail(res,413,'Файл маски превышает 6 МБ');
      let bytes;
      try{bytes=await limitBody(req,6*1024*1024);}
      catch{return fail(res,413,'Файл маски превышает 6 МБ');}
      if(!validPng(bytes))return fail(res,415,'Некорректный PNG переднего плана');
      parallaxBusy=true;parallaxDay.count++;
      const token=randomBytes(8).toString('hex');
      const layer=path.join(projectRoot(projectId),projectId+'-parallax-layer-'+token+'.png');
      const output=path.join(projectRoot(projectId),projectId+'-parallax-'+token+'.mp4');
      try{
        await writeFile(layer,bytes);
        const rendered=await runParallaxVideo({originalPath,foregroundPath:layer,outputPath:output,duration});
        const actual=await secondsOf(output);
        if(!Number.isFinite(actual)||Math.abs(actual-duration)>0.4)throw Error('Неправильная длительность собранного MP4');
        const next={
          ...old,originSource:old.originSource||old.source||'uploaded',source:'parallax',
          originalImagePath:originalPath,originalImageFormat:originalFormat,path:output,format:'mp4',seconds:duration
        };
        project.clips[key]=next;project.formats[key]='mp4';
        try{await persist(project);}
        catch(error){project.clips[key]=old;project.formats[key]=old.format;throw error;}
        if(old.source==='parallax'&&old.path!==output&&path.dirname(old.path)===projectRoot(projectId))await rm(old.path,{force:true}).catch(()=>{});
        return json(res,200,{ok:true,scene:key,format:'mp4',seconds:actual,bytes:rendered.bytes,
          source:'cpu-2.5d-parallax',personIsArticulated:false,externalAIRequests:0,
          rights:next.license||null});
      }catch(error){
        await rm(output,{force:true}).catch(()=>{});
        return fail(res,422,'2.5D-анимация: '+String(error?.message||error).slice(0,200));
      }finally{parallaxBusy=false;await rm(layer,{force:true}).catch(()=>{});}
    }
    if(bodyRoute==='parallax-status'&&req.method==='GET'){
      const concept=Number(url.searchParams.get('conceptIndex')),index=Number(url.searchParams.get('sceneIndex'));
      if(!Number.isInteger(concept)||concept<0||concept>2||!Number.isInteger(index)||index<0||index>11)return fail(res,400,'Некорректная сцена');
      const clip=store(projectId).clips[concept+'-'+index];
      return json(res,200,{scene:concept+'-'+index,isParallax:clip?.source==='parallax',
        hasOriginal:clip?.source==='parallax'&&typeof clip.originalImagePath==='string',
        inputFormat:clip?.source==='parallax'?(clip.originalImageFormat||path.extname(clip.originalImagePath||'').slice(1)):clip?.format||null});
    }
    if(bodyRoute==='parallax-revert'&&req.method==='POST'){
      const concept=Number(url.searchParams.get('conceptIndex')),index=Number(url.searchParams.get('sceneIndex'));
      if(!Number.isInteger(concept)||concept<0||concept>2||!Number.isInteger(index)||index<0||index>11)return fail(res,400,'Некорректная сцена');
      if(parallaxBusy||running||autoBusy||asrBusy||motionBusy||imageBusy)return fail(res,409,'Монтаж выполняется');
      const project=store(projectId),key=concept+'-'+index,clip=project.clips[key];
      const original=clip?.originalImagePath,format=clip?.originalImageFormat||path.extname(original||'').slice(1);
      if(!clip||clip.source!=='parallax'||!['jpg','png'].includes(format)||typeof original!=='string'
        ||path.dirname(original)!==projectRoot(projectId))return fail(res,404,'Нет оригинального JPG/PNG для восстановления');
      try{const info=await stat(original);if(!info.isFile()||info.size<100)throw Error('Исходное изображение отсутствует');}
      catch{return fail(res,404,'Исходное фото не найдено');}
      const restored={...clip,path:original,format,source:clip.originSource||'uploaded'};
      delete restored.originalImagePath;delete restored.originalImageFormat;delete restored.originSource;delete restored.seconds;
      project.clips[key]=restored;project.formats[key]=format;
      try{await persist(project);}
      catch(error){project.clips[key]=clip;project.formats[key]='mp4';return fail(res,500,'Не удалось сохранить возврат к исходнику');}
      if(path.dirname(clip.path)===projectRoot(projectId))await rm(clip.path,{force:true}).catch(()=>{});
      return json(res,200,{ok:true,scene:key,restoredFormat:format,preservedFinalMP4:true});
    }
    if(bodyRoute==='parallax-preview'&&req.method==='GET'){
      const concept=Number(url.searchParams.get('conceptIndex')),index=Number(url.searchParams.get('sceneIndex'));
      if(!Number.isInteger(concept)||concept<0||concept>2||!Number.isInteger(index)||index<0||index>11)return fail(res,400,'Неверная сцена');
      const clip=store(projectId).clips[concept+'-'+index];
      if(!clip||clip.source!=='parallax'||clip.format!=='mp4'||typeof clip.path!=='string'||
        path.dirname(clip.path)!==projectRoot(projectId))return fail(res,404,'Анимация отсутствует');
      try{
       const info=await stat(clip.path);
       res.writeHead(200,{'Content-Type':'video/mp4','Content-Length':info.size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
       createReadStream(clip.path).pipe(res);return;
      }catch{return fail(res,404,'Анимированный MP4 не найден');}
    }
    if(bodyRoute==='assets'&&req.method==='GET'){
      const p=store(projectId);
      return json(res,200,{voice:!!p.files.voice,voiceSource:p.voiceSource||null,voiceUpdatedAt:p.voiceUpdatedAt||null,music:!!p.files.music,musicKind:p.musicKind||null,subtitle:!!p.files.subtitle,subtitleOrigin:p.subtitleOrigin||null,clips:Object.keys(p.clips),clipFormats:p.formats,illustrationScenes:Object.keys(p.clips).filter(key=>p.clips[key]?.source==='user-declared-ai-illustration'),originalArtScenes:Object.keys(p.clips).filter(key=>p.clips[key]?.source==='original-illustration'),wanMotionScenes:Object.keys(p.clips).filter(key=>p.clips[key]?.source==='wan-image-to-video'),clipSources:Object.fromEntries(Object.entries(p.clips).filter(([,c])=>c.source==='commons'||c.source==='commons-video'||(c.source==='parallax'&&c.originSource==='commons')).map(([key,c])=>[key,{source:c.source,title:c.sourceTitle,license:c.license,pageUrl:c.sourcePage}]))});
    }
    if(bodyRoute==='quality'&&req.method==='GET'){
      const p=store(projectId);
      if(!p.job.quality)return fail(res,404,'Проверка качества ещё не завершена');
      return json(res,200,p.job.quality);
    }
    if(bodyRoute==='status'&&req.method==='GET')return json(res,200,store(projectId).job);
    if(bodyRoute==='transcribe-status'&&req.method==='GET'){
      const p=store(projectId);
      return json(res,200,{...p.asrJob,available:asrAvailable()});
    }
    if(bodyRoute==='transcribe'&&req.method==='POST'){
      if(!asrAvailable())return fail(res,503,'Локальная модель Whisper не установлена на этом сервере');
      const p=store(projectId);
      if(!p.files.voice)return fail(res,400,'Сначала загрузи озвучку');
      if(parallaxBusy||running||asrBusy||autoBusy||['QUEUED','PROCESSING','TRANSCRIBING'].includes(p.job.status)||['QUEUED','PROCESSING'].includes(p.asrJob.status))return fail(res,409,'Другой монтаж или распознавание ещё выполняется');
      if(p.asrJob.attempts>=2)return fail(res,429,'Лимит: два распознавания на проект');
      const body=JSON.parse((await limitBody(req,12000)).toString('utf8')||'{}');
      const language=['ru','en','auto'].includes(body.language)?body.language:'ru';
      const wordsPerCard=Math.max(1,Math.min(5,Number(body.wordsPerCard)||4));
      const alignmentMode=body.alignmentMode==='script'?'script':'whisper';
      const scriptText=alignmentMode==='script'?String(body.scriptText||'').slice(0,5500):'';
      p.asrJob={status:'QUEUED',attempts:p.asrJob.attempts+1,detail:'Распознавание ожидает запуска',updatedAt:new Date().toISOString()};
      await persist(p);
      setImmediate(()=>runVoiceRecognition(p,{language,wordsPerCard,alignmentMode,scriptText}));
      return json(res,202,p.asrJob);
    }
    if(bodyRoute==='subtitle-file'&&req.method==='GET'){
      const p=store(projectId);
      if(!p.files.subtitle)return fail(res,404,'SRT ещё не создан');
      const data=await readFile(p.files.subtitle);
      res.writeHead(200,{'Content-Type':'application/x-subrip; charset=utf-8','Content-Length':data.length,'Cache-Control':'private, no-store','Content-Disposition':'attachment; filename="golosovaya-captions.srt"'});
      res.end(data);
      return;
    }
    if(bodyRoute==='auto-submit'&&req.method==='POST'){
      // This entire pipeline uses ONLY on-server Whisper and FFmpeg. No billable AI call.
      if(parallaxBusy||voiceTransferBusy||freeMusicBusy||running||asrBusy||autoBusy||motionBusy||imageBusy||writerBusy)
        return fail(res,409,'Другой монтаж или распознавание уже выполняется');
      let body;
      try{body=JSON.parse((await limitBody(req,18000)).toString('utf8'));}catch{return fail(res,400,'Некорректные настройки автосборки');}
      if(!body||typeof body!=='object'||Array.isArray(body)||body.projectId!==projectId)
        return fail(res,400,'Идентификатор проекта не совпадает');
      const project=store(projectId);
      if(['QUEUED','PROCESSING','TRANSCRIBING'].includes(project.job.status))return fail(res,409,'Монтаж этого проекта уже выполняется');
      if(project.job.attempts>=3)return fail(res,429,'Лимит: три сборки на проект');
      const concept=Number(body.conceptIndex),count=Number(body.sceneCount);
      if(!Number.isInteger(concept)||concept<0||concept>2||!Number.isInteger(count)||count<1||count>10)
        return fail(res,400,'Неверный номер раскадровки или число сцен');
      const autoFreeVoice=!project.files.voice&&body.generateFreeVoice===true;
      if(!project.files.voice&&!autoFreeVoice)return fail(res,400,'Сначала передай озвучку или включи бесплатную озвучку сценария');
      if(autoFreeVoice&&!offlineVoiceAvailable())return fail(res,503,'Бесплатный движок голоса не установлен');
      if(autoFreeVoice){
       try{normalizeNarration(body.script);}catch(error){return fail(res,400,error.message);}
      }
      for(let i=0;i<count;i++)if(!project.clips[concept+'-'+i])return fail(res,400,'Отсутствует готовая сцена '+(i+1));
      const music=body.musicMode==='uploaded'?'uploaded':'none';
      if(music==='uploaded'&&!project.files.music)return fail(res,400,'Выбрана музыка, но файл не загружен');
      const subtitles=['simple','top','off'].includes(body.subtitles)?body.subtitles:'simple';
      const needWhisper=subtitles!=='off'&&!project.files.subtitle;
      if(needWhisper&&!asrAvailable())return fail(res,503,'Whisper недоступен на сервере');
      if(needWhisper&&project.asrJob.attempts>=2)return fail(res,429,'Лимит распознавания Whisper исчерпан');
      const weights=Array.isArray(body.sceneWeights)&&body.sceneWeights.length===count
       ?body.sceneWeights.map(Number):Array(count).fill(1);
      if(weights.some(w=>!Number.isFinite(w)||w<0.5||w>4))return fail(res,400,'Неверные длительности сцен');
      const scriptText=typeof body.script==='string'?body.script.trim().slice(0,5500):'';
      const opts={
       projectId,conceptIndex:concept,sceneCount:count,
       subtitles,subtitleSource:'uploaded',
       musicMode:music,musicVolume:Math.max(0,Math.min(0.35,Number(body.musicVolume)||0.12)),
       layoutMode:body.layoutMode==='document'?'document':'cinematic',
       transitionType:['fade','smoothleft','cut'].includes(body.transitionType)?body.transitionType:'fade',
       cameraMode:CAMERA_MODES.includes(body.cameraMode)?body.cameraMode:'cinematic',
       sceneTimingMode:sceneTimingMode(body.sceneTimingMode),
       openingPaceMode:openingPaceMode(body.openingPaceMode),
       voiceMasterMode:voiceMasterMode(body.voiceMasterMode),
       musicDuckingMode:musicDuckingMode(body.musicDuckingMode),
       sceneWeights:weights,script:scriptText
      };
      const settings={
       language:['ru','en','auto'].includes(body.language)?body.language:'ru',
       wordsPerCard:Math.max(1,Math.min(5,Number(body.wordsPerCard)||4)),
       alignmentMode:body.alignmentMode==='script'&&scriptText.length>=12?'script':'whisper',
       scriptText,generateFreeVoice:autoFreeVoice
      };
      autoBusy=true;
      project.job={status:autoFreeVoice?'SPEAKING':needWhisper?'TRANSCRIBING':'QUEUED',attempts:project.job.attempts+1,
       detail:autoFreeVoice?'Бесплатная локальная озвучка':needWhisper?'Автоматически создаём SRT':'Автоматически собираем MP4',
       updatedAt:new Date().toISOString(),mode:'auto'};
      await persist(project);
      setImmediate(()=>autoProduce(project,opts,settings).catch(error=>{
        autoBusy=false;project.job.status='FAILED';project.job.detail=String(error?.message||error).slice(0,180);
      }));
      return json(res,202,project.job);
    }
    if(bodyRoute==='submit'&&req.method==='POST'){
      const data=await limitBody(req,24000);
      const opts=JSON.parse(data.toString('utf8'));
      if(!matchId(opts.projectId))return fail(res,400,'Invalid project ID');
      const p=store(opts.projectId);
      if(parallaxBusy||running||asrBusy||autoBusy||['QUEUED','PROCESSING','TRANSCRIBING'].includes(p.job.status))return fail(res,409,'Renderer busy');
      if(p.job.attempts>=3)return fail(res,429,'Limit: three renders per project');
      const count=Number(opts.sceneCount);
      if(!Number.isInteger(count)||count<1||count>10)return fail(res,400,'Invalid scene count');
      if(opts.musicMode==='generated')return fail(res,400,'AI music not connected yet');
      if(opts.subtitleSource==='uploaded'&&opts.subtitles!=='off'&&!p.files.subtitle)return fail(res,400,'Загрузи SRT перед монтажом');
      if(!p.files.voice)return fail(res,400,'Upload voice first');
      for(let i=0;i<count;i++)if(!p.clips[opts.conceptIndex+'-'+i])return fail(res,400,'Upload scene '+(i+1));
      p.job={status:'QUEUED',attempts:p.job.attempts+1,updatedAt:new Date().toISOString()};
      await persist(p);
      setImmediate(()=>render(p,opts));
      return json(res,200,p.job);
    }
    if(bodyRoute==='file'&&req.method==='GET'){
      const p=store(projectId);
      if(p.job.status!=='COMPLETED'||!p.output)return fail(res,404,'Video not ready');
      const st=await stat(p.output);
      res.writeHead(200,{'Content-Type':'video/mp4','Content-Length':st.size,'Cache-Control':'private, no-store','Content-Disposition':'attachment; filename="golosovaya-studio.mp4"'});
      createReadStream(p.output).pipe(res);return;
    }
    return fail(res,404,'Unknown render action');
  }catch(e){if(!res.headersSent)fail(res,500,String(e.message).slice(0,200));}
});
server.listen(port,'0.0.0.0',()=>{
  console.log('Studio staging listening on port '+port);
  if(paidAIAllowed())verifyWorkersAiAccess().catch(()=>{});
  else console.log('[studio-free] No metered AI endpoints enabled; CPU TTS, Whisper and FFmpeg available');
  if(process.env.STUDIO_RUN_COMMONS_QA==='1'){
    // Two read-only Wikimedia requests for debugging sparse historical results.
    setTimeout(async()=>{
      try{
        const control=await searchCommons('NASA Apollo');
        const diagnostics=await inspectCommonsSearch('Berlin railway station');
        console.log('[studio-commons-live-qa] PASS Wikimedia API; NASA public-domain/control approved='+control.length+
          '; Berlin raw pages='+diagnostics.pageCount+' withImageInfo='+diagnostics.imageInfo+
          ' validURLs='+diagnostics.urls+' geometry='+diagnostics.geometry+
          ' approved='+diagnostics.approved+' licenses='+JSON.stringify(diagnostics.licenseCounts).slice(0,550));
      }catch(error){
        console.error('[studio-commons-live-qa] FAIL '+String(error?.message||error).slice(0,180));
      }
    },1700).unref();
  }
  if(paidAIAllowed()&&process.env.STUDIO_RUN_VIDEO_LIVE_QA==='1'){
    console.log('[studio-video-live-qa] One-shot one-second real model test requested (~$0.06 max model rate)');
    setTimeout(()=>verifyLiveVideo().catch(e=>console.error('[studio-video-live-qa] unexpected '+String(e?.message||e).slice(0,100))),2500).unref();
  }
  if(paidAIAllowed()&&process.env.STUDIO_RUN_LIVE_PROVIDER_QA==='1'){
    console.log('[studio-live-qa] One-time provider smoke requested (up to 2 text + 2 image requests)');
    setTimeout(()=>runLiveProviderQA().catch(e=>console.error('[studio-live-qa] unexpected failure '+String(e?.message||e).slice(0,130))),1800).unref();
  }

  if(process.env.STUDIO_RUN_BOOT_QA==='1'){
    console.log('[studio-qa] scheduled automated end-to-end smoke test');
    setTimeout(()=>runStudioBootQA({port,secret}).catch(error=>{
      console.error('[studio-qa] unexpected error:',String(error).slice(0,500));
    }),1000).unref();
  }
});
