// Real Chromium end-to-end test for free-start: actual media files,
// real canvas+WebAudio+MediaRecorder render, then ffprobe and PNG frames.
// Uses only generated, synthetic fixtures; it does NOT claim aesthetic QA
// of client photos or a real Android GPU/codec.
import {spawn,spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';

const dir=resolve(process.env.STUDIO_QA_OUT||join(tmpdir(),'golosovaya-video-qa'));
await mkdir(dir,{recursive:true});
const run=(bin,args)=>{
 const r=spawnSync(bin,args,{encoding:'utf8',timeout:60000});
 if(r.status!==0)throw Error(bin+' failed: '+r.stderr?.slice(-2000));
 return r.stdout;
};
const colors=['0x263d40','0x655448','0x384055'];
const mixed=process.env.STUDIO_QA_MIXED==='1';
const quality=['540','720','1080'].includes(process.env.STUDIO_QA_QUALITY)?process.env.STUDIO_QA_QUALITY:'540';
const targetFPS=process.env.STUDIO_QA_FPS==='30'?'30':'24';
const director=process.env.STUDIO_QA_DIRECTOR==='1';
const foreground=process.env.STUDIO_QA_FOREGROUND==='1';
const storyboard=process.env.STUDIO_QA_STORYBOARD==='1';
const sceneAudit=process.env.STUDIO_QA_VISUAL_AUDIT==='1';
const automaticMp4=process.env.STUDIO_QA_AUTO_MP4==='1';
const images=[];
for(let i=0;i<3;i++){
 const file=join(dir,'source-'+(i+1)+'.png');
 // Produce legitimate large 9:16 PNGs with distinct, visible scenes.
 run('ffmpeg',['-hide_banner','-loglevel','error','-y',
  '-f','lavfi','-i','color=c='+colors[i]+':s=900x1600:r=1:d=1',
  '-vf',"drawbox=x=110:y=240:w=650:h=960:color=white@0.09:t=fill,drawbox=x=170:y=570:w=520:h=370:color=black@0.12:t=fill",
  '-frames:v','1','-update','1',file]);
 images.push(file);
}
if(mixed){
 const clip=join(dir,'source-video.mp4');
 run('ffmpeg',['-hide_banner','-loglevel','error','-y',
  '-f','lavfi','-i','testsrc2=size=720x1280:rate=30:duration=2',
  '-c:v','libx264','-preset','veryfast','-crf','24','-pix_fmt','yuv420p',
  '-movflags','+faststart','-an',clip]);
 images[1]=clip;
}
// Self-generated 4-channel PNG with a transparent foreground rectangle,
// used only to verify actual two-layer composition in the browser.
let depthPath=null;
if(foreground){
 const width=180,height=320,scan=width*4+1,raw=Buffer.alloc(scan*height);
 for(let y=0;y<height;y++){
  for(let x=0;x<width;x++){
   const p=y*scan+1+x*4;
   const visible=x>48&&x<136&&y>84&&y<250;
   raw[p]=216;raw[p+1]=173;raw[p+2]=78;raw[p+3]=visible?210:0;
  }
 }
 const crc=bytes=>{
  let c=0xffffffff;
  for(const byte of bytes){
   c^=byte;
   for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;
  }
  return (c^0xffffffff)>>>0;
 };
 const chunk=(tag,data)=>{
  const t=Buffer.from(tag),size=Buffer.alloc(4),sum=Buffer.alloc(4);
  size.writeUInt32BE(data.length);sum.writeUInt32BE(crc(Buffer.concat([t,data])));
  return Buffer.concat([size,t,data,sum]);
 };
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width,0);ihdr.writeUInt32BE(height,4);
 ihdr[8]=8;ihdr[9]=6;
 depthPath=join(dir,'foreground-alpha.png');
 await writeFile(depthPath,Buffer.concat([
  Buffer.from([137,80,78,71,13,10,26,10]),
  chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))
 ]));
}
const voice=join(dir,'synthetic-narration.wav');
const music=join(dir,'synthetic-background.wav');
run('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i',
 'sine=frequency=190:sample_rate=22050:duration=6','-af','volume=0.45',
 '-ac','1','-c:a','pcm_s16le',voice]);
run('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i',
 'sine=frequency=440:sample_rate=22050:duration=6','-af','volume=0.22',
 '-ac','1','-c:a','pcm_s16le',music]);
const srtPath=join(dir,'narration.srt');
await writeFile(srtPath,
 '1\n00:00:00,200 --> 00:00:02,600\nПЕРВЫЙ КАДР — ДОКУМЕНТАЛЬНАЯ ИСТОРИЯ\n\n'+
 '2\n00:00:02,700 --> 00:00:04,400\nВТОРАЯ СЦЕНА МЕНЯЕТ РАКУРС\n\n'+
 '3\n00:00:04,500 --> 00:00:05,900\nФИНАЛЬНОЕ ПРЕДЛОЖЕНИЕ\n');
const playwrightPath=process.env.PLAYWRIGHT_MODULE;
if(!playwrightPath)throw Error('PLAYWRIGHT_MODULE is required');
const {chromium}=await import(pathToFileURL(playwrightPath).href);
const server=spawn('python3',['-m','http.server','18877','--directory',process.env.STUDIO_QA_STATIC_DIR||'free-start'],{
 cwd:process.cwd(),stdio:'ignore'
});
try{
 let alive=false;
 for(let i=0;i<40;i++){
  try{const r=await fetch('http://127.0.0.1:18877/index.html');if(r.ok){alive=true;break;}}
  catch{/* still starting */}
  await new Promise(res=>setTimeout(res,300));
 }
 if(!alive)throw Error('Static Studio server unavailable');
 const browser=await chromium.launch({headless:true,
  ...(process.env.STUDIO_CHROME_PATH?{executablePath:process.env.STUDIO_CHROME_PATH}:{}),args:[
  '--no-sandbox','--autoplay-policy=no-user-gesture-required',
  '--use-fake-device-for-media-stream','--disable-features=AudioServiceOutOfProcess'
 ]});
 try{
  const page=await browser.newPage({viewport:{width:428,height:900},
   acceptDownloads:true,permissions:[]});
  const errors=[];
  page.on('pageerror',e=>errors.push('JS '+e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push('CONSOLE '+m.text());});
  page.on('dialog',d=>d.accept());
  await page.goto('http://127.0.0.1:18877/index.html',{waitUntil:'load'});
  await page.locator('#images').setInputFiles(images);
  if(foreground){
   await page.locator('#image-order .depth-layer input').first().setInputFiles(depthPath);
  }
  await page.locator('#voice').setInputFiles(voice);
  if(sceneAudit){
   await page.locator('#audit-scenes').click();
   await page.waitForFunction(()=>
    (document.getElementById('audit-report')?.textContent||'').includes('Проверено 3 из 3'),
    null,{timeout:45000});
   const summary=await page.locator('#audit-report').innerText();
   if(!summary.includes('3 из 3'))throw Error('Local source-image audit incomplete: '+summary);
   await page.screenshot({path:join(dir,'image-audit-before-render.png'),fullPage:true});
  }
  await page.locator('#music').setInputFiles(music);
  await page.locator('#srt').setInputFiles(srtPath);
  await page.locator('#quality').selectOption(quality);
  await page.locator('#fps').selectOption(targetFPS);
  await page.locator('#rhythm').selectOption(mixed?'dynamic':'hook');
  if(mixed){
   const timingInputs=page.locator('#image-order .scene-time input');
   if(await timingInputs.count()!==3)throw Error('Missing per-scene timing controls.');
   await timingInputs.nth(0).fill('1.50');
   await timingInputs.nth(2).fill('1.50');
  }
  await page.locator('#transition').selectOption(mixed?'push':'dissolve');
  await page.locator('#caption-style').selectOption('kinetic');
  await page.locator('#motion').selectOption('cinematic');
  await page.locator('#duck').check();
  if(automaticMp4)await page.locator('#auto-mp4').check();
  if(storyboard){
   await page.locator('#hook-text').fill('СЕКРЕТ, КОТОРЫЙ НИКТО НЕ ОЖИДАЛ');
   const advanced=page.locator('#image-order .shot-controls').first();
   await advanced.locator('summary').click();
   await advanced.locator('input[type=range]').first().evaluate(el=>{
    el.value='85';el.dispatchEvent(new Event('input',{bubbles:true}));
   });
   await advanced.locator('select').selectOption('cut');
   await page.locator('#preview-build').click();
   await page.locator('#storyboard-scrub:not([disabled])').waitFor({timeout:35000});
   await page.locator('#storyboard-scrub').evaluate(el=>{
    el.value='1100';el.dispatchEvent(new Event('input',{bubbles:true}));
   });
   await page.waitForFunction(()=>
    (document.getElementById('storyboard-timestamp')?.textContent||'').includes('0:01'),
    null,{timeout:10000});
   if(await page.locator('#storyboard-audio').isHidden())
    throw Error('Preview soundtrack is missing');
   await page.locator('#storyboard-mirror').screenshot({
    path:join(dir,'storyboard-before-export.png')});
  }
  await page.screenshot({path:join(dir,'editor-before-render.png'),fullPage:true});
  if(director){
   await page.locator('#director-style').selectOption('modern');
   await page.locator('#auto-render').click();
   await page.waitForFunction(()=>
    (document.querySelector('#director-summary')?.textContent||'').includes('Алгоритмический монтажный план'),
    null,{timeout:25000});
  }else await page.locator('#render').click();
  // Capture a real Canvas frame from the app while the recorder is running.
  await page.waitForTimeout(1900);
  await page.locator('#canvas').screenshot({path:join(dir,'canvas-during-render.png')});
  try{
   await page.waitForFunction(()=>{
    const output=document.getElementById('output-section');
    const status=document.getElementById('status')?.textContent||'';
    return output?.hidden===false||status.startsWith('Не удалось собрать')||
     status.startsWith('Сборка отменена');
   },null,{timeout:80000});
  }catch(e){
   const message=await page.locator('#status').innerText();
   await page.screenshot({path:join(dir,'editor-render-failure.png'),fullPage:true});
   throw Error('Timed out waiting for mixed render. Studio status: '+message+
    '; Browser errors: '+errors.join(' | ').slice(0,500));
  }
  if(await page.locator('#output-section').isHidden()){
   const message=await page.locator('#status').innerText();
   await page.screenshot({path:join(dir,'editor-render-failure.png'),fullPage:true});
   throw Error('Studio render stopped without video: '+message+
    '; Browser errors: '+errors.join(' | ').slice(0,600));
  }
  if(automaticMp4){
   await page.waitForFunction(()=>{
    const status=document.getElementById('status')?.textContent||'';
    return status.startsWith('✓ MP4 готов без платного')||
     status.startsWith('Конвертация в MP4 не удалась')||
     status.startsWith('Исходник сохранён. Автоконвертация пропущена');
   },null,{timeout:220000});
   const state=await page.locator('#status').innerText();
   if(!state.startsWith('✓ MP4 готов без платного'))
    throw Error('One-click MP4 output failed: '+state);
  }
  const uiStatus=await page.locator('#status').innerText();
  const frameHealth=await page.locator('#frame-health').innerText();
  if(!/нарисовано/i.test(frameHealth))
   throw Error('The frame health indicator was not populated: '+frameHealth);
  const compatibilityWarning=await page.locator('#format-warning').innerText();
  const conversionVisible=await page.locator('#convert').isVisible();
  const preview=await page.locator('#output-preview').getAttribute('src');
  if(!preview?.startsWith('blob:'))throw Error('No playable video blob URL');
  const name=await page.locator('#download').getAttribute('download');
  if(!/\.(mp4|webm)$/.test(name||''))throw Error('No video download extension: '+name);
  const downloadWait=page.waitForEvent('download');
  await page.locator('#download').click();
  const download=await downloadWait;
  const file=join(dir,'actual-render.'+name.split('.').pop());
  await download.saveAs(file);
  const probe=JSON.parse(run('ffprobe',['-v','error',
   '-show_entries','format=duration,size:stream=index,codec_type,codec_name,width,height,nb_read_frames',
   '-count_frames','-of','json',file]));
  const video=probe.streams?.find(s=>s.codec_type==='video');
  const audio=probe.streams?.find(s=>s.codec_type==='audio');
  if(!video||!audio)throw Error('Video and audio streams both required');
  if(video.width!==Number(quality)||video.height!==Number(quality)*16/9)
   throw Error('Unexpected dimensions '+video.width+'x'+video.height);
  const frames=Number(video.nb_read_frames)||0;
  if(frames<55)throw Error('Too few frames for a 6s clip: '+frames);
  const encodedSourceFps=Number((frames/Number(probe.format.duration)).toFixed(2));
  console.log('REAL SOURCE VIDEO FPS '+JSON.stringify({
   encodedSourceFps,frames,duration:Number(probe.format.duration),
   requestedFPS:Number(targetFPS),frameHealth
  }));
  if(mixed&&!automaticMp4&&encodedSourceFps<25)
   throw Error('Real mixed-video encoding has excessive frame gaps: '+encodedSourceFps+
    ' FPS. Requesting 30fps MP4 does not restore missing motion.');
  if(mixed){
   const first=await page.locator('#image-order .scene-item').count();
   if(first!==3)throw Error('Mixed scene order was not preserved');
   const videoFile=images[1];
   if(!videoFile.endsWith('.mp4'))throw Error('Video fixture missing');
  }
  const isStandardMp4=name.endsWith('.mp4')&&video.codec_name==='h264'&&audio.codec_name==='aac';
  if(name.endsWith('.mp4')&&!isStandardMp4){
   if(!/ВНИМАНИЕ/.test(compatibilityWarning)||!conversionVisible)
    throw Error('Nonstandard MP4 codecs were presented as deliverable! '+compatibilityWarning);
   if(!/не для сдачи/.test(await page.locator('#download').innerText()))
    throw Error('Nonstandard MP4 download is not labeled as a draft.');
  }
  if(isStandardMp4&&conversionVisible)throw Error('Compliant MP4 should not require recoding.');
  const size=Number(probe.format?.size);
  if(size<20000)throw Error('File implausibly small: '+size);
  for(const [name,time] of [['frame-early.png','1.0'],['frame-middle.png','2.65'],['frame-middle-late.png','3.35'],['frame-late.png','5.1']]){
   run('ffmpeg',['-hide_banner','-loglevel','error','-y','-ss',time,
    '-i',file,'-frames:v','1','-update','1',join(dir,name)]);
  }
  if(mixed){
   const a=await readFile(join(dir,'frame-middle.png'));
   const b=await readFile(join(dir,'frame-middle-late.png'));
   if(createHash('sha256').update(a).digest('hex')===
      createHash('sha256').update(b).digest('hex'))
    throw Error('Moving video scene frames are identical — clip playback is broken');
  }
  let converted=null;
  if(process.env.STUDIO_QA_CONVERT==='1'){
   if(!isStandardMp4&&!conversionVisible)
    throw Error('Incompatible recording cannot be transcoded using site UI.');
   if(!isStandardMp4){
    await page.locator('#convert').click();
    await page.waitForFunction(()=>{
     const warning=document.querySelector('#format-warning')?.textContent||'';
     const status=document.querySelector('#status')?.textContent||'';
     const convert=document.querySelector('#convert');
     return ((convert?.hidden===true)&&warning.startsWith('MP4 перекодирован'))||
      status.startsWith('Конвертация в MP4 не удалась');
    },null,{timeout:220000});
    const state=await page.locator('#status').innerText();
    if(/Конвертация в MP4 не удалась/.test(state))
     throw Error('Real browser FFmpeg.wasm conversion failed: '+state);
    if(!(await page.locator('#convert').isHidden()))
     throw Error('Conversion did not finish in the UI.');
   }
   const convertedName=await page.locator('#download').getAttribute('download');
   if(!convertedName?.endsWith('.mp4'))throw Error('FFmpeg did not produce MP4 filename');
   const future=page.waitForEvent('download');
   await page.locator('#download').click();
   const completed=await future;
   const finalFile=join(dir,'actual-compatible-h264.mp4');
   await completed.saveAs(finalFile);
   const finalInfo=JSON.parse(run('ffprobe',['-v','error','-show_entries',
    'format=duration,size:stream=codec_type,codec_name,width,height,avg_frame_rate',
    '-of','json',finalFile]));
   const vv=finalInfo.streams?.find(x=>x.codec_type==='video');
   const aa=finalInfo.streams?.find(x=>x.codec_type==='audio');
   if(vv?.codec_name!=='h264'||aa?.codec_name!=='aac')
    throw Error('Browser transcoding produced wrong codecs: '+vv?.codec_name+' / '+aa?.codec_name);
   const [numerator,denominator]=(vv.avg_frame_rate||'0/1').split('/').map(Number);
   const actualFps=denominator?numerator/denominator:0;
   if(Math.abs(actualFps-Number(targetFPS))>0.4)
    throw Error('MP4 inflated or lost requested '+targetFPS+' FPS: '+actualFps);
   converted={video:vv.codec_name,audio:aa.codec_name,fps:actualFps,size:finalInfo.format.size,
    duration:finalInfo.format.duration};
   await page.screenshot({path:join(dir,'editor-after-conversion.png'),fullPage:true});
   console.log('ACTUAL BROWSER FFMPEG.WASM H264/AAC TRANSCODE '+JSON.stringify(converted));
  }
  await page.screenshot({path:join(dir,'editor-after-render.png'),fullPage:true});
  const summary={qa:'REAL_BROWSER_RENDER',source:'synthetic images and tones',
   seconds:probe.format?.duration||null,frames,bytes:size,encodedSourceFps,frameHealth,
   video:{codec:video.codec_name,width:video.width,height:video.height},
   audio:{codec:audio.codec_name},uiStatus,
   deliveryReady:isStandardMp4,compatibilityWarning,conversionVisible,converted,
   mixedVideoScene:mixed,requestedResolution:quality,requestedFPS:targetFPS,
   autoDirector:director,twoLayerForeground:foreground,
   storyboardPreview:storyboard,userHookTitle:storyboard,sceneAudit,automaticMp4,
   rhythmPreset:mixed?'dynamic':'hook',manualSceneSeconds:mixed?[1.5,null,1.5]:null,
   jsErrors:errors.slice(0,10),
   file: file.split('/').pop(),aestheticGrade:'NOT_VERIFIED'};
  await writeFile(join(dir,'qa.json'),JSON.stringify(summary,null,2)+'\n');
  console.log('ACTUAL STUDIO BROWSER VIDEO RENDER '+JSON.stringify(summary));
  if(errors.length)throw Error('Browser errors: '+errors.join(' | ').slice(0,500));
 }finally{await browser.close();}
}finally{server.kill('SIGTERM');}
