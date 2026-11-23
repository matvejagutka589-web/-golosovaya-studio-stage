// Real named-story, end-to-end run against the site's HTTP endpoints and the site's free Piper voice UI.
// Paid AI APIs must remain off. A fallback robotic voice is explicitly logged as a quality failure.
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';
import {renderOriginalIllustration} from '../free-illustration.mjs';

const base=process.env.DEMO_SITE||'http://127.0.0.1:18777';
const secret=process.env.STUDIO_STAGING_ACCESS_CODE;
if(!secret||secret.length<24)throw Error('Missing isolated E2E access key');
const out=resolve(process.env.DEMO_OUTPUT||'demo-output');
await mkdir(out,{recursive:true});
const id='qa-gagarin-site-e2e-010shot-v3';
const auth={'X-Video-Access':secret};
const script="Корабль первого космонавта приземлился пустым. А где же был Гагарин? После витка вокруг Земли Восток вошёл в атмосферу. Капсулу окружило раскалённое облако плазмы. Затем на высоте семи километров отстрелился люк. Гагарин катапультировался и раскрыл парашют. Его корабль опускался отдельно. На земле космонавта увидели женщина с дочерью: перед ними стоял незнакомец в ярком оранжевом скафандре. Всё было запланировано: удар при посадке капсулы мог быть опасным для человека. Но советская сторона долго не раскрывала этот способ возвращения. Позже его встречали как героя. А полёт длился всего сто восемь минут.";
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

// Photo-first E2E test: carefully selected Gagarin/Vostok images, every
// external source license validated. Images are uploaded via the website's
// ordinary clip upload route if the stricter archive importer rejects them.
const curated=[
 ['File:Gagarin April 1961.jpg','File:Гагарин перед полётом.jpg','File:Космонавт Юрий Гагарин.jpg'],
 ['File:Гагарин в корабле.jpg','File:Космонавт Юрий Гагарин.jpg','File:Yuri Gagarin portrait.png'],
 ['File:Vostok spacecraft rocket.jpg','File:Vostok launch vehicle.jpg','File:Vostok rocket drawing.png'],
 ['File:Gagarin 12 April 1961.jpg','File:Космонавт Юрий Гагарин.jpg','File:Гагарин перед полётом.jpg'],
 ['File:Космонавт Юрий Гагарин.jpg','File:Гагарин в корабле.jpg','File:Yuri Gagarin portrait.png'],
 ['File:Капсула спускаемого аппарата корабля "Восток" (Центральный дом авиации и космонавтики).jpg','File:Vostok 1 after landing.jpg','File:Vostok cutaway crew seating.jpg'],
 ['File:Vostok launch vehicle.jpg','File:Vostok spacecraft rocket.jpg','File:Gagarin 12 April 1961.jpg'],
 ['File:Gagarin April 1961.jpg','File:Yuri Gagarin portrait.png','File:Юрий Гагарин (12-04-1961).jpg'],
 ['File:Yuri Gagarin welcome Warsaw 1961.jpg','File:Gagarin April 1961.jpg','File:Yuri Gagarin portrait.png'],
 ['File:Yuri Gagarin portrait.png','File:Гагарин перед полётом.jpg','File:Yuri Gagarin.png']
];
const queries=['Yuri Gagarin','Gagarin inside spacecraft','Vostok rocket','Yuri Gagarin first flight','Gagarin portrait','Vostok capsule','Vostok 1','Gagarin portrait 1961','Gagarin welcomed 1961 Warsaw Moscow','Gagarin portrait'];
const relevant=title=>/(?:^File:(?:Yuri\b.*Gagarin|Gagarin April 1961|Юрий Гагарин|Gagarin 12 April 1961|Gagarin 12 April|Yuri Gagarin|Гагарин (?:в корабле|перед полётом)|Космонавт Юрий Гагарин|Vostok|Восток|Капсула.*Восток)|Гагарин в корабле)/i.test(title)&&!/(soyuz|voskhod|new horizons|gidzenko|apollo|mir station|iss|modern crew|stamp|drawing|diagram|cutaway|blueprint|schematic|illustration|эскиз|схем|чертеж|рисунок|smetanin|\b19(?:6[2-9]|[7-9][0-9])\b|\b20[0-9]{2}\b)/i.test(title);
const used=new Set();let archiveCount=0,archivalVideoCount=0;const credits=[];
const getCommonsLicensed=async title=>{
 const u=new URL('https://commons.wikimedia.org/w/api.php');
 for(const [k,v] of Object.entries({action:'query',format:'json',formatversion:2,
  titles:title,prop:'imageinfo',iiprop:'url|mime|size|extmetadata',iiurlwidth:900}))
  u.searchParams.set(k,String(v));
 const r=await fetch(u,{headers:{'Accept':'application/json','User-Agent':'GolosovayaStudio-QA/0.4'},signal:AbortSignal.timeout(16000)});
 if(!r.ok)throw Error('Commons metadata HTTP '+r.status);
 const json=await r.json(),page=json.query?.pages?.[0],img=page?.imageinfo?.[0];
 if(!img||page.title?.replaceAll('_',' ').toLowerCase()!==title.replaceAll('_',' ').toLowerCase())throw Error('No exact source match');
 const license=String(img.extmetadata?.LicenseShortName?.value||'').replace(/<[^>]*>/g,'').trim();
 if(!/^(?:Public domain|CC0(?: 1\.0)?|CC BY (?:2\.0|3\.0|4\.0))$/i.test(license))throw Error('License not on allow-list: '+license);
 if(!['image/jpeg','image/png'].includes(img.mime))throw Error('Not an accepted image MIME');
 const imageUrl=new URL(img.thumburl||img.url||'');
 if(imageUrl.protocol!=='https:'||!['upload.wikimedia.org','thumb.wikimedia.org'].includes(imageUrl.hostname)||imageUrl.port||!imageUrl.pathname.startsWith('/wikipedia/commons/'))
  throw Error('Image host not trusted');
 const rr=await fetch(imageUrl,{headers:{'Accept':'image/jpeg,image/png'},signal:AbortSignal.timeout(18000)});
 if(!rr.ok)throw Error('Commons image HTTP '+rr.status);
 const bytes=Buffer.from(await rr.arrayBuffer());
 if(bytes.length<500||bytes.length>4*1024*1024)throw Error('Image too large/empty');
 const jpg=bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
 const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 if(!jpg&&!png)throw Error('Invalid actual image bytes');
 return {bytes,contentType:jpg?'image/jpeg':'image/png',license,
  source:'https://commons.wikimedia.org/wiki/'+encodeURIComponent(title.replaceAll(' ','_')).replace(/%3A/i,':')};
};
for(let i=0;i<curated.length;i++){
 let imported=false;
 // The original post-flight Universal Newsreel shows Gagarin being greeted
 // AFTER his flight, not the parachute landing itself. Use only in closing
 // scene after the narration transitions to his hero's welcome.
 if(i===9){
  const reel='File:1961-04-19 First Pictures-Yuri Gagarin-selection.ogv';
  try{
   const got=await api('/api/video/free/commons-video/import',{method:'POST',json:{
    projectId:id,conceptIndex:0,sceneIndex:i,title:reel,replace:false,
    confirmedHistoricalContext:true,startSeconds:33,clipSeconds:4,framingMode:'fill'
   }});
   imported=true;archiveCount++;archivalVideoCount++;
   credits.push({scene:i+1,title:reel,source:got.source,
    license:got.license,medium:'genuine moving film',
    editorialContext:'Post-flight Moscow welcome, showing Gagarin saluting in uniform; not parachute landing',
    importMode:'server-verified Wikimedia movie converted to H.264 without paid AI'});
   mark('Original Gagarin celebration newsreel imported',true,{
    scene:i+1,source:got.source,duration:got.duration});
  }catch(error){mark('Original Gagarin newsreel unavailable; preserve approved fallback',false,
    String(error?.message||error).slice(0,190));}
 }
 if(imported)continue;
 const tryTitle=async title=>{
  if(!relevant(title)||used.has(title))return false;
  try{
   const got=await api('/api/video/free/commons/import',{method:'POST',json:{projectId:id,conceptIndex:0,sceneIndex:i,title}});
   used.add(title);credits.push({scene:i+1,title,license:got.license,source:got.source,importMode:'site archive importer'});
   archiveCount++;return true;
  }catch(err){console.log('[historical-demo] importer rejected '+title+' '+String(err.message).slice(0,90));}
  // Also exercise the site's regular media-upload route: trusted source,
  // independently verified CC/PD license, and credits retained in artifacts.
  try{
   const photo=await getCommonsLicensed(title);
   await api('/api/video/render/upload?projectId='+id+'&kind=clip&conceptIndex=0&index='+i,{
    method:'POST',bytes:photo.bytes,contentType:photo.contentType});
   used.add(title);credits.push({scene:i+1,title,license:photo.license,source:photo.source,importMode:'site media upload, licensed Wikimedia original'});
   archiveCount++;return true;
  }catch(err){console.log('[historical-demo] licensed photo fallback rejected '+title+' '+String(err.message).slice(0,150));}
  return false;
 };
 for(const title of curated[i]){if(await tryTitle(title)){imported=true;break;}}
 if(!imported){
  try{
   const results=await api('/api/video/free/commons/search?q='+encodeURIComponent(queries[i]));
   for(const item of results.items||[]){
    if(await tryTitle(item.title)){imported=true;break;}
   }
  }catch(err){console.log('[historical-demo] archive search failed: '+String(err.message).slice(0,130));}
 }

 if(!imported){
  // Offline ORIGINAL illustration via the REAL site API, not a flat title card.
  // The original is credited as non-archival art, not a photo of this event.
  const hints=[
   'Empty Vostok spacecraft capsule', 'Cosmonaut portrait inside the cockpit',
   'Vostok rocket launch', 'Earth orbit', 'Fiery spacecraft reentry',
   'Cockpit interior inside the spacecraft', 'Cosmonaut parachute descent', 'Gagarin astronaut portrait', 'Moscow crowds celebrating first spaceflight', 'Earth from space'
  ];
  const art=await api('/api/video/free/illustration?projectId='+id,{
   method:'POST',json:{conceptIndex:0,sceneIndex:i,topic:'Юрий Гагарин полёт в космос',
    sceneHint:hints[i],kind:'auto'}
  });
  if(!art.ok||art.source!=='original-illustration')throw Error('No valid zero-cost fallback for scene '+(i+1));
  const localPreview=join(out,'original-art-'+(i+1)+'.png');
  await renderOriginalIllustration({topic:'Юрий Гагарин полёт в космос',
   hint:hints[i],index:i,kind:art.kind,outputPath:localPreview});
  credits.push({scene:i+1,source:'original non-archival storyboard artwork',
   illustrationKind:art.kind,historicalPhoto:false,license:'original illustration',
   importMode:'real Studio offline illustration route'});
 }
}
if(credits.some(c=>c.title&&!relevant(c.title)&&c.medium!=='genuine moving film'))throw Error('Unrelated archive source escaped relevance gate');
if(credits.some(c=>c.title&&c.medium!=='genuine moving film'&&/\b(?:196[2-9]|19[7-9]\d|20\d\d)\b/.test(c.title)))throw Error('Photos from later years cannot document first flight');
report.archivalFrames=archiveCount;
report.historicalVideoScenes=archivalVideoCount;
report.originalIllustrations=credits.filter(c=>c.historicalPhoto===false).length;
mark('Ten story-based scenes with credited archive, original newsreel and non-archival art',archiveCount===10,{archiveCount,archivalVideoCount,originalIllustrations:report.originalIllustrations,blankTitleCards:0});
await writeFile(join(out,'source-credits.json'),JSON.stringify(credits,null,2));

const assets=await api('/api/video/render/assets?projectId='+id);
if(!assets.voice||!assets.music||assets.clips.length!==10||assets.originalArtScenes.length!==report.originalIllustrations)throw Error('Pre-render site assets missing '+JSON.stringify(assets));
mark('Site pre-render asset audit',true,{voice:assets.voice,scenes:assets.clips.length,music:assets.music});
const preflight=await api('/api/video/render/preflight?projectId='+id+'&conceptIndex=0&sceneCount=10&allowRobotVoice=1&subtitles=on');
mark('Server preflight',Boolean(preflight),{ready:preflight.ready??preflight.ok??null});
const req={projectId:id,conceptIndex:0,sceneCount:10,script,generateFreeVoice:false,
 musicMode:'uploaded',subtitles:'simple',musicVolume:0.11,layoutMode:'cinematic',
 language:'ru',wordsPerCard:3,alignmentMode:'script',voiceMasterMode:'standard',
 musicDuckingMode:'auto',transitionType:'fade',cameraMode:'cinematic',
 sceneTimingMode:'pause-synced',openingPaceMode:'fast',sceneWeights:[1.6,1.25,1,0.84,1,1,1,1,1,1]};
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
if(!video||!audio||video.codec_name!=='h264'||audio.codec_name!=='aac'||video.width!==720||video.height!==1280||duration<25||duration>38||bytes<150000)
 throw Error('Final video is not a valid vertical H264+AAC movie: '+JSON.stringify({video,audio,duration,bytes}).slice(0,550));
const inspect=await api('/api/video/render/quality?projectId='+id).catch(err=>({error:String(err.message)}));
const srt=await api('/api/video/render/subtitle-file?projectId='+id).catch(()=>null);
if(srt?.length)await writeFile(join(out,'gagarin-subtitles.srt'),srt);
report.video={filename:'gagarin-studio-full.mp4',duration,width:video.width,height:video.height,videoCodec:video.codec_name,audioCodec:audio.codec_name,bytes,fps:video.r_frame_rate,hasSubtitleSrt:!!srt?.length};
report.quality=inspect;report.siteStatus=final;report.editorialReady=(archiveCount===8&&inspect.status==='PASS');
mark('Real downloaded MP4 verified using ffprobe',true,report.video);
await writeFile(join(out,'e2e-report.json'),JSON.stringify(report,null,2));
console.log('[historical-demo] FINAL '+JSON.stringify({technicalPass:true,editorialReady:report.editorialReady,video:report.video,voiceKind,archiveCount}));
