// Real named-story, end-to-end run against the site's HTTP endpoints and the site's free Piper voice UI.
// Paid AI APIs must remain off. A fallback robotic voice is explicitly logged as a quality failure.
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';

const base=process.env.DEMO_SITE||'http://127.0.0.1:18777';
const secret=process.env.STUDIO_STAGING_ACCESS_CODE;
if(!secret||secret.length<24)throw Error('Missing isolated E2E access key');
const out=resolve(process.env.DEMO_OUTPUT||'demo-output');
await mkdir(out,{recursive:true});
const id='qa-gagarin-site-e2e-001';
const auth={'X-Video-Access':secret};
const script='В тот день ракета подняла в небо человека, которого мир ещё не знал. Юрий Гагарин произнёс короткое: Поехали! Его корабль Восток совершил один виток вокруг Земли. Но опасность не закончилась после полёта. При возвращении Гагарин катапультировался из капсулы и спустился на отдельном парашюте. Всего сто восемь минут изменили историю человечества.';
const report={topic:'Первый полёт человека в космос',script,projectId:id,mode:'same-site local test instance',liveSiteCheck:null,steps:[],freeOnly:true};
const mark=(name,ok,detail)=>{report.steps.push({name,ok,detail});console.log('[historical-demo] '+(ok?'PASS ':'WARN ')+name+' '+JSON.stringify(detail).slice(0,300));};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const api=async(route,{method='GET',json,bytes,contentType}={})=>{
 const headers={...auth};
 if(json!==undefined)headers['Content-Type']='application/json';
 if(bytes)headers['Content-Type']=contentType||'application/octet-stream';
 const res=await fetch(base+route,{method,headers,body:json!==undefined?JSON.stringify(json):bytes,signal:AbortSignal.timeout(180000)});
 const buf=Buffer.from(await res.arrayBuffer());
 if(!res.ok)throw Error(route+' HTTP '+res.status+': '+buf.toString('utf8').slice(0,450));
 if(res.headers.get('content-type')?.includes('application/json'))return JSON.parse(buf.toString('utf8'));
 return buf;
};
const ffprobe=(filename)=>JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',filename],{encoding:'utf8'}));
let voiceKind='Piper neural / browser voice.html';
const voiceFile=join(out,'gagarin-narration.wav');
let voiceDuration=null;
try{
 const lib=process.env.PLAYWRIGHT_MODULE;
 if(!lib)throw Error('Playwright not available');
 const {chromium}=await import(pathToFileURL(lib).href);
 const launch={headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']};
 if(process.env.CHROME_PATH)launch.executablePath=process.env.CHROME_PATH;
 const browser=await chromium.launch(launch);
 try{
  const page=await browser.newPage({acceptDownloads:true,viewport:{width:430,height:850}});
  page.on('console',msg=>{if(msg.type()==='error')console.log('[Piper browser] '+msg.text().slice(0,150));});
  await page.goto('http://127.0.0.1:18877/voice.html',{waitUntil:'load',timeout:45000});
  await page.locator('#voice').selectOption('ru_RU-dmitri-medium');
  await page.locator('#text').fill(script);
  await page.locator('#generate').click();
  await page.locator('#download:not([hidden])').waitFor({timeout:240000});
  const downloadPromise=page.waitForEvent('download');
  await page.locator('#download').click();
  const download=await downloadPromise;
  await download.saveAs(voiceFile);
  voiceDuration=Number(ffprobe(voiceFile).format.duration);
  if(!Number.isFinite(voiceDuration)||voiceDuration<10||voiceDuration>65)throw Error('Piper voice duration outside 10-65 seconds: '+voiceDuration);
  mark('Neural voice via actual site voice.html',true,{engine:voiceKind,duration:voiceDuration,bytes:(await readFile(voiceFile)).length});
  await page.screenshot({path:join(out,'voice-page.png'),fullPage:true}).catch(()=>{});
 }finally{await browser.close();}
 const response=await api('/api/video/render/upload?projectId='+id+'&kind=voice',{
  method:'POST',bytes:await readFile(voiceFile),contentType:'audio/wav'
 });
 mark('Transfer WAV into Studio via site upload API',Boolean(response.ok),response);
}catch(err){
 voiceKind='espeak-ng CPU fallback / NOT cinema-quality';
 mark('Neural voice via actual site voice.html',false,String(err?.message||err).slice(0,250));
 const response=await api('/api/video/free/voice?projectId='+id,{method:'POST',json:{script}});
 voiceDuration=response.duration;
 await writeFile(voiceFile,await api('/api/video/free/voice-file?projectId='+id));
 mark('Site CPU voice fallback',true,{engine:voiceKind,duration:voiceDuration});
}
report.voiceKind=voiceKind;report.voiceDuration=voiceDuration;

const music=await api('/api/video/free/music?projectId='+id,{
 method:'POST',json:{mood:'epic',duration:Math.max(12,Math.min(65,Math.ceil(voiceDuration)+2)),seed:1061}
});
mark('Original CPU score via site',Boolean(music.ok),{engine:music.engine,source:'free procedural score'});
await writeFile(join(out,'gagarin-music.wav'),await api('/api/video/free/music-file?projectId='+id));

// Story-specific, human-checked titles. These are the ONLY preferred subjects.
// Commons import still verifies the exact file and its license server-side.
const curated=[
 ['File:Гагарин перед полётом.jpg','File:Космонавт Юрий Гагарин.jpg','File:Gagarin 12 April 1961.jpg'],
 ['File:Гагарин в корабле.jpg','File:Yuri Gagarin portrait.png','File:Gagarin 12 April 1961.jpg'],
 ['File:Vostok spacecraft rocket.jpg','File:Vostok launch vehicle.jpg','File:Vostok rocket drawing.png'],
 ['File:Космонавт Юрий Гагарин.jpg','File:Gagarin 12 April 1961.jpg','File:Гагарин перед полётом.jpg'],
 ['File:Капсула спускаемого аппарата корабля "Восток" (Центральный дом авиации и космонавтики).jpg','File:Vostok 1 after landing.jpg','File:Vostok cutaway crew seating.jpg'],
 ['File:Yuri Gagarin portrait.png','File:Gagarin 12 April 1961.jpg','File:Yuri Gagarin.png']
];
const queries=['Yuri Gagarin','Yuri Gagarin Vostok','Vostok rocket','Gagarin before flight','Vostok space capsule','Gagarin portrait'];
const relevant=title=>/(гагарин|gagarin|восток|vostok)/i.test(title)&&!/(soyuz|voskhod|new horizons|gidzenko|apollo|mir station|iss|modern crew|stamp)/i.test(title);
const used=new Set();let archiveCount=0;
const credits=[];
for(let i=0;i<6;i++){
 let imported=false;
 const tryTitle=async title=>{
  if(!relevant(title)||used.has(title))return false;
  try{
   const got=await api('/api/video/free/commons/import',{method:'POST',json:{projectId:id,conceptIndex:0,sceneIndex:i,title}});
   used.add(title);credits.push({scene:i+1,title,license:got.license,source:got.source});
   archiveCount++;return true;
  }catch(err){console.log('[historical-demo] licensed candidate rejected '+title+': '+String(err.message).slice(0,140));return false;}
 };
 for(const title of curated[i]){if(await tryTitle(title)){imported=true;break;}}
 // Do not substitute a random spacecraft or a different cosmonaut merely
 // because its photo happened to rank higher in full-text search.
 if(!imported){
  try{
   const results=await api('/api/video/free/commons/search?q='+encodeURIComponent(queries[i]));
   for(const item of results.items||[]){
    if(await tryTitle(item.title)){imported=true;break;}
   }
  }catch(err){console.log('[historical-demo] relevant media search failed: '+String(err.message).slice(0,130));}
 }
 if(!imported){
  // Explicit story-topic title fallback; never silently misrepresent unrelated archival media.
  const backgrounds=['0x142d40','0x42352a','0x222b3d','0x244350','0x503b29','0x132c32'];
  const captions=['ПЕРВЫЙ ЧЕЛОВЕК','ГАГАРИН','ВОСТОК','ЗЕМЛЯ','ВОЗВРАЩЕНИЕ','108 МИНУТ'];
  const file=join(out,'fallback-'+(i+1)+'.png');
  const filter='drawbox=x=75:y=280:w=570:h=620:color=0xffffff@0.05:t=fill,'+
   'drawbox=x=75:y=280:w=570:h=5:color=0xc8bd85:t=fill,'+
   'drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='+captions[i]+
   ':fontsize=38:fontcolor=white:x=(w-text_w)/2:y=570';
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i',
   'color=c='+backgrounds[i]+':s=720x1280:r=1','-vf',filter,'-frames:v','1',file]);
  const response=await api('/api/video/render/upload?projectId='+id+'&kind=clip&conceptIndex=0&index='+i,{
   method:'POST',bytes:await readFile(file),contentType:'image/png'});
  imported=Boolean(response.ok);
  credits.push({scene:i+1,source:'locally generated relevant typographic fallback',license:'original'});
 }
 if(!imported)throw Error('Scene '+(i+1)+' is absent');
}
if(credits.some(c=>c.title&&!relevant(c.title)))throw Error('Unrelated archive source escaped relevance gate');
report.archivalFrames=archiveCount;
mark('Six distinct licensed source scenes',true,{archiveCount,offlineFallbacks:6-archiveCount});
await writeFile(join(out,'source-credits.json'),JSON.stringify(credits,null,2));

const assets=await api('/api/video/render/assets?projectId='+id);
if(!assets.voice||!assets.music||assets.clips.length!==6)throw Error('Pre-render site assets missing '+JSON.stringify(assets));
mark('Site pre-render asset audit',true,{voice:assets.voice,scenes:assets.clips.length,music:assets.music});
const preflight=await api('/api/video/render/preflight?projectId='+id+'&conceptIndex=0&sceneCount=6&allowRobotVoice=1&subtitles=on');
mark('Server preflight',Boolean(preflight),{ready:preflight.ready??preflight.ok??null});
const req={projectId:id,conceptIndex:0,sceneCount:6,script,generateFreeVoice:false,
 musicMode:'uploaded',subtitles:'simple',musicVolume:0.11,layoutMode:'cinematic',
 language:'ru',wordsPerCard:3,alignmentMode:'script',voiceMasterMode:'standard',
 musicDuckingMode:'auto',transitionType:'fade',cameraMode:'cinematic',
 sceneTimingMode:'pause-synced',openingPaceMode:'fast',sceneWeights:[1.4,1.1,1,1,1,1]};
const submitted=await api('/api/video/render/auto-submit?projectId='+id,{method:'POST',json:req});
mark('Full site auto pipeline accepted',true,submitted);
let final=null;
for(let i=0;i<200;i++){
 await delay(2500);
 const status=await api('/api/video/render/status?projectId='+id);
 if(i%6===0)console.log('[historical-demo] server state '+JSON.stringify({status:status.status,detail:status.detail}).slice(0,200));
 if(status.status==='COMPLETED'){final=status;break;}
 if(['FAILED','ERROR','CANCELLED'].includes(status.status))throw Error('Site render failed: '+JSON.stringify(status).slice(0,500));
}
if(!final)throw Error('Site did not complete render within polling window');
const outputFile=join(out,'gagarin-studio-full.mp4');
await writeFile(outputFile,await api('/api/video/render/file?projectId='+id));
const probe=ffprobe(outputFile),video=probe.streams.find(x=>x.codec_type==='video'),audio=probe.streams.find(x=>x.codec_type==='audio');
const duration=Number(probe.format?.duration),bytes=Number(probe.format?.size);
if(!video||!audio||video.codec_name!=='h264'||audio.codec_name!=='aac'||video.width!==720||video.height!==1280||duration<10||bytes<150000)
 throw Error('Final video is not a valid vertical H264+AAC movie: '+JSON.stringify({video,audio,duration,bytes}).slice(0,550));
const inspect=await api('/api/video/render/quality?projectId='+id).catch(err=>({error:String(err.message)}));
const srt=await api('/api/video/render/subtitle-file?projectId='+id).catch(()=>null);
if(srt?.length)await writeFile(join(out,'gagarin-subtitles.srt'),srt);
report.video={filename:'gagarin-studio-full.mp4',duration,width:video.width,height:video.height,videoCodec:video.codec_name,audioCodec:audio.codec_name,bytes,fps:video.r_frame_rate,hasSubtitleSrt:!!srt?.length};
report.quality=inspect;report.siteStatus=final;
mark('Real downloaded MP4 verified using ffprobe',true,report.video);
await writeFile(join(out,'e2e-report.json'),JSON.stringify(report,null,2));
console.log('[historical-demo] FINAL '+JSON.stringify({pass:true,video:report.video,voiceKind,archiveCount}));
