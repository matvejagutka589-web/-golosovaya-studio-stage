// V24: real script -> actual UI storyboard -> quality gate -> complete timeline -> MP4.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile,stat,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
const {chromium}=require('/tmp/motion-v12-deps/node_modules/playwright-core');
const out=resolve('motion-v24-e2e'),frames=join(out,'frames');
await rm(frames,{recursive:true,force:true});await mkdir(frames,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:430,height:900}});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(resolve('motion-lab.html')).href,{waitUntil:'load'});
 await page.waitForFunction(()=>window.MotionQuality?.version>=23);
 const script='Историк нашёл в архиве секретный конверт. Он внимательно прочитал письмо. Затем встретил друга в кафе. Они пожали руки. Вдруг зазвонил телефон. Герой побежал по переулку. Тайна наконец раскрылась.';
 await page.locator('#script').fill(script);
 await page.locator('#dur').fill('12');
 await page.locator('#apply').click();
 await page.locator('#qaCheck').click();
 const qa=await page.evaluate(()=>window.__motionLastQA);
 assert.ok(qa?.ok,JSON.stringify(qa?.errors));
 assert.ok(qa.checkedFrames>=10);
 const plan=await page.evaluate(script=>window.MotionDirector.create(script,12),script);
 assert.ok(plan.scenes.length>=5);
 assert.ok(plan.scenes.some(s=>s.mode==='dialogue'));
 assert.ok(plan.scenes.some(s=>s.mode==='chase'));
 const fps=24,seconds=12;
 await page.evaluate(({plan})=>{
  const canvas=document.createElement('canvas'),engine=new window.MotionEngine(canvas);
  engine.setResolution(720,1280);
  engine.setOptions({plan,duration:12,style:'amber',transitionStyle:'auto',cinemaGrade:'cinema',
   captions:plan.scenes.map(s=>({start:s.start,end:s.end,text:s.text}))});
  window.__v24={canvas,engine};
 },{plan});
 for(let offset=0;offset<seconds*fps;offset+=12){
  const batch=await page.evaluate(({offset,fps})=>{
   const {canvas,engine}=window.__v24,out=[];
   for(let i=offset;i<offset+12;i++){
    engine.draw(i/fps);
    out.push(canvas.toDataURL('image/jpeg',.85).split(',')[1]);
   }
   return out;
  },{offset,fps});
  for(let i=0;i<batch.length;i++)await writeFile(join(frames,'frame-'+String(offset+i).padStart(4,'0')+'.jpg'),Buffer.from(batch[i],'base64'));
 }
 const movie=join(out,'story.mp4');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(fps),'-i',join(frames,'frame-%04d.jpg'),'-c:v','libx264','-crf','21','-preset','veryfast','-pix_fmt','yuv420p','-an','-movflags','+faststart',movie],{timeout:120000});
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_entries','format=duration','-of','json',movie],{encoding:'utf8'}));
 const v=probe.streams.find(s=>s.codec_type==='video');
 assert.ok(v&&v.width===720&&v.height===1280&&Number(v.nb_read_frames)===288);
 assert.equal(v.avg_frame_rate,'24/1');assert.ok(Math.abs(Number(probe.format.duration)-12)<.05);
 assert.deepEqual(errors,[]);
 // Decode the complete MP4, rather than trusting headers alone.
 execFileSync('ffmpeg',['-v','error','-xerror','-i',movie,'-f','null','-'],{timeout:120000});
 const report={plan,qa,video:{width:v.width,height:v.height,frames:288,fps,seconds,bytes:(await stat(movie)).size},browserErrors:errors};
 await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
 console.log('V24 E2E PASS',JSON.stringify({scenes:plan.scenes.length,checked:qa.checkedFrames,frames:288,seconds}));
}finally{await browser.close();await rm(frames,{recursive:true,force:true});}
