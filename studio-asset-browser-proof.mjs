import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import {spawn,execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
const dest='/proof';await mkdir(dest,{recursive:true});
const cases=[["history","В архиве историк нашёл секретное письмо. Он прочитал письмо и задумался. В переулке незнакомец передал ему ключ. На заводе рабочие трудились."],["mystery","В старом подвале детектив осмотрел комнату. На улице начался дождь. Он увидел незнакомца и испугался. В переулке началась погоня."],["science","В лаборатории учёный изучал образец. Он записал результаты. В аудитории студенты слушали объяснение. Учёный показал книгу."],["technology","В серверной программист работал за компьютером. В офисе коллеги обсуждали проект. Инженер передал молоток механику в гараже."],["travel","На вокзале люди ждали поезд. Путешественник шёл по мосту. В горах фотограф фотографировал. На пляже он встретил друга."],["friendship","В кафе два друга встретились. Они пожали руки. Друг вручил ему подарок. На площади друзья дали пять."]];
const report={source:'production Studio source, Chromium in isolated Railway image build',expected:6,version:null,samples:[],videos:[],errors:[]};
const server=spawn('node',['server.mjs'],{cwd:'/app',env:{...process.env,PORT:'18080',NODE_ENV:'production',STUDIO_STAGING_ACCESS_CODE:randomBytes(32).toString('hex'),STUDIO_RUN_BOOT_QA:'0',STUDIO_RUN_VIDEO_LIVE_QA:'0',STUDIO_RUN_LIVE_PROVIDER_QA:'0',STUDIO_RUN_COMMONS_QA:'0'},stdio:['ignore','pipe','pipe']});
server.stdout.on('data',b=>process.stdout.write(b));server.stderr.on('data',b=>process.stderr.write(b));
let browser;
try{
 let serverReady=false;for(let i=0;i<40;i++){if(server.exitCode!==null)throw Error('Isolated Studio exited with code '+server.exitCode);try{if((await fetch('http://127.0.0.1:18080/motion-lab.html')).ok){serverReady=true;break;}}catch{}await new Promise(r=>setTimeout(r,300));}if(!serverReady)throw Error('Isolated Studio startup timed out');
 browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:430,height:900},acceptDownloads:true});
 page.on('pageerror',e=>{report.errors.push(e.message);console.log('STUDIO_BROWSER_ERROR',e.message);});
 page.on('console',m=>{if(m.type()==='error'){report.errors.push(m.text().slice(0,800));console.log('STUDIO_CONSOLE_ERROR',m.text().slice(0,500));}});
 const response=await page.goto('http://127.0.0.1:18080/motion-lab.html',{waitUntil:'load',timeout:30000});
 if(!response.ok())throw Error('Studio HTTP '+response.status());
 await page.waitForFunction(()=>window.StudioAsset3D?.ready===true,{timeout:60000});
 report.version=await page.evaluate(()=>window.StudioAsset3D.version);
 if(report.version<5)throw Error('Wrong asset renderer version');
 for(const [id,script] of cases){
  const result=await page.evaluate(({id,script})=>{
   const plan=window.MotionDirector.create(script,12,{graphic:true});
   const engine=new window.MotionEngine(document.createElement('canvas'),{duration:12,characterStyle:'asset3d',style:'amber',plan,captions:[]});
   engine.setResolution(432,768);
   const sheet=document.createElement('canvas');sheet.width=288*plan.scenes.length;sheet.height=512;const ctx=sheet.getContext('2d');
   const frames=[];
   for(let i=0;i<plan.scenes.length;i++){
    const s=plan.scenes[i],t=(s.start+s.end)/2;
    engine.draw(t);
    if(engine._rendererUsed!=='three-asset-v1'||engine._lensMode!=='three-depth-aware')throw Error('Wrong renderer or missing depth lens');
    const data=engine.c.getImageData(0,0,432,768).data;let min=255,max=0,total=0,n=0;
    for(let j=0;j<data.length;j+=48){const v=(data[j]+data[j+1]+data[j+2])/3;min=Math.min(min,v);max=Math.max(max,v);total+=v;n++;}
    if(max-min<15)throw Error('Blank/uniform frame '+id+' '+i);
    frames.push({t,location:s.location,shot:engine._shotKind,lens:engine._lensMode,contrast:Math.round(max-min),mean:Math.round(total/n)});
    ctx.drawImage(engine.canvas,i*288,0,288,512);
   }
   return {frames,jpeg:sheet.toDataURL('image/jpeg',.82).split(',')[1]};
  },{id,script});
  await writeFile(dest+'/'+id+'.jpg',Buffer.from(result.jpeg,'base64'));report.samples.push({id,frames:result.frames});
  console.log('STUDIO_VISUAL_SAMPLE',id,JSON.stringify(result.frames));await writeFile(dest+'/report.json',JSON.stringify(report,null,2));
 }
 await writeFile(dest+'/report.json',JSON.stringify(report,null,2));
 await page.locator('#characterStyle').selectOption('asset3d');
 await page.locator('#batchSix').click();
 const until=Date.now()+150000,saved=new Set();
 while(Date.now()<until){
  const names=await page.locator('#batchResult a[download]').evaluateAll(a=>a.map(x=>x.download));
  for(const name of names){
   if(saved.has(name)||!/^studio-(history|mystery|science|technology|travel|friendship)\.webm$/.test(name)&&name!=='studio-batch-report.json')continue;
   const pending=page.waitForEvent('download',{timeout:10000});
   await page.locator('#batchResult a[download="'+name+'"]').click();
   await (await pending).saveAs(dest+'/'+name);saved.add(name);
   if(name.endsWith('.webm')){
    const p=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=width,height,nb_read_frames,avg_frame_rate:format=duration','-of','json',dest+'/'+name],{encoding:'utf8'}));
    const stream=p.streams[0];report.videos.push({name,frames:Number(stream.nb_read_frames),width:stream.width,height:stream.height,fps:stream.avg_frame_rate,duration:p.format.duration});console.log('STUDIO_VIDEO_PROOF',JSON.stringify(report.videos.at(-1)));
   }
  }
  if(saved.has('studio-batch-report.json'))break;
  await page.waitForTimeout(800);
 }
 report.uiStatus=await page.locator('#status').innerText();
 report.complete=report.videos.length===6&&report.videos.every(x=>x.frames===360&&x.width===720&&x.height===1280&&x.fps==='30/1')&&saved.has('studio-batch-report.json');
 if(!report.complete)report.errors.push('Full batch did not complete within build QA time limit: '+report.uiStatus);
}catch(e){report.errors.push(String(e.stack||e).slice(0,1800));console.log('STUDIO_VISUAL_FAILURE',String(e.stack||e).slice(0,1500));}
finally{if(browser)await browser.close().catch(()=>{});server.kill();await writeFile(dest+'/report.json',JSON.stringify(report,null,2));console.log('STUDIO_VISUAL_REPORT',JSON.stringify({version:report.version,samples:report.samples.length,videos:report.videos,complete:!!report.complete,errors:report.errors.slice(0,5)}));}
