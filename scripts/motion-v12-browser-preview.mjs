// Motion V13: real Chromium depth, action and parallax, absolutely no audio or TTS.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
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
 // Build an actual silent short movie using the same Canvas renderer: audio remains
 // completely outside this workflow until the independent Голосовая integration.
 const silent=await page.evaluate(async()=>{
  const canvas=document.createElement('canvas');canvas.width=720;canvas.height=1280;
  const engine=new window.MotionEngine(canvas);engine.setResolution(720,1280);
  const story='В старом архиве нашли секретное письмо. Исследователь прочитал документ. Затем началась погоня в переулке. Развязка удивила всех.';
  const duration=8,plan=window.MotionDirector.create(story,duration);
  if(!window.MotionDirector.validate(plan))throw Error('Silent film plan invalid');
  engine.setOptions({plan,duration,style:'amber',captions:[],transitionStyle:'auto',depthMotion:true,showSceneLabels:false});
  const stream=canvas.captureStream(24);
  const mime=['video/webm;codecs=vp8','video/webm'].find(x=>MediaRecorder.isTypeSupported(x));
  if(!mime)throw Error('WebM recorder not supported');
  const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:2400000});
  const chunks=[];
  const done=new Promise((resolve,reject)=>{
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   recorder.onerror=()=>reject(Error('Silent capture error'));
   recorder.onstop=()=>resolve(new Blob(chunks,{type:mime}));
  });
  recorder.start(350);
  const started=performance.now();
  await new Promise(resolve=>{
   const frame=now=>{
    const t=Math.min(duration,(now-started)/1000);
    engine.draw(t);
    if(t>=duration)resolve();else requestAnimationFrame(frame);
   };requestAnimationFrame(frame);
  });
  recorder.stop();const blob=await done;
  stream.getTracks().forEach(t=>t.stop());
  const encoded=await new Promise((resolve,reject)=>{
   const reader=new FileReader();reader.onerror=reject;
   reader.onload=()=>resolve(String(reader.result).slice(String(reader.result).lastIndexOf(',')+1));
   reader.readAsDataURL(blob);
  });
  return {base64:encoded,bytes:blob.size,modes:plan.scenes.map(x=>x.mode)};
 });
 const webm=Buffer.from(silent.base64,'base64');
 console.log('V13 silent capture bytes:',webm.length,'story modes:',silent.modes.join(','));
 assert.ok(webm.length>6000,'V13 recorded no usable video bytes');
 assert.equal(webm.subarray(0,4).toString('hex'),'1a45dfa3','Invalid silent WebM recording');
 await writeFile(join(out,'motion-v13-silent.webm'),webm);
 const movie=join(out,'motion-v13-silent.mp4');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',join(out,'motion-v13-silent.webm'),
  '-vf','fps=24,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','24',
  '-movflags','+faststart','-an',movie],{timeout:100000});
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',movie],{encoding:'utf8'}));
 const visual=probe.streams.find(x=>x.codec_type==='video');
 assert.ok(visual&&visual.width===720&&visual.height===1280,'Silent MP4 dimensions incorrect');
 assert.ok(Number(probe.format.duration)>=7.7,'Silent render truncated');
 const framesProbe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames',
  '-select_streams','v:0','-show_entries','stream=nb_read_frames,r_frame_rate',
  '-of','json',movie],{encoding:'utf8'}));
 const frameCount=Number(framesProbe.streams?.[0]?.nb_read_frames)||0;
 assert.ok(frameCount>=16,'Silent render does not contain enough actual video frames');
 assert.equal(probe.streams.some(x=>x.codec_type==='audio'),false,'No voice should be generated or added');
 assert.deepEqual(errors,[],'JavaScript error on browser render');
 const report={version:13,stories:stories.length,frames,depthComparisons,silentVideo:{duration:Number(probe.format.duration),bytes:webm.length,width:visual.width,height:visual.height,codec:visual.codec_name,frames:frameCount,modes:silent.modes},comparedPixelDelta:Number(difference.toFixed(3)),errors};
 await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
 console.log('MOTION V13 VISUAL CHROMIUM PASS '+JSON.stringify({
  stories:report.stories,frames:frames.length,uniqueFrames:new Set(frames.map(x=>x.hash)).size,delta:report.comparedPixelDelta,depth:depthComparisons.map(x=>x.depthDelta),silentMovieSeconds:report.silentVideo.duration
 }));
}finally{await browser.close()}
