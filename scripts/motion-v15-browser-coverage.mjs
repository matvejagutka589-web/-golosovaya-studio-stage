// V16 cinematography proof: eight semantic camera setups and reversible lighting treatments.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
const {chromium}=require('/tmp/motion-v12-deps/node_modules/playwright-core');
const out=resolve('motion-v16-cinema');
await mkdir(out,{recursive:true});
const shots=[
 {id:'01-dialogue-two',mode:'dialogue',shot:'two-shot',location:'cafe',pose:'gesture'},
 {id:'02-dialogue-reaction',mode:'dialogue',shot:'reaction',location:'cafe',pose:'gesture'},
 {id:'03-dialogue-reverse',mode:'dialogue',shot:'reverse',location:'cafe',pose:'gesture'},
 {id:'04-phone-insert',mode:'phone',shot:'insert',location:'home',pose:'phone'},
 {id:'05-phone-shoulder',mode:'phone',shot:'over-shoulder',location:'home',pose:'phone'},
 {id:'06-chase-tracking',mode:'chase',shot:'tracking',location:'alley',pose:'run'},
 {id:'07-chase-wide',mode:'chase',shot:'wide',location:'alley',pose:'run'},
 {id:'08-chase-reaction',mode:'chase',shot:'reaction',location:'alley',pose:'run'}
];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',
 args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:980,height:920}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(resolve('motion-lab.html')).href,{waitUntil:'load',timeout:25000});
 await page.waitForFunction(()=>window.MotionDirector?.version===16&&window.MotionCinema?.version===16&&window.MotionEngine,{timeout:15000});
 await page.locator('#cinemaGrade').selectOption('noir');
 assert.equal(await page.locator('#cinemaGrade').inputValue(),'noir');
 await page.locator('#cinemaGrade').selectOption('cinema');
 await page.locator('#demo-v15').click();
 const demo=await page.evaluate(()=>{
  const script=document.getElementById('script')?.value||'';
  const plan=window.MotionDirector.create(script,20);
  return {script,valid:window.MotionDirector.validate(plan),
    modes:plan.scenes.map(s=>s.mode)};
 });
 assert.ok(demo.valid&&demo.script.includes('погоня')&&demo.script.includes('телефона'),
  'Public V15 demo must create a real cinema-oriented storyboard');
 assert.ok(demo.modes.includes('dialogue')&&demo.modes.includes('phone'),
  'The demo must contain conversational and phone action scenes');
 const test=await page.evaluate(shots=>{
  const D=window.MotionDirector;
  const assumptions=[
   [D.shotFor('dialogue','Они разговаривали',0,''),'two-shot'],
   [D.shotFor('dialogue','Они разговаривали',1,''),'reaction'],
   [D.shotFor('dialogue','Они разговаривали',2,''),'reverse'],
   [D.shotFor('phone','На экране появилось сообщение',0,''),'insert'],
   [D.shotFor('phone','Вдруг зазвонил телефон',0,''),'over-shoulder'],
   [D.shotFor('chase','Он оглянулся',0,''),'reaction']
  ];
  if(assumptions.some(([actual,expected])=>actual!==expected))throw Error('Semantic camera selection mismatch');
  const base=D.create('Друзья встретились в кафе. Они заговорили о тайне. Вдруг произошло неожиданное событие.',8);
  if(!D.validate(base))throw Error('Director baseline invalid');
  const canvas=document.createElement('canvas');
  const engine=new window.MotionEngine(canvas);
  engine.setResolution(432,768);
  const values=[];
  for(const shot of shots){
   const plan=JSON.parse(JSON.stringify(base));
   const first=plan.scenes[0];
   Object.assign(first,{mode:shot.mode,shot:shot.shot,location:shot.location,pose:shot.pose,
    variant:4,secondaryVariant:1,emotion:shot.mode==='chase'?'surprise':'focus',
    camera:shot.mode==='chase'?'track':'push',
    composition:{horizontal:0,vertical:0,zoom:1,tilt:0,hook:false}});
   if(!D.validate(plan))throw Error('Coverage plan invalid: '+shot.id);
   engine.setOptions({plan,duration:8,style:'amber',captions:[],transitionStyle:'cut',
    depthMotion:true,showSceneLabels:false,cinemaGrade:'cinema'});
   const at=first.start+(first.end-first.start)*.57;
   let humans=0,robots=0;
   const oldHuman=engine.human.bind(engine),oldBot=engine.bot.bind(engine);
   engine.human=(...args)=>{humans++;return oldHuman(...args)};
   engine.bot=(...args)=>{robots++;return oldBot(...args)};
   engine.draw(at);
   engine.human=oldHuman;engine.bot=oldBot;
   if(shot.mode==='chase'){
    if(robots!==0)throw Error('Chase uses a robot instead of a human pursuer: '+shot.id);
    if(shot.shot!=='reaction'&&humans<2)
     throw Error('Missing real second human pursuer in '+shot.id);
   }
   const raw=engine.c.getImageData(0,0,432,768).data;
   const patch=[],width=432;
   for(let y=115;y<620;y+=17)for(let x=38;x<395;x+=17){
    const i=(y*width+x)*4;patch.push(raw[i],raw[i+1],raw[i+2]);
   }
   values.push({id:shot.id,image:canvas.toDataURL('image/png').split(',').pop(),patch,humans,robots});
  }
  return values;
 },shots);
 const hashes=new Set(),result=[],frames={};
 for(const item of test){
  const bytes=Buffer.from(item.image,'base64');
  assert.ok(bytes.length>20000,'Empty production shot '+item.id);
  const file=item.id+'.png';
  await writeFile(join(out,file),bytes);
  const hash=createHash('sha256').update(bytes).digest('hex').slice(0,16);
  hashes.add(hash);frames[item.id]=item.patch;
  result.push({id:item.id,file,bytes:bytes.length,hash,humans:item.humans,robots:item.robots});
 }
 assert.equal(hashes.size,shots.length,'At least two director setups are visually identical');
 function diff(a,b){let d=0;for(let i=0;i<a.length;i++)d+=Math.abs(a[i]-b[i]);return d/a.length}
 // V16 actual screenshot comparison: grade disabled vs 3 cinematic lighting options.
 const gradeModes=['off','cinema','noir','warm'],gradeSamples=[];
 for(const shot of [shots[0],shots[6]]){
  for(const grade of gradeModes){
   const sample=await page.evaluate(({shot,grade})=>{
    const D=window.MotionDirector,c=document.createElement('canvas');
    const engine=new window.MotionEngine(c);engine.setResolution(432,768);
    const plan=D.create('Друзья встретились в кафе. Они заговорили о тайне. Вдруг произошло неожиданное событие.',8);
    Object.assign(plan.scenes[0],{mode:shot.mode,shot:shot.shot,location:shot.location,
     pose:shot.pose,variant:4,secondaryVariant:1,emotion:shot.mode==='chase'?'surprise':'focus',
     camera:shot.mode==='chase'?'track':'push',
     composition:{horizontal:0,vertical:0,zoom:1,tilt:0,hook:false}});
    if(!D.validate(plan))throw Error('Invalid film color setup');
    engine.setOptions({plan,duration:8,style:'amber',captions:[],transitionStyle:'cut',
     depthMotion:true,showSceneLabels:false,cinemaGrade:grade});
    engine.draw(plan.scenes[0].start+(plan.scenes[0].end-plan.scenes[0].start)*.58);
    const raw=c.getContext('2d').getImageData(0,0,432,768).data,patch=[];
    for(let y=95;y<650;y+=13)for(let x=29;x<403;x+=13){
     const i=(y*432+x)*4;patch.push(raw[i],raw[i+1],raw[i+2]);
    }
    return {patch,image:c.toDataURL('image/png').split(',').pop()};
   },{shot,grade});
   const file='v16-'+shot.id+'-'+grade+'.png',bytes=Buffer.from(sample.image,'base64');
   await writeFile(join(out,file),bytes);
   gradeSamples.push({scene:shot.id,grade,file,hash:createHash('sha256').update(bytes).digest('hex').slice(0,14),patch:sample.patch});
  }
 }
 const grading=[];
 for(const shot of [shots[0],shots[6]]){
  const group=gradeSamples.filter(s=>s.scene===shot.id);
  const original=group.find(x=>x.grade==='off');
  for(const v of group.filter(x=>x.grade!=='off')){
   const pixelDelta=Number(diff(original.patch,v.patch).toFixed(3));
   assert.ok(pixelDelta>3.0,'V16 grade not visible in '+shot.id+' / '+v.grade+' '+pixelDelta);
   grading.push({scene:shot.id,grade:v.grade,pixelDelta,file:v.file});
  }
  assert.equal(new Set(group.map(x=>x.hash)).size,4,'Color grades must produce distinct frames');
 }
 const distances=[
  ['dialogue two vs reaction','01-dialogue-two','02-dialogue-reaction'],
  ['dialogue reaction vs reverse','02-dialogue-reaction','03-dialogue-reverse'],
  ['phone insert vs shoulder','04-phone-insert','05-phone-shoulder'],
  ['chase tracking vs wide','06-chase-tracking','07-chase-wide'],
  ['chase wide vs reaction','07-chase-wide','08-chase-reaction']
 ].map(([name,a,b])=>({name,pixelDelta:Number(diff(frames[a],frames[b]).toFixed(3))}));
 for(const item of distances)assert.ok(item.pixelDelta>3.5,
  'Camera options look too similar: '+item.name+' / '+item.pixelDelta);
 // V21: a native Full HD 30 FPS silent film cycles the eight production camera setups.
 const fps=30,seconds=8,frameDir=resolve('/tmp/motion-v15-frames');
 await mkdir(frameDir,{recursive:true});
 await page.evaluate(shots=>{
  const canvas=document.createElement('canvas');
  const engine=new window.MotionEngine(canvas);engine.setResolution(1080,1920);
  const D=window.MotionDirector;
  const base=D.create('Друзья встретились в кафе. Они заговорили о тайне. Вдруг произошло неожиданное событие.',8);
  window.__v15Movie={canvas,engine,base,shots,D};
 },shots);
 for(let start=0;start<seconds*fps;start+=12){
  const b64=await page.evaluate(({start,count,fps})=>{
   const {canvas,engine,base,shots,D}=window.__v15Movie,output=[];
   for(let j=start;j<start+count;j++){
    const idx=Math.min(shots.length-1,Math.floor(j/fps)),shot=shots[idx];
    const plan=JSON.parse(JSON.stringify(base)),first=plan.scenes[0];
    Object.assign(first,{mode:shot.mode,shot:shot.shot,location:shot.location,pose:shot.pose,
      variant:4,secondaryVariant:1,emotion:shot.mode==='chase'?'surprise':'focus',
      camera:shot.mode==='chase'?'track':'push',
      composition:{horizontal:0,vertical:0,zoom:1,tilt:0,hook:false}});
    engine.setOptions({plan,duration:8,style:'amber',captions:[],transitionStyle:'cut',
      depthMotion:true,showSceneLabels:false,cinemaGrade:'cinema'});
    engine.draw(first.start+(first.end-first.start)*(.18+.60*((j%fps)/fps)));
    output.push(canvas.toDataURL('image/jpeg',.81).split(',').pop());
   }
   return output;
  },{start,count:Math.min(12,seconds*fps-start),fps});
  for(let k=0;k<b64.length;k++){
   const filename='frame-'+String(start+k).padStart(4,'0')+'.jpg';
   await writeFile(join(frameDir,filename),Buffer.from(b64[k],'base64'));
  }
 }
 const movie=join(out,'motion-v21-full-hd.mp4');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(fps),
  '-start_number','0','-i',join(frameDir,'frame-%04d.jpg'),
  '-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-an',
  '-movflags','+faststart',movie],{timeout:120000});
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames',
  '-show_streams','-show_entries','format=duration','-of','json',movie],{encoding:'utf8'}));
 const v=probe.streams.find(x=>x.codec_type==='video');
 assert.ok(v&&v.width===1080&&v.height===1920&&Number(v.nb_read_frames)===240&&v.avg_frame_rate==='30/1','Silent film dimensions/frames');
 assert.equal(probe.streams.some(x=>x.codec_type==='audio'),false,'No voice should be rendered');
 assert.ok(Number(probe.format.duration)>=7.95,'Silent clip duration wrong');
 assert.deepEqual(errors,[],'Browser rendering error');
 const report={version:16,scenes:result,distances,grading,movie:{seconds:8,fps,width:1080,height:1920,frames:240,bytes:(await stat(movie)).size},browserErrors:errors};
 await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
 console.log('V16 CINEMA QA SUCCESS '+JSON.stringify({shots:result.length,pixelDeltas:distances,grading,frames:240,seconds:8,width:1080,height:1920,fps}));
}finally{await browser.close()}
