// Real Canvas visual atlas for all assets; no generative models or network at runtime.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const {chromium}=createRequire(import.meta.url)('/tmp/motion-v12-deps/node_modules/playwright-core');
const out=resolve('motion-library-atlas');await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:430,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(resolve('motion-lab.html')).href,{waitUntil:'load'});
 const report=await page.evaluate(()=>{
  const M=window.MotionEngine,D=window.MotionDirector;
  const canvas=document.createElement('canvas'),e=new M(canvas),c=e.c;
  const P={accent:'#ffd28a',secondary:'#5dcbdb',sky:'#101a2b',base:'#151b2a',accentDark:'#e27942'};
  function clear(){c.setTransform(1,0,0,1,0,0);c.fillStyle='#182633';c.fillRect(0,0,432,768);}
  function actor(id,pose,t){clear();e.human(t,{x:216,y:398,scale:1.42,pose,variant:id,walk:t*1.6,actionStrength:1,actionPhase:.5,P});}
  function set(id,t){clear();if(!e.environment(t,P,id)){if(['alley','station','park'].includes(id))e.exterior(t,P,id);else e.interior(t,P,id);}e.ambience(t,P,id);}
  function sample(){return c.getImageData(0,0,432,768).data;}
  function delta(a,b){let sum=0,n=0;for(let i=0;i<a.length;i+=32){sum+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);n+=3;}return sum/n;}
  function stats(a){let sum=0,sq=0,n=0;for(let i=0;i<a.length;i+=32){const v=(a[i]+a[i+1]+a[i+2])/3;sum+=v;sq+=v*v;n++;}return {brightness:sum/n,variance:sq/n-(sum/n)**2};}
  const atlases={};const results={characters:[],actions:[],environments:[]};
  function atlas(name,items,cols,rows,draw){
   for(let from=0;from<items.length;from+=cols*rows){
    const a=document.createElement('canvas');a.width=cols*180;a.height=rows*250;
    const ac=a.getContext('2d');ac.fillStyle='#111c28';ac.fillRect(0,0,a.width,a.height);
    for(let n=0;n<Math.min(cols*rows,items.length-from);n++){
     const item=items[from+n],x=(n%cols)*180,y=Math.floor(n/cols)*250;
     draw(item,1.25);
     ac.drawImage(canvas,0,0,432,768,x+25,y,130,230);
     ac.fillStyle='#eef4f7';ac.font='12px sans-serif';ac.textAlign='center';
     ac.fillText(String(item.name||item.id||item).slice(0,26),x+90,y+244,174);
    }
    atlases[name+'-'+(from/(cols*rows)+1)]=a.toDataURL('image/jpeg',.92).split(',')[1];
   }
  }
  const chars=M.characters,acts=M.actions,sets=Object.entries(M.environments).map(([id,v])=>({id,name:v.name}));
  atlas('characters',chars,8,4,(item,t)=>{actor(item.id,'idle',t);results.characters.push({id:item.id,...stats(sample())});});
  atlas('actions',acts,7,5,(pose,t)=>{actor(14,pose,t);const first=sample();actor(14,pose,t+.41);results.actions.push({pose,...stats(first),motion:delta(first,sample())});actor(14,pose,t);});
  atlas('environments',sets,7,3,(item,t)=>{set(item.id,t);results.environments.push({id:item.id,...stats(sample())});});
  const story='В библиотеке учёный читал книгу. В гараже механик работал молотком. В театре артист танцевал. В лесу фотограф фотографировал. В больнице врач делал заметки. На вокзале друзья пожали руки.';
  const plan=D.create(story,18);
  return {atlases,results,plan,selectorCount:document.querySelector('#hero').options.length};
 });
 assert.equal(report.results.characters.length,32);assert.equal(report.results.actions.length,69);assert.equal(report.results.environments.length,42);
 assert.equal(report.selectorCount,33);
 for(const [name,base64] of Object.entries(report.atlases))await writeFile(join(out,name+'.jpg'),Buffer.from(base64,'base64'));
 delete report.atlases;
 for(const list of Object.values(report.results))for(const item of list)assert.ok(item.variance>35&&item.brightness>5,'Blank asset: '+JSON.stringify(item));
 report.lowMotion=report.results.actions.filter(x=>x.motion<.12).map(x=>x.pose);
 report.artisticQualityVerified=false;
 await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
 // Eight crowd types in one deterministic 12-second movie, real Canvas and FFmpeg.
 const groupCases=[['march','square'],['audience','theatre'],['queue','station'],['meeting','office'],['dance','park'],['workers','factory'],['classroom','school'],['crowd','market']];
 const framesDir=join(out,'group-frames');await mkdir(framesDir,{recursive:true});
 await page.evaluate(cases=>{
  const canvas=document.createElement('canvas'),engine=new window.MotionEngine(canvas);
  engine.setResolution(720,1280);
  const plan={version:3,seed:31,duration:12,scenes:cases.map(([group,location],i)=>({index:i,start:i*1.5,end:(i+1)*1.5,mode:i===cases.length-1?'reveal':'group',group,location,camera:i%2?'track':'push',shot:'wide',transition:'cut',variant:8,secondaryVariant:11,pose:'gesture',emotion:'focus',text:group}))};
  if(!window.MotionDirector.validate(plan))throw Error('Invalid crowd montage');
  engine.setOptions({plan,duration:12,captions:[],transitionStyle:'cut',cinemaGrade:'cinema'});
  window.__groupProof={engine,canvas};
 },groupCases);
 for(let i=0;i<288;i++){
  const data=await page.evaluate(t=>{const {engine,canvas}=window.__groupProof;engine.draw(t);return canvas.toDataURL('image/jpeg',.88).split(',')[1];},i/24);
  await writeFile(join(framesDir,'frame-'+String(i).padStart(4,'0')+'.jpg'),Buffer.from(data,'base64'));
 }
 const mp4=join(out,'group-proof.mp4');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate','24','-i',join(framesDir,'frame-%04d.jpg'),'-c:v','libx264','-preset','veryfast','-crf','22','-pix_fmt','yuv420p','-threads','2','-movflags','+faststart',mp4],{timeout:90000});
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=width,height,nb_read_frames,avg_frame_rate:format=duration','-of','json',mp4],{encoding:'utf8'}));
 assert.equal(Number(probe.streams[0].nb_read_frames),288);assert.equal(probe.streams[0].width,720);assert.equal(probe.streams[0].height,1280);assert.equal(probe.streams[0].avg_frame_rate,'24/1');assert.ok(Math.abs(Number(probe.format.duration)-12)<.1);
 execFileSync('ffmpeg',['-v','error','-i',mp4,'-f','null','-'],{timeout:60000});
 await writeFile(join(out,'group-report.json'),JSON.stringify({cases:groupCases,probe,artisticQualityVerified:false},null,2));
 await (await import('node:fs/promises')).rm(framesDir,{recursive:true,force:true});
 console.log('GROUP VIDEO PASS: 8 scene types, 288 real rendered frames, 720p, 24 fps');
 assert.deepEqual(errors,[]);
 console.log('ATLAS PASS',JSON.stringify({characters:32,actions:69,environments:42,lowMotion:report.lowMotion,plan:report.plan.scenes.map(s=>[s.pose,s.location])}));
}finally{await browser.close()}
