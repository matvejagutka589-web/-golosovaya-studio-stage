// Studio-only frame production. FFmpeg wraps diagnostic WebM in MP4 at
// its original dimensions/rate. Native Full HD uses the Studio API.
import {chromium} from 'playwright-core';
import {spawn,execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const port=process.env.STUDIO_QA_PORT||'18082';
const base='http://127.0.0.1:'+port;
const destination=resolve(process.env.STUDIO_QA_OUTPUT_DIR||'/proof');
const access=randomBytes(32).toString('hex');
const cases=[
 ['nature','В лесу фотограф шёл по тропинке. Он осмотрел растение. В лесу поднялся ветер.'],
 ['ussr','В 1975 году на советском заводе рабочий поднял ящик. В архиве историк прочитал письмо.'],
 ['reconstruction','В средневековом замке посол поклонился. Во дворце он передал книгу.'],
 ['detective','В подвале детектив заметил письмо. Он испугался. В переулке он побежал.'],
 ['science','Учёный в лаборатории изучал образец. В библиотеке он читал книгу.'],
 ['technology','Программист в серверной печатал на компьютере. В офисе коллеги обсуждали проект.'],
 ['travel','На вокзале люди ждали поезд. Путешественник шёл по мосту.'],
 ['friendship','В кафе друзья пожали руки. Потом друг вручил подарок.'],
 ['everyday','Дома женщина открыла дверь. Она села и прочитала книгу.'],
 ['crowd','На площади толпа зрителей аплодировала. В школе ученики писали.']
];
const nativeSeconds=Number(process.env.STUDIO_QA_NATIVE_SECONDS||0);
if(nativeSeconds&&![6,30,60].includes(nativeSeconds))throw Error('Expected 6, 30 or 60 native seconds');
const theme=process.env.STUDIO_QA_THEME;
const selected=nativeSeconds?[['native',cases[0][1]+' '+cases[1][1]+' '+cases[7][1]]]:theme?cases.filter(([name])=>name===theme):cases;
if(!selected.length)throw Error('Unknown Studio theme '+theme);
await mkdir(destination,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{
 cwd:resolve(import.meta.dirname,'..'),
 env:{...process.env,PORT:port,NODE_ENV:'production',STUDIO_REALISTIC_PILOT:'1',STUDIO_STAGING_ACCESS_CODE:access,STUDIO_RUN_BOOT_QA:'0',STUDIO_RUN_VIDEO_LIVE_QA:'0',STUDIO_RUN_LIVE_PROVIDER_QA:'0',STUDIO_RUN_COMMONS_QA:'0'},
 stdio:'inherit'
});
const results=[];
let browser;
try{
 let ready=false;
 for(let i=0;i<40&&!ready;i++){
  if(server.exitCode!==null)throw Error('Studio server exited');
  try{ready=(await fetch(base+'/motion-lab.html')).ok;}catch{}
  if(!ready)await new Promise(r=>setTimeout(r,250));
 }
 if(!ready)throw Error('Studio did not start');
 browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:430,height:900}});
 page.on('console',msg=>{if(msg.text().startsWith('NATIVE_FRAME'))console.log(msg.text());});
 await page.goto(base+'/motion-lab.html');
 await page.waitForFunction(()=>document.querySelector('#draftStatus')?.textContent.includes('Сохранённого проекта пока нет'));
 await page.selectOption('#characterStyle','editorial');
 const edits=[];
 for(const value of ['balanced','action','setting']){
  await page.selectOption('#storyboard',value);
  edits.push(await page.locator('#director-plan').textContent());
 }
 if(new Set(edits).size!==3)throw Error('Storyboard selection did not change the cut');
 let saved=false;
 for(let attempt=0;attempt<40&&!saved;attempt++){
  saved=await page.evaluate(()=>new Promise(resolve=>{
   const open=indexedDB.open('golosovaya-motion-project-v1',1);
   open.onerror=()=>resolve(false);
   open.onsuccess=()=>{
    const db=open.result,tx=db.transaction('checkpoints','readonly');
    const request=tx.objectStore('checkpoints').get('draft');
    tx.oncomplete=()=>{db.close();resolve(request.result?.fields?.storyboard==='setting');};
    tx.onerror=()=>{db.close();resolve(false);};
   };
  }));
  if(!saved)await delay(250);
 }
 if(!saved)throw Error('Selected storyboard was not saved');
 await page.reload();
 if(await page.locator('#storyboard').inputValue()!=='setting')await page.waitForFunction(()=>document.querySelector('#storyboard').value==='setting');
 console.log('STORYBOARD_UI three distinct plans, selection restored after reload');
 await page.selectOption('#characterStyle','realistic3d');
 await page.waitForFunction(()=>window.StudioAsset3D?.realisticReady===true,null,{timeout:90000});

 for(const [name,script] of selected){
  const duration=nativeSeconds||6,width=nativeSeconds?1080:432,fps=nativeSeconds?30:6;
  const result=await page.evaluate(async ({script,duration,width,fps,nativeSeconds})=>{
   const plan=window.MotionDirector.create(script,duration,{graphic:true,storyboard:'action'});
   const captions=plan.scenes.map(s=>({start:s.start,end:s.end,text:s.text}));
   const engine=new window.MotionEngine(document.createElement('canvas'),{duration,characterStyle:'asset3d',style:'amber',plan,captions,realisticPilot:true,gaitExperiment:true,diagnosticProof:!nativeSeconds});
   const checkpoints=[];
   const video=await window.MotionOfflineExport.render(engine,{duration,width,fps,diagnostic:!nativeSeconds,onCheckpoint:async state=>{checkpoints.push(state.chunks.length);if(nativeSeconds)console.log('NATIVE_FRAME checkpoint '+state.chunks.length);},onProgress:(i,total)=>{if(nativeSeconds&&((i-1)%120===0||i===total))console.log('NATIVE_FRAME '+i+'/'+total);}});
   window.MotionOfflineExport.assertRenderer(engine);
   const audio=await window.MotionAudioMixer.renderMix({plan,duration,music:'auto',sfx:'cinematic'});
   const encode=async blob=>{
    const data=new Uint8Array(await blob.arrayBuffer());
    let bytes='';
    for(let i=0;i<data.length;i+=8192)bytes+=String.fromCharCode(...data.subarray(i,i+8192));
    return btoa(bytes);
   };
   return {video:await encode(video.blob),audio:await encode(audio.blob),locations:plan.scenes.map(s=>s.location),frames:video.count,quality:video.quality,metrics:video.metrics,checkpoints};
  },{script,duration,width,fps,nativeSeconds});
  const {video,audio,...stats}=result;
  const target=resolve(destination,(nativeSeconds?'native-'+duration:name)+'.mp4');
  const videoBytes=Buffer.from(video,'base64'),audioBytes=Buffer.from(audio,'base64');
  if(nativeSeconds){
   const response=await fetch(base+'/api/video/motion-lab/convert',{method:'POST',headers:{'Content-Type':'application/octet-stream','x-video-access':access,'x-studio-video-bytes':String(videoBytes.length),'x-studio-native-frames':String(duration*fps)},body:Buffer.concat([videoBytes,audioBytes]),signal:AbortSignal.timeout(315000)});
   if(!response.ok)throw Error('Native conversion '+response.status+' '+await response.text());
   await writeFile(target,Buffer.from(await response.arrayBuffer()));
  }else{
   const input=resolve(destination,name+'.webm'), track=resolve(destination,name+'.wav');
   await Promise.all([writeFile(input,videoBytes),writeFile(track,audioBytes)]);
   execFileSync('ffmpeg',['-v','error','-y','-i',input,'-i',track,'-map','0:v:0','-map','1:a:0','-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-c:a','aac','-t',String(duration),target],{timeout:90000});
  }
  const decoded=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',target],{timeout:90000}));
  const [v,a]=decoded.streams;
  if(v?.codec_name!=='h264'||v.width!==width||v.height!==width*16/9||v.avg_frame_rate!==fps+'/1'||Number(v.nb_read_frames)!==duration*fps||stats.quality.checkedFrames!==duration*fps||a?.codec_name!=='aac'||Number(a.nb_read_frames)<1||Math.abs(Number(decoded.format.duration)-duration)>.15)throw Error('Decoded MP4 mismatch '+name);
  results.push({name,duration,width,height:v.height,fps,diagnostic:!nativeSeconds,...stats});
  await writeFile(resolve(destination,nativeSeconds?'native-'+duration+'.json':'themes.json'),JSON.stringify(results,null,2));
  console.log('STUDIO_THEME',name,stats.locations.join(','),Math.round(stats.metrics.wallMs)+' ms');
 }
}finally{
 await browser?.close();
 server.kill();
}
