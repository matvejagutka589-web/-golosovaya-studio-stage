// Motion V13: real Chromium depth, action and parallax, absolutely no audio or TTS.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
const {chromium}=require('/tmp/motion-v12-deps/node_modules/playwright-core');
const out=resolve('motion-v12-visual-preview');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',
 args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader']});
const errors=[],stories=[
 ['archive','В архиве обнаружили тайное письмо. Исследователь раскрыл конверт и прочитал записку. Затем нашёл другую улику. В конце ему открылась разгадка.'],
 ['friends','Два друга встретились в кафе. Они обсудили новости. Затем друг пожал руку другу. Они улыбнулись и пришли к решению.'],
 ['chase','В тёмном переулке началась погоня. Герой убежал от преследователей. Он позвонил другу. В финале загадка раскрылась.'],
 ['technology','В мастерской программист открыл компьютер. Он изучил данные и отправил сообщение. Затем показал важные результаты. В конце всё получилось.']
];
try{
 const page=await browser.newPage({viewport:{width:980,height:920}});
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(pathToFileURL(resolve('motion-lab.html')).href,{waitUntil:'load',timeout:25000});
 await page.waitForFunction(()=>window.MotionEngine&&window.MotionDirector,{timeout:12000});
 // Verify the public V14 example really activates three expressive actions.
 await page.locator('#demo-v14').click();
 const scripted=await page.evaluate(()=>{
  const script=document.getElementById('script').value;
  const d=window.MotionDirector.create(script,18);
  if(!window.MotionDirector.validate(d))throw Error('Invalid V14 demo story');
  return {poses:d.scenes.map(x=>x.pose),modes:d.scenes.map(x=>x.mode)};
 });
 for(const pose of ['nod','recoil','listen']){
  assert.ok(scripted.poses.includes(pose),'Public V14 demo did not contain '+pose);
 }
 const frames=[];
 for(const [key,story] of stories){
  const planned=await page.evaluate(story=>{
   const plan=window.MotionDirector.create(story,18);
   if(!window.MotionDirector.validate(plan))throw Error('Invalid plan');
   const c=document.createElement('canvas');c.width=432;c.height=768;
   const engine=new window.MotionEngine(c);
   engine.setOptions({plan,duration:18,style:'amber',captions:[],transitionStyle:'cut',showSceneLabels:false});
   window.__v12={c,engine,plan};
   return {modes:plan.scenes.map(s=>s.mode),horizontal:plan.scenes.map(s=>s.composition.horizontal),
    shots:plan.scenes.map(s=>s.shot)};
  },story);
  assert.ok(planned.horizontal.every(x=>Math.abs(x)<=24));
  for(let i=0;i<Math.min(4,planned.modes.length);i++){
   const {image,brightness,variance}=await page.evaluate(i=>{
    const v=window.__v12,scene=v.plan.scenes[i];
    const t=scene.start+(scene.end-scene.start)*.54;
    v.engine.draw(t);
    const pixels=v.c.getContext('2d').getImageData(0,0,432,768).data;
    let a=0,b=0,n=0;
    for(let y=50;y<650;y+=9)for(let x=20;x<410;x+=9){
     const idx=(y*432+x)*4,lum=.2126*pixels[idx]+.7152*pixels[idx+1]+.0722*pixels[idx+2];
     a+=lum;b+=lum*lum;n++;
    }
    return {image:v.c.toDataURL('image/png').split(',').pop(),brightness:a/n,variance:b/n-(a/n)**2};
   },i);
   assert.ok(brightness>7&&variance>100,key+' scene '+i+' is blank or featureless');
   const bytes=Buffer.from(image,'base64'),name=key+'-scene-'+(i+1)+'.png';
   await writeFile(join(out,name),bytes);
   frames.push({name,key,mode:planned.modes[i],shot:planned.shots[i],brightness:Number(brightness.toFixed(1)),
    variance:Number(variance.toFixed(1)),hash:createHash('sha256').update(bytes).digest('hex').slice(0,14)});
  }
 }
 assert.ok(new Set(frames.map(x=>x.hash)).size>=12,'Storyboard repeated too many pictures');
 // Visual-only depth test: foreground changes the picture, while scene story and actors stay unchanged.
 const depthComparisons=[];
 for(const [key,story] of stories){
  const check=await page.evaluate(story=>{
   const canvas=document.createElement('canvas');canvas.width=432;canvas.height=768;
   const engine=new window.MotionEngine(canvas);
   const plan=window.MotionDirector.create(story,18);
   engine.setOptions({plan,duration:18,style:'amber',captions:[],transitionStyle:'cut',showSceneLabels:false,depthMotion:true});
   const item=plan.scenes.find(x=>['archive','alley','station','park','cafe','workshop','office','home'].includes(x.location));
   const t=item.start+(item.end-item.start)*.61;
   engine.draw(t);
   const withDepth=canvas.getContext('2d').getImageData(0,0,432,768).data.slice();
   engine.setOptions({depthMotion:false});engine.draw(t);
   const withoutDepth=canvas.getContext('2d').getImageData(0,0,432,768).data;
   let amount=0,n=0;
   for(let y=110;y<590;y+=7){
    for(let x=2;x<432;x+=7){
     // Near layers should chiefly affect edges, not faces or caption region.
     if(x>105&&x<325)continue;
     const i=(y*432+x)*4;
     for(let k=0;k<3;k++){amount+=Math.abs(withDepth[i+k]-withoutDepth[i+k]);n++;}
    }
   }
   return {location:item.location,depthDelta:amount/Math.max(1,n)};
  },story);
  assert.ok(check.depthDelta>1.5,key+' parallax not visible');
  depthComparisons.push({key,...check,depthDelta:Number(check.depthDelta.toFixed(3))});
 }

 // V14: actual portraits and reaction stages, not mocked character flags.
 const actingCases=[
  {key:'happy',emotion:'happy',pose:'wave',variant:0},
  {key:'sad',emotion:'sad',pose:'think',variant:1},
  {key:'startled',emotion:'surprise',pose:'recoil',variant:2},
  {key:'angry',emotion:'angry',pose:'point',variant:3},
  {key:'listening',emotion:'focus',pose:'listen',variant:4},
  {key:'agreement',emotion:'happy',pose:'nod',variant:5}
 ];
 const actingFrames=[];
 for(const actor of actingCases){
  for(const [stage,phase,at] of [['enter',.07,.68],['reaction',.52,1.43]]){
   const data=await page.evaluate(({actor,phase,at})=>{
    const canvas=document.createElement('canvas');canvas.width=432;canvas.height=768;
    const c=canvas.getContext('2d'),engine=new window.MotionEngine(canvas);
    const backdrop=c.createLinearGradient(0,0,432,768);
    backdrop.addColorStop(0,'#17223b');backdrop.addColorStop(1,'#39415a');
    c.fillStyle=backdrop;c.fillRect(0,0,432,768);
    c.fillStyle='#1b2639';c.fillRect(0,625,432,143);
    engine.human(at,{
     x:216,y:440,scale:1.40,variant:actor.variant,pose:actor.pose,emotion:actor.emotion,
     actionStrength:phase<.1?.12:1,actionPhase:phase,gazeX:actor.pose==='listen'?.8:0,
     P:{accent:'#e8b77f',secondary:'#8acac5'}
    });
    const pixels=c.getImageData(0,0,432,768).data;
    let mean=0,n=0;
    for(let y=235;y<610;y+=9)for(let x=75;x<355;x+=9){
     const k=(y*432+x)*4;mean+=.2126*pixels[k]+.7152*pixels[k+1]+.0722*pixels[k+2];n++;
    }
    return {b64:canvas.toDataURL('image/png').split(',').pop(),brightness:mean/n};
   },{actor,phase,at});
   const bytes=Buffer.from(data.b64,'base64');
   assert.ok(bytes.byteLength>6500&&data.brightness>15,'Character pose did not render: '+actor.key);
   const name='v14-actor-'+actor.key+'-'+stage+'.png';
   await writeFile(join(out,name),bytes);
   actingFrames.push({name,key:actor.key,stage,
    hash:createHash('sha256').update(bytes).digest('hex').slice(0,14),brightness:Number(data.brightness.toFixed(1))});
  }
 }
 for(const actor of actingCases){
  const pair=actingFrames.filter(x=>x.key===actor.key);
  assert.equal(pair.length,2);
  assert.notEqual(pair[0].hash,pair[1].hash,'Reaction movement is visually frozen: '+actor.key);
 }
 assert.equal(new Set(actingFrames.map(x=>x.hash)).size,actingFrames.length,'Multiple acting examples are identical');
 const difference=await page.evaluate(()=>{
  const {c,engine,plan}=window.__v12;
  const selected=plan.scenes.find(x=>Math.abs(x.composition.horizontal)>=10);
  if(!selected)throw Error('No asymmetric composition');
  const t=(selected.start+selected.end)/2;
  engine.draw(t);const refined=c.getContext('2d').getImageData(0,0,432,768).data.slice();
  const old=selected.composition;selected.composition={horizontal:0,vertical:0,tilt:0,zoom:1,hook:false};
  engine.draw(t);const neutral=c.getContext('2d').getImageData(0,0,432,768).data;
  selected.composition=old;
  let delta=0,n=0;
  for(let y=90;y<600;y+=12)for(let x=35;x<400;x+=12){
   const k=(y*432+x)*4;delta+=Math.abs(refined[k]-neutral[k])+Math.abs(refined[k+1]-neutral[k+1])+
    Math.abs(refined[k+2]-neutral[k+2]);n+=3;
  }
  return delta/Math.max(1,n);
 });
 assert.ok(difference>2,'Composition metadata does not change rendered pixels');
 // V13 produces a deterministic silent film at precisely 24 FPS.
 // GitHub headless Chrome throttles captureStream / MediaRecorder, so each timeline
 // frame is painted directly into a 720p Canvas and encoded by free FFmpeg.
 const duration=8,fps=24,frameTotal=duration*fps,frameDir=resolve('/tmp/motion-v13-frames');
 await mkdir(frameDir,{recursive:true});
 const silent=await page.evaluate(duration=>{
  const canvas=document.createElement('canvas');canvas.width=720;canvas.height=1280;
  const engine=new window.MotionEngine(canvas);engine.setResolution(720,1280);
  const story='В старом архиве нашли секретное письмо. Исследователь прочитал документ. Затем началась погоня в переулке. Развязка удивила всех.';
  const plan=window.MotionDirector.create(story,duration);
  if(!window.MotionDirector.validate(plan))throw Error('Silent film storyboard invalid');
  engine.setOptions({plan,duration,style:'amber',captions:[],transitionStyle:'auto',depthMotion:true,showSceneLabels:false});
  window.__v13film={canvas,engine,plan};
  return {modes:plan.scenes.map(s=>s.mode),duration};
 },duration);
 for(let first=0;first<frameTotal;first+=12){
  const base64Frames=await page.evaluate(({first,count,fps})=>{
   const {canvas,engine}=window.__v13film,output=[];
   for(let k=first;k<first+count;k++){
    engine.draw(k/fps);
    output.push(canvas.toDataURL('image/jpeg',.82).split(',').pop());
   }
   return output;
  },{first,count:Math.min(12,frameTotal-first),fps});
  for(let i=0;i<base64Frames.length;i++){
   await writeFile(join(frameDir,'frame-'+String(first+i).padStart(4,'0')+'.jpg'),
    Buffer.from(base64Frames[i],'base64'));
  }
 }
 const movie=join(out,'motion-v13-silent.mp4');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(fps),
  '-start_number','0','-i',join(frameDir,'frame-%04d.jpg'),
  '-c:v','libx264','-preset','veryfast','-crf','23',
  '-pix_fmt','yuv420p','-movflags','+faststart','-an',movie],{timeout:120000});
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',movie],{encoding:'utf8'}));
 const visual=probe.streams.find(x=>x.codec_type==='video');
 assert.ok(visual&&visual.width===720&&visual.height===1280,'Silent MP4 dimensions incorrect');
 assert.ok(Number(probe.format.duration)>=7.95,'Deterministic silent video unexpectedly short');
 const framesProbe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames',
  '-select_streams','v:0','-show_entries','stream=nb_read_frames,r_frame_rate',
  '-of','json',movie],{encoding:'utf8'}));
 const frameCount=Number(framesProbe.streams?.[0]?.nb_read_frames)||0;
 assert.equal(frameCount,frameTotal,'Silent render must contain exactly 192 real frames');
 assert.equal(probe.streams.some(x=>x.codec_type==='audio'),false,'Do not add a voice or audio track');
 // V14 silent motion reel: actual full-frame rig movement, not interpolated screenshots.
 const reelFps=24,reelSeconds=9,reelTotal=reelFps*reelSeconds;
 const reelDir=resolve('/tmp/motion-v14-acting');
 await mkdir(reelDir,{recursive:true});
 await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=720;c.height=1280;
  const engine=new window.MotionEngine(c);engine.setResolution(720,1280);
  window.__v14Reel={canvas:c,engine,cases:[
   ['РАДОСТЬ','happy','wave',0],
   ['ГРУСТЬ','sad','think',1],
   ['ИСПУГ','surprise','recoil',2],
   ['ЗЛОСТЬ','angry','point',3],
   ['ПРИСЛУШИВАЕТСЯ','focus','listen',4],
   ['КИВАЕТ','happy','nod',5]
  ]};
 });
 for(let first=0;first<reelTotal;first+=12){
  const encoded=await page.evaluate(({first,count,fps})=>{
   const {canvas,engine,cases}=window.__v14Reel;
   const c=canvas.getContext('2d',{alpha:false}),result=[];
   const smooth=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)};
   for(let k=first;k<first+count;k++){
    const seconds=k/fps,index=Math.min(5,Math.floor(seconds/1.5)),local=(seconds-index*1.5)/1.5;
    const [label,emotion,pose,variant]=cases[index];
    c.setTransform(1,0,0,1,0,0);c.fillStyle='#18243b';c.fillRect(0,0,720,1280);
    c.save();c.setTransform(720/432,0,0,1280/768,0,0);
    const wash=c.createRadialGradient(218,282,6,218,300,350);
    wash.addColorStop(0,['#505268','#3e415f','#54415a','#593a48','#2b5060','#5a4f41'][index]);
    wash.addColorStop(1,'#142236');
    c.fillStyle=wash;c.fillRect(0,0,432,768);
    c.fillStyle='#202a3c';c.fillRect(0,610,432,158);
    const intro=smooth(local/.25),exit=smooth((1-local)/.16),acting=intro*exit;
    engine.human(seconds,{
      x:216,y:439,scale:1.32+.07*smooth(local),variant,pose,emotion,actionStrength:acting,
      actionPhase:local,gazeX:pose==='listen'?.7:0,
      P:{accent:'#f7c98f',secondary:'#8acccb'}
    });
    c.fillStyle='#f4e7d3';c.font='bold 22px sans-serif';c.textAlign='center';
    c.fillText(label,216,105);
    c.font='12px sans-serif';c.fillStyle='#b6c6d4';c.fillText('MOTION ENGINE V14 · CHARACTER ACTING',216,126);
    c.restore();
    result.push(canvas.toDataURL('image/jpeg',.82).split(',').pop());
   }
   return result;
  },{first,count:Math.min(12,reelTotal-first),fps:reelFps});
  for(let i=0;i<encoded.length;i++){
   const name='frame-'+String(first+i).padStart(4,'0')+'.jpg';
   await writeFile(join(reelDir,name),Buffer.from(encoded[i],'base64'));
  }
 }
 const reelMovie=join(out,'motion-v14-acting.mp4');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(reelFps),
  '-start_number','0','-i',join(reelDir,'frame-%04d.jpg'),
  '-c:v','libx264','-preset','veryfast','-crf','23','-pix_fmt','yuv420p',
  '-movflags','+faststart','-an',reelMovie],{timeout:120000});
 const reelProbe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames',
  '-show_entries','stream=codec_type,nb_read_frames,width,height','-show_entries','format=duration',
  '-of','json',reelMovie],{encoding:'utf8'}));
 const reelVideo=reelProbe.streams.find(x=>x.codec_type==='video');
 assert.ok(reelVideo&&reelVideo.width===720&&reelVideo.height===1280);
 assert.equal(Number(reelVideo.nb_read_frames),reelTotal,'V14 acting reel frame count');
 assert.ok(Number(reelProbe.format.duration)>=8.95);
 assert.equal(reelProbe.streams.some(x=>x.codec_type==='audio'),false,'Keep acting reel silent');
 assert.deepEqual(errors,[],'JavaScript error on browser render');
 const report={version:14,stories:stories.length,scripted,frames,actingFrames,depthComparisons,actingVideo:{seconds:reelSeconds,frames:reelTotal,bytes:(await stat(reelMovie)).size},silentVideo:{duration:Number(probe.format.duration),bytes:(await stat(movie)).size,width:visual.width,height:visual.height,codec:visual.codec_name,frames:frameCount,modes:silent.modes},comparedPixelDelta:Number(difference.toFixed(3)),errors};
 await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
 console.log('MOTION V14 VISUAL CHROMIUM PASS '+JSON.stringify({
  stories:report.stories,frames:frames.length,actingFrames:actingFrames.length,uniqueFrames:new Set(frames.map(x=>x.hash)).size,delta:report.comparedPixelDelta,depth:depthComparisons.map(x=>x.depthDelta),silentMovieSeconds:report.silentVideo.duration,actingReelSeconds:report.actingVideo.seconds
 }));
}finally{await browser.close()}
