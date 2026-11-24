// Render Motion V10 with local scene-synchronised SFX, frame QA, voice and video MP4.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile,stat} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'/tmp/motion-v4-deps/node_modules/playwright-core');
const target=resolve('motion-v10-artifacts');await mkdir(target,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',
 args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader']});
const page=await browser.newPage({viewport:{width:1120,height:950},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(pathToFileURL(resolve('motion-lab.html')).href,{waitUntil:'load',timeout:30000});
 await page.waitForFunction(()=>window.MotionEngine&&window.MotionDirector,{timeout:15000});
 const script='В старом архиве исследователь нашёл секретное письмо. Он прочитал записку и задумался. Затем позвонил своему другу. Два друга встретились в кафе и пожали руки. Внезапно за ними началась погоня. Наконец они раскрыли главную тайну.';
 const duration=12;
 const planning=await page.evaluate(({script,duration})=>{
  const canvas=document.createElement('canvas');canvas.id='motion-v4-qa-canvas';canvas.width=720;canvas.height=1280;
  canvas.style.cssText='display:block;width:360px;height:640px;position:absolute;left:600px;top:90px;z-index:50;';
  document.body.append(canvas);
  const engine=new window.MotionEngine(canvas);engine.setResolution(720,1280);
  const plan=window.MotionDirector.create(script,duration);
  if(!window.MotionDirector.validate(plan))throw Error('Invalid scene plan');
  const words=script.trim().split(/\s+/),captions=[];
  for(let i=0;i<4;i++){captions.push({start:i*3,end:(i+1)*3,text:words.slice(Math.floor(i*words.length/4),Math.floor((i+1)*words.length/4)).join(' ').toUpperCase()});}
  engine.setOptions({duration,style:'amber',plan,captions});
  window.__motionV4QA={canvas,engine,plan,duration};
  return {directorVersion:window.MotionDirector.version,modes:plan.scenes.map(s=>s.mode),looks:[...new Set(plan.scenes.map(s=>s.variant))],locations:[...new Set(plan.scenes.map(s=>s.location))]};
 },{script,duration});
 assert.ok(planning.directorVersion>=9,'Director must support V9 scene contract');assert.ok(planning.modes.length>=6);
 assert.deepEqual(planning.modes.slice(0,2),['evidence','letter'],'Discovery and reading must be different scenes');
 assert.ok(planning.locations.includes('archive'),'Archive missing from historical plot');
 assert.ok(planning.locations.includes('cafe'),'Cafe missing from character interaction');
 assert.ok(planning.locations.includes('alley'),'Alley missing from chase sequence');
 assert.ok(planning.modes.includes('phone')&&planning.modes.includes('dialogue')&&planning.modes.includes('chase'),'Major plot beats missing');
 // Verify the V8 demonstration is available to customers without entering a script.
 await page.locator('#demo-v8').click();
 const demoScript=await page.locator('#script').inputValue();
 assert.match(demoScript,/передал.+конверт/i,'V8 demo button must load the prop-transfer story');
 const demoPlan=await page.evaluate(text=>window.MotionDirector.create(text,15),demoScript);
 assert.ok(demoPlan.scenes.some(x=>x.pose==='handoff'&&x.mode==='dialogue'),
  'The one-click V8 demo must actually produce a two-person exchange shot');
 // V9: compare the real browser output on both sides of an edit boundary.
 // A dissolve at the start of a shot must preserve the outgoing image more than a hard cut.
 const transitionQA=await page.evaluate(()=>{
  const {engine,plan,duration}=window.__motionV4QA;
  const s=plan.scenes.find((x,i)=>i>0&&x.transition!=='cut');
  if(!s)throw Error('No timeline transition');
  const sample=t=>{
   engine.draw(t);
   const c=engine.c,raw=c.getImageData(0,0,engine.canvas.width,engine.canvas.height).data;
   // Exclude subtitles (lower 15%) to compare picture continuity, not text timing.
   const out=[];
   for(let y=140;y<Math.floor(engine.canvas.height*.75);y+=36){
    for(let x=60;x<engine.canvas.width-60;x+=36){
     const n=(y*engine.canvas.width+x)*4;out.push(raw[n],raw[n+1],raw[n+2]);
    }
   }
   return out;
  };
  const difference=(a,b)=>{
   let d=0;for(let i=0;i<a.length;i++)d+=Math.abs(a[i]-b[i]);
   return d/a.length;
  };
  engine.setOptions({transitionStyle:'dissolve'});
  const outgoing=sample(s.start-.02),early=sample(s.start+.012),middle=sample(s.start+.12),late=sample(s.start+.36);
  engine.setOptions({transitionStyle:'cut'});
  const hardCut=sample(s.start+.012);
  engine.setOptions({transitionStyle:'auto'});
  return {
   at:s.start,transition:s.transition,previousToEarly:difference(outgoing,early),
   previousToHardCut:difference(outgoing,hardCut),
   previousToLate:difference(outgoing,late),
   earlyToMid:difference(early,middle),midToLate:difference(middle,late)
  };
 });
 assert.ok(transitionQA.previousToHardCut>3,'Edit boundary must visibly change its image');
 assert.ok(transitionQA.previousToEarly<transitionQA.previousToHardCut*.83,
  'Dissolve should preserve outgoing picture better than an instant cut');
 assert.ok(transitionQA.previousToLate>transitionQA.previousToEarly*1.55,
  'Transition must reveal a visibly different shot after 300ms');
 // V10: verify the cue planner and synth through an actual OfflineAudioContext.
 const soundQA=await page.evaluate(async()=>{
  const sound=window.MotionSoundscape;
  if(sound?.version!==10)throw Error('Soundscape module not loaded');
  const plan=window.__motionV4QA.plan;
  const cues=sound.events(plan,12);
  const present=[...new Set(cues.map(x=>x.type))];
  if(!present.includes('paper')||!present.includes('ring')||!present.includes('footstep')||!present.includes('impact'))
   throw Error('Storyboard lost essential sound events: '+present.join(','));
  const sr=16000;
  const ac=new OfflineAudioContext(1,sr*12,sr);
  const result=sound.schedule(ac,ac.destination,cues,.01,{level:'cinematic',voiceOn:false});
  const rendered=await ac.startRendering(),data=rendered.getChannelData(0);
  let peak=0,energy=0;for(let i=0;i<data.length;i++){
   const value=Math.abs(data[i]);peak=Math.max(peak,value);energy+=value*value;
  }
  const mute=new OfflineAudioContext(1,sr*12,sr);
  const off=sound.schedule(mute,mute.destination,cues,.01,{level:'off'});
  const muted=await mute.startRendering();
  let peakMuted=0;for(let i=0;i<muted.length;i+=11)peakMuted=Math.max(peakMuted,Math.abs(muted.getChannelData(0)[i]));
  return {total:cues.length,types:present,scheduled:result.scheduled,rms:Math.sqrt(energy/data.length),peak,peakMuted,offScheduled:off.scheduled};
 });
 assert.ok(soundQA.total>=5,'At least five distinct cues are expected');
 assert.equal(soundQA.scheduled,soundQA.total);
 assert.ok(soundQA.rms>.00004&&soundQA.peak>.001,'Original sound effects render silence');
 assert.ok(soundQA.peak<.98,'Original sound effects risk clipping');
 assert.equal(soundQA.offScheduled,0);assert.equal(soundQA.peakMuted,0,'Disabled effects must be silent');
 // Upload a locally synthesized 7s WAV through the actual site UI and verify browser lip-analysis.
 const samples=7*16000,pcm=Buffer.alloc(44+samples*2);
 pcm.write('RIFF',0);pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVEfmt ',8);
 pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);
 pcm.writeUInt32LE(16000,24);pcm.writeUInt32LE(32000,28);
 pcm.writeUInt16LE(2,32);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(samples*2,40);
 for(let k=0;k<samples;k++){
  const t=k/16000,level=t>.65&&t<2.6||t>3.1&&t<6.4?.25:0;
  pcm.writeInt16LE(Math.round(Math.sin(t*2*Math.PI*185)*level*32760),44+k*2);
 }
 await page.locator('#voice').setInputFiles({name:'narration-test.wav',mimeType:'audio/wav',buffer:pcm});
 await page.waitForFunction(()=>document.querySelector('#status')?.textContent?.includes('движение рта по громкости готово'),{timeout:15000});
 const voiceCheck=await page.locator('#status').textContent();
 assert.match(voiceCheck,/движение рта по громкости готово/,'Voice envelope analysis must run');
 // Run the actual site's Create Video button using the uploaded 7s voice test.
 // This covers the UI's real-time recorder, its speech-envelope renderer and audio mux.
 const interactionStory='Два друга встретились в кафе. Курьер передал второму секретный конверт. Они вместе раскрыли важную тайну.';
 const interaction=await page.evaluate(story=>{
  const plan=window.MotionDirector.create(story,7);
  return {valid:window.MotionDirector.validate(plan),scenes:plan.scenes.map(s=>({pose:s.pose,mode:s.mode,location:s.location,shot:s.shot}))};
 },interactionStory);
 assert.ok(interaction.valid,'V8 handoff script must produce a valid scene plan');
 assert.ok(interaction.scenes.some(x=>x.pose==='handoff'&&x.mode==='dialogue'),'Actual UI export script must contain two-person handoff');
 await page.locator('#script').fill(interactionStory);
 await page.locator('#hero').selectOption('7');
 await page.locator('#cuts').selectOption('dissolve');
 await page.locator('#apply').click();
 assert.match(await page.locator('#director-plan').textContent(),/Главный герой: 08/,
  'Selected V8 actor must be retained in the production scene plan');
 // Check that the actual customer preflight samples frames before exporting.
 await page.locator('#sfx').selectOption('cinematic');
 await page.locator('#qaCheck').click();
 const qualityQA=await page.evaluate(()=>window.__motionLastQA&&{
  ok:window.__motionLastQA.ok,checkedFrames:window.__motionLastQA.checkedFrames,
  errors:window.__motionLastQA.errors,warnings:window.__motionLastQA.warnings
 });
 assert.ok(qualityQA?.ok,'Pre-export frame report failed: '+JSON.stringify({
 qualityQA,errors,status:await page.locator('#status').textContent(),
 report:await page.locator('#qaReport').textContent(),loaded:await page.evaluate(()=>({
  quality:!!window.MotionQuality,sound:!!window.MotionSoundscape,plan:!!window.MotionDirector
 }))
 }));
 assert.ok(qualityQA.checkedFrames>=6,'Quality gate must sample actual storyboard frames');
 assert.match(await page.locator('#qaReport').textContent(),/контрольных кадров/);
 await page.locator('#quality').selectOption('720');
 await page.locator('#export').click();
 await page.waitForFunction(()=>{
  const st=document.querySelector('#status')?.textContent||'';
  return st.startsWith('Ошибка экспорта:')||
   ((st.includes('Видео записано:')||st.includes('MP4 создан прямо в браузере'))&&
    !!document.querySelector('#result a[href^="blob:"]'));
 },null,{timeout:90000});
 const exportedStatus=await page.locator('#status').textContent();
 assert.ok(!exportedStatus.startsWith('Ошибка'),exportedStatus);
 const fromSite=await page.evaluate(async()=>{
  const anchor=document.querySelector('#result a[href^="blob:"]');
  const blob=await fetch(anchor.href).then(x=>x.blob());
  const base64=await new Promise((resolve,reject)=>{
   const reader=new FileReader();reader.onerror=reject;
   reader.onload=()=>resolve(String(reader.result).slice(String(reader.result).lastIndexOf(',')+1));
   reader.readAsDataURL(blob);
  });
  return {type:blob.type,bytes:blob.size,base64};
 });
 assert.ok(fromSite.bytes>50000,'Browser UI exported an empty file');
 const outputIsMp4=fromSite.type.startsWith('video/mp4');
 const siteSource=join(target,outputIsMp4?'motion-v5-site.mp4':'motion-v5-site.webm');
 const siteMp4=join(target,'motion-v5-site-final.mp4');
 const siteBytes=Buffer.from(fromSite.base64,'base64');
 await writeFile(siteSource,siteBytes);
 if(outputIsMp4)await writeFile(siteMp4,siteBytes);
 else execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',siteSource,
  '-map','0:v:0','-map','0:a:0?','-vf','fps=30,format=yuv420p',
  '-c:v','libx264','-preset','veryfast','-crf','24','-c:a','aac','-b:a','128k',
  '-movflags','+faststart',siteMp4],{timeout:120000,stdio:'pipe'});
 const siteProbe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries',
  'stream=codec_type,width,height','-show_entries','format=duration',
  '-of','json',siteMp4],{encoding:'utf8'}));
 assert.ok(siteProbe.streams.some(x=>x.codec_type==='audio'),'Site audio track missing');
 assert.ok(Number(siteProbe.format.duration)>=6,'Site video truncated');
 assert.ok(siteProbe.streams.some(x=>x.codec_type==='video'&&x.width===720&&x.height===1280),'Site output is not 720p');

 // Collect transition pictures at the precise edit boundary for visual auditing.
 const transitionFrames=[];
 for(const offset of [-.04,.01,.09,.18,.32]){
  const png=await page.evaluate(({seconds,offset})=>{
   const qa=window.__motionV4QA;
   const target=qa.plan.scenes.find((x,i)=>i>0&&x.transition!=='cut');
   qa.engine.setOptions({transitionStyle:'dissolve'});
   qa.engine.draw(target.start+offset);
   qa.engine.setOptions({transitionStyle:'auto'});
   return qa.canvas.toDataURL('image/png').split(',').pop();
  },{seconds:12,offset});
  const bytes=Buffer.from(png,'base64'),name='transition-'+String(offset).replace('-','minus').replace('.','_')+'.png';
  await writeFile(join(target,name),bytes);
  transitionFrames.push({offset,name,hash:createHash('sha256').update(bytes).digest('hex').slice(0,14)});
 }
 assert.ok(new Set(transitionFrames.map(x=>x.hash)).size>=4,'V9 transition frames repeated');
 // V8 interaction contact sheet samples the complete actor-to-actor choreography.
 const handoffFrames=[];
 for(const sample of [0.06,0.20,0.35,0.50,0.65,0.82,0.96]){
  const png=await page.evaluate(({story,sample})=>{
   const canvas=document.createElement('canvas');canvas.width=720;canvas.height=1280;
   const engine=new window.MotionEngine(canvas);engine.setResolution(720,1280);
   const plan=window.MotionDirector.create(story,7);
   if(!window.MotionDirector.validate(plan))throw Error('Invalid V8 dialogue plan');
   for(const shot of plan.scenes){shot.variant=7;shot.secondaryVariant=2}
   engine.setOptions({duration:7,style:'amber',plan,captions:[]});
   const scene=plan.scenes.find(s=>s.pose==='handoff');
   if(!scene)throw Error('No object exchange shot');
   engine.draw(scene.start+(scene.end-scene.start)*sample);
   return canvas.toDataURL('image/png').split(',').pop();
  },{story:interactionStory,sample});
  const data=Buffer.from(png,'base64');
  const filename='handoff-'+String(sample).replace('.','_')+'.png';
  assert.ok(data.byteLength>12000,'Blank V8 choreography frame');
  await writeFile(join(target,filename),data);
  handoffFrames.push({sample,filename,hash:createHash('sha256').update(data).digest('hex').slice(0,16)});
 }
 assert.ok(new Set(handoffFrames.map(x=>x.hash)).size>=6,'V8 handoff choreography is too static');
 // V7: render eight original character portraits in an identical light rig.
 // Also sample distinct gestures to catch frozen or clipped motion in exported assets.
 const actorFrames=[];
 for(let variant=0;variant<8;variant++){
  const png=await page.evaluate(variant=>{
   const canvas=document.createElement('canvas');canvas.width=432;canvas.height=768;
   const c=canvas.getContext('2d',{alpha:false}),engine=new window.MotionEngine(canvas);
   const g=c.createLinearGradient(0,0,432,768);
   g.addColorStop(0,'#10253d');g.addColorStop(1,'#3c2e48');c.fillStyle=g;c.fillRect(0,0,432,768);
   c.fillStyle='#223344';c.fillRect(0,590,432,178);
   const light=c.createRadialGradient(216,340,30,216,350,280);
   light.addColorStop(0,'#ffd9af55');light.addColorStop(1,'#ffd9af00');
   c.fillStyle=light;c.fillRect(0,0,432,768);
   const poses=['gesture','wave','think','read','phone','point','celebrate','gesture'];
   const pose=poses[variant],emotion=['speak','happy','focus','focus','surprise','focus','happy','speak'][variant];
   engine.human(1.5,{x:216,y:439,scale:1.32,variant,pose,emotion,
     P:{accent:'#fbbf81',secondary:'#72cfd9'}});
   const profile=engine.characterProfile(variant);
   c.fillStyle='#f6e6cc';c.font='bold 22px sans-serif';c.fillText('ПЕРСОНАЖ '+(variant+1),31,100);
   c.font='16px sans-serif';c.fillText(profile.jacket+' / '+profile.detail+' / '+pose,31,125);
   return canvas.toDataURL('image/png').split(',').pop();
  },variant);
  const bytes=Buffer.from(png,'base64'),file='actor-'+variant+'.png';
  assert.ok(bytes.byteLength>9000,'Actor render unexpectedly small: '+variant);
  await writeFile(join(target,file),bytes);
  actorFrames.push({variant,file,hash:createHash('sha256').update(bytes).digest('hex').slice(0,16)});
 }
 assert.equal(new Set(actorFrames.map(x=>x.hash)).size,8,'V7 identities do not look distinct');
 const motionFrames=[];
 for(const [pose,time] of [['wave',.7],['wave',1.05],['run',1.3],['run',1.55]]){
  const png=await page.evaluate(({pose,time})=>{
   const canvas=document.createElement('canvas');canvas.width=432;canvas.height=768;
   const c=canvas.getContext('2d'),engine=new window.MotionEngine(canvas);
   c.fillStyle='#1b2839';c.fillRect(0,0,432,768);
   engine.human(time,{x:216,y:435,scale:1.20,variant:6,pose,emotion:'happy',
     walk:time*2.7,P:{accent:'#fbbf81',secondary:'#72cfd9'}});
   return canvas.toDataURL('image/png').split(',').pop();
  },{pose,time});
  const bytes=Buffer.from(png,'base64'),file='motion-'+pose+'-'+String(time).replace('.','_')+'.png';
  await writeFile(join(target,file),bytes);motionFrames.push({pose,time,file,hash:createHash('sha256').update(bytes).digest('hex').slice(0,16)});
 }
 assert.notEqual(motionFrames[0].hash,motionFrames[1].hash,'Wave animation is static');
 assert.notEqual(motionFrames[2].hash,motionFrames[3].hash,'Run animation is static');
 // Record eight real browser-rendered environment shots to catch blank sets and duplicates.
 const setFrames=[];
 for(const location of ['archive','cafe','workshop','office','home','alley','station','park']){
  const image=await page.evaluate(location=>{
   const canvas=document.createElement('canvas');canvas.width=432;canvas.height=768;
   const engine=new window.MotionEngine(canvas);
   const plan={version:3,duration:6,seed:101,theme:'people',scenes:[
    {index:0,mode:'portrait',start:0,end:3,location,shot:'medium',camera:'push',
     pose:'gesture',emotion:'focus',variant:5,secondaryVariant:1,title:'СЦЕНА',text:'Декорация'},
    {index:1,mode:'reveal',start:3,end:6,location,shot:'hero',camera:'pull',
     pose:'gesture',emotion:'happy',variant:5,secondaryVariant:1,title:'ИТОГ',text:'Итог'}
   ]};
   if(!window.MotionDirector.validate(plan))throw Error('V6 environment sample invalid');
   engine.setOptions({duration:6,style:'amber',plan,captions:[]});
   engine.draw(1.4);
   return canvas.toDataURL('image/png').slice(canvas.toDataURL('image/png').indexOf(',')+1);
  },location);
  const buf=Buffer.from(image,'base64'),file='set-'+location+'.png';
  assert.ok(buf.byteLength>4500,'Empty environment '+location);
  await writeFile(join(target,file),buf);
  setFrames.push({file,location,hash:createHash('sha256').update(buf).digest('hex').slice(0,14)});
 }
 assert.equal(new Set(setFrames.map(x=>x.hash)).size,8,'Environment previews should be visually different');
 const snapshots=[];
 for(const t of [0.8,2.5,4.5,6.5,8.5,10.5]){
  const data=await page.evaluate(t=>{const q=window.__motionV4QA;q.engine.draw(t);return q.canvas.toDataURL('image/png').split(',')[1]},t);
  const buf=Buffer.from(data,'base64');const name='frame-'+String(t).replace('.','_')+'.png';
  await writeFile(join(target,name),buf);snapshots.push({name,hash:createHash('sha256').update(buf).digest('hex').slice(0,12)});
 }
 assert.ok(new Set(snapshots.map(x=>x.hash)).size>=5,'Too many identical scene frames');
 const result=await page.evaluate(async()=>{
  const {canvas,engine,duration}=window.__motionV4QA;
  if(!canvas.captureStream||!window.MediaRecorder)throw Error('No browser MediaRecorder');
  const type=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(x=>MediaRecorder.isTypeSupported(x));
  if(!type)throw Error('Unsupported MediaRecorder formats');
  const audio=new AudioContext();await audio.resume();
  const destination=audio.createMediaStreamDestination();
  const osc=audio.createOscillator(),vol=audio.createGain();osc.frequency.value=165;osc.type='sine';vol.gain.value=.018;osc.connect(vol).connect(destination);
  const movie=canvas.captureStream(30);
  const stream=new MediaStream([...movie.getVideoTracks(),...destination.stream.getAudioTracks()]);
  const chunks=[],recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:3400000,audioBitsPerSecond:96000});
  const done=new Promise((resolve,reject)=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    recorder.onerror=()=>reject(Error('MediaRecorder failed'));recorder.onstop=()=>resolve(new Blob(chunks,{type}));});
  recorder.start(250);osc.start();
  const start=performance.now();
  await new Promise(resolve=>{
   function frame(now){const sec=Math.min(duration,(now-start)/1000);
    engine.draw(sec);if(sec>=duration)resolve();else requestAnimationFrame(frame);
   }requestAnimationFrame(frame);
  });
  recorder.stop();osc.stop();const webm=await done;await audio.close();
  const b64=await new Promise((resolve,reject)=>{
   const reader=new FileReader();reader.onerror=reject;reader.onload=()=>resolve(String(reader.result).slice(String(reader.result).lastIndexOf(',')+1));reader.readAsDataURL(webm);
  });
  return {base64:b64,bytes:webm.size,type};
 });
 assert.ok(result.bytes>10000,'Recorded WebM is unexpectedly small');
 const webm=join(target,'motion-v4.webm'),mp4=join(target,'motion-v4.mp4');
 const decoded=Buffer.from(result.base64,'base64');
 assert.ok(decoded.length>10000,'Browser video bytes missing');
 assert.equal(decoded.subarray(0,4).toString('hex'),'1a45dfa3','WebM EBML signature mismatch');
 await writeFile(webm,decoded);
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',webm,
  '-map','0:v:0','-map','0:a:0?','-vf','fps=30,format=yuv420p',
  '-c:v','libx264','-preset','veryfast','-crf','24','-c:a','aac','-b:a','128k',
  '-movflags','+faststart',mp4],{timeout:120000,stdio:'pipe'});
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,width,height,r_frame_rate','-show_entries','format=duration','-of','json',mp4],{encoding:'utf8'}));
 const video=probe.streams.find(s=>s.codec_type==='video'),sound=probe.streams.find(s=>s.codec_type==='audio');
 assert.equal(video.width,720);assert.equal(video.height,1280);
 assert.ok(sound,'Audio track missing');assert.ok(Number(probe.format.duration)>=11);
 assert.deepEqual(errors,[]);
 const report={...planning,duration,soundQA,qualityQA,transitionQA,transitionFrames,interaction,handoffFrames,actorFrames,motionFrames,setFrames,voiceCheck,siteExport:{status:exportedStatus,bytes:fromSite.bytes,codec:fromSite.type,duration:siteProbe.format.duration,mp4Bytes:(await stat(siteMp4)).size},webmBytes:result.bytes,mp4Bytes:(await stat(mp4)).size,probe,snapshots,errors};
 await writeFile(join(target,'qa.json'),JSON.stringify(report,null,2));
 console.log('MOTION V10 BROWSER QA PASS: '+JSON.stringify({modes:planning.modes,mp4Bytes:report.mp4Bytes,duration:probe.format.duration,snapshotCount:snapshots.length}));
}finally{await browser.close()}
