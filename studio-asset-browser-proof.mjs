import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import {spawn,execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
const dest='/proof';await mkdir(dest,{recursive:true});
const cases=[["history","В архиве историк нашёл секретное письмо. Он прочитал письмо и задумался. В переулке незнакомец передал ему ключ. На заводе рабочие трудились."],["mystery","В старом подвале детектив осмотрел комнату. На улице начался дождь. Он увидел незнакомца и испугался. В переулке началась погоня."],["science","В лаборатории учёный изучал образец. Он записал результаты. В аудитории студенты слушали объяснение. Учёный показал книгу."],["technology","В серверной программист работал за компьютером. В офисе коллеги обсуждали проект. Инженер передал молоток механику в гараже."],["travel","На вокзале люди ждали поезд. Путешественник шёл по мосту. В горах фотограф фотографировал. На пляже он встретил друга."],["friendship","В кафе два друга встретились. Они пожали руки. Друг вручил ему подарок. На площади друзья дали пять."]];
const report={source:'production Studio source, Chromium in isolated Railway image build',expected:6,version:null,samples:[],videos:[],errors:[]};
const server=spawn('node',['server.mjs'],{cwd:'/app',env:{...process.env,PORT:'18080',NODE_ENV:'production',STUDIO_STAGING_ACCESS_CODE:randomBytes(32).toString('hex'),STUDIO_RUN_BOOT_QA:'0',STUDIO_RUN_VIDEO_LIVE_QA:'0',STUDIO_RUN_LIVE_PROVIDER_QA:'0',STUDIO_RUN_COMMONS_QA:'0',STUDIO_REALISTIC_PILOT:'1'},stdio:['ignore','pipe','pipe']});
server.stdout.on('data',b=>process.stdout.write(b));server.stderr.on('data',b=>process.stderr.write(b));
let browser;
try{
 let serverReady=false;for(let i=0;i<40;i++){if(server.exitCode!==null)throw Error('Isolated Studio exited with code '+server.exitCode);try{if((await fetch('http://127.0.0.1:18080/motion-lab.html')).ok){serverReady=true;break;}}catch{}await new Promise(r=>setTimeout(r,300));}if(!serverReady)throw Error('Isolated Studio startup timed out');
 browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:430,height:900},acceptDownloads:true});
 page.on('pageerror',e=>{report.errors.push(e.message);console.log('STUDIO_BROWSER_ERROR',e.message);});
 page.on('console',m=>{if(m.text().startsWith('FULLHD_PROGRESS'))console.log(m.text());if(m.type()==='error'){console.log('STUDIO_CONSOLE_ERROR',m.text().slice(0,500));if(/shader error|VALIDATE_STATUS|gl_invalid|THREE\.WebGLProgram/i.test(m.text()))report.errors.push(m.text().slice(0,800));}});page.on('response',r=>{if(r.status()>=400){const url=new URL(r.url());if(url.pathname!=='/favicon.ico'){report.errors.push('HTTP '+r.status()+' '+url.pathname);console.log('STUDIO_HTTP_ERROR',r.status(),url.pathname);}}});
 const response=await page.goto('http://127.0.0.1:18080/motion-lab.html',{waitUntil:'load',timeout:30000});
 if(!response.ok())throw Error('Studio HTTP '+response.status());
 await page.waitForFunction(()=>window.StudioAsset3D?.ready===true,{timeout:60000});
 report.version=await page.evaluate(()=>window.StudioAsset3D.version);
 // Pilot only: compare two clothed textured rigs on the actual Studio world.
 try{
  const pilot=await page.evaluate(async()=>{
   await window.StudioAsset3D.prepareRealistic();const plan=window.MotionDirector.create('В офисе коллеги обсуждали проект. Они улыбнулись. Один удивился.',12,{graphic:true});
   for(const scene of plan.scenes){scene.variant=0;scene.secondaryVariant=9;}
   const engine=new window.MotionEngine(document.createElement('canvas'),{duration:12,characterStyle:'asset3d',style:'amber',plan,captions:[],realisticPilot:true,diagnosticProof:true});engine.setResolution(432,768);
   const sheet=document.createElement('canvas');sheet.width=432;sheet.height=768;const ctx=sheet.getContext('2d');
   for(let i=0;i<4;i++){engine.draw((i+.5)*3);if(engine._rendererUsed!=='three-asset-v1')throw Error('Wrong pilot renderer');ctx.drawImage(engine.canvas,i%2*216,Math.floor(i/2)*384,216,384);}
   const rigs=[...window.StudioAsset3D.world().characters.values()].filter(x=>x.realistic).map(x=>({id:x.id,morphMeshes:x.morphs.length,fingers:Object.values(x.fingers).flat().filter(x=>x.length>=3).length}));
   if(!rigs.some(x=>x.id.includes('daniel'))||!rigs.some(x=>x.id.includes('sophia'))||rigs.some(x=>!x.morphMeshes))throw Error('Pilot did not render both facial rigs');
   const castSheet=document.createElement('canvas');castSheet.width=648;castSheet.height=768;const castCtx=castSheet.getContext('2d');const variants=[0,9,1,13,2,29];for(let i=0;i<6;i++){const one=window.MotionDirector.create('Человек задумался.',6,{graphic:true});for(const scene of one.scenes){scene.variant=variants[i];scene.location='office';scene.mode='portrait';scene.semantic={...scene.semantic,mode:'portrait'};scene.pose='think';scene.composition={...scene.composition,coverage:'face'};}const e=new window.MotionEngine(document.createElement('canvas'),{duration:6,characterStyle:'asset3d',style:'amber',plan:one,captions:[],realisticPilot:true,diagnosticProof:true});e.setResolution(432,768);e.draw(2);castCtx.drawImage(e.canvas,(i%3)*216,Math.floor(i/3)*384,216,384);}const castIds=[...new Set([...window.StudioAsset3D.world().characters.values()].filter(x=>x.realistic).map(x=>x.id))];if(castIds.length!==6)throw Error('Incomplete cast '+castIds.join(','));const envSheet=document.createElement('canvas');envSheet.width=648;envSheet.height=2688;const envCtx=envSheet.getContext('2d');const locations=['archive','alley','office','basement','laboratory','server-room','school','factory','garage','workshop','warehouse','cafe','library','mountain','forest','park','beach','river','bridge','station','square'];const lightingSamples=[];for(let i=0;i<locations.length;i++){const one=window.MotionDirector.create('Человек осмотрел комнату.',6,{graphic:true});for(const scene of one.scenes){scene.variant=i;scene.location=locations[i];scene.pose='idle';scene.mode='action';scene.semantic={...scene.semantic,mode:'action'};scene.composition={...scene.composition,coverage:'wide'};}const e=new window.MotionEngine(document.createElement('canvas'),{duration:6,characterStyle:'asset3d',style:'amber',plan:one,captions:[],realisticPilot:true,diagnosticProof:true});e.setResolution(432,768);e.draw(2);envCtx.drawImage(e.canvas,(i%3)*216,Math.floor(i/3)*384,216,384);const w=window.StudioAsset3D.world(),pixels=e.c.getImageData(0,0,432,768).data;let lo=255,hi=0,sum=0,n=0;for(let k=0;k<pixels.length;k+=48){const v=(pixels[k]+pixels[k+1]+pixels[k+2])/3;lo=Math.min(lo,v);hi=Math.max(hi,v);sum+=v;n++;}if(hi-lo<25||sum/n<20||sum/n>235)throw Error('Lighting exposure failure '+locations[i]);lightingSamples.push({id:locations[i],mean:sum/n,contrast:hi-lo,filmContrast:w.grade.uniforms.filmContrast.value,backgroundGain:w.grade.uniforms.backgroundGain.value});}const walk=window.MotionDirector.create('Человек шёл по мосту.',6,{graphic:true});for(const scene of walk.scenes){scene.variant=1;scene.location='bridge';scene.pose='walk';scene.mode='action';scene.semantic={...scene.semantic,mode:'action'};scene.composition={...scene.composition,eventStart:0,eventEnd:6,coverage:'follow'};}
   const walkEngine=new window.MotionEngine(document.createElement('canvas'),{duration:6,characterStyle:'asset3d',style:'amber',plan:walk,captions:[],realisticPilot:true,gaitExperiment:true,diagnosticProof:true});walkEngine.setResolution(432,768);
   const walkSheet=document.createElement('canvas');walkSheet.width=648;walkSheet.height=384;const wc=walkSheet.getContext('2d'),gaitSamples=[];
   for(let i=0;i<=12;i++){walkEngine.draw(.15+i*.46);const gait=window.StudioAsset3D.world().lastGait;if(!gait||gait.some(x=>!Number.isFinite(x.error)))throw Error('Missing gait IK sample');gaitSamples.push(gait);if(i===2||i===6||i===10)wc.drawImage(walkEngine.canvas,((i-2)/4)*216,0,216,384);}
   const contactSheet=document.createElement('canvas');contactSheet.width=648;contactSheet.height=384;const cc=contactSheet.getContext('2d'),contactSamples=[];const kinds=['handshake','high-five','gift'];for(let i=0;i<kinds.length;i++){
    const one=window.MotionDirector.create('Два друга встретились.',6,{graphic:true});for(const scene of one.scenes){scene.variant=0;scene.secondaryVariant=9;scene.location='office';scene.pose='handoff';scene.mode='pair';scene.pair=kinds[i];scene.semantic={...scene.semantic,mode:'pair'};scene.composition={...scene.composition,eventStart:0,eventEnd:6,detailPair:true};}
    const e=new window.MotionEngine(document.createElement('canvas'),{duration:6,characterStyle:'asset3d',style:'amber',plan:one,captions:[],realisticPilot:true,diagnosticProof:true});e.setResolution(432,768);for(const t of [2.4,3,3.6]){e.draw(t);const hands=window.StudioAsset3D.world().lastContacts;if(hands.length!==2||hands.some(x=>!Number.isFinite(x.error)))throw Error('Missing contact diagnostic');contactSamples.push({kind:kinds[i],t,hands,actualGap:Math.hypot(...hands[0].actual.map((x,j)=>x-hands[1].actual[j]))});}cc.drawImage(e.canvas,i*216,0,216,384);
   }
   const clipPlan=window.MotionDirector.create('В офисе коллеги обсуждали проект. Друзья улыбнулись и пожали руки.',6,{graphic:true});for(const scene of clipPlan.scenes){scene.variant=0;scene.secondaryVariant=9;}const clipEngine=new window.MotionEngine(document.createElement('canvas'),{duration:6,characterStyle:'asset3d',style:'amber',plan:clipPlan,captions:[],realisticPilot:true,diagnosticProof:true});const clip=await window.MotionOfflineExport.render(clipEngine,{duration:6,width:432,fps:6,diagnostic:true});const bytes=new Uint8Array(await clip.blob.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return {jpeg:sheet.toDataURL('image/jpeg',.8).split(',')[1],rigs,video:btoa(binary),castIds,castJpeg:castSheet.toDataURL('image/jpeg',.8).split(',')[1],envJpeg:envSheet.toDataURL('image/jpeg',.8).split(',')[1],walkJpeg:walkSheet.toDataURL('image/jpeg',.8).split(',')[1],gaitSamples,contactSamples,lightingSamples,contactJpeg:contactSheet.toDataURL('image/jpeg',.8).split(',')[1]};
  });await writeFile(dest+'/realistic-pilot.jpg',Buffer.from(pilot.jpeg,'base64'));await writeFile(dest+'/realistic-cast.jpg',Buffer.from(pilot.castJpeg,'base64'));await writeFile(dest+'/realistic-environment.jpg',Buffer.from(pilot.envJpeg,'base64'));await writeFile(dest+'/realistic-walk.jpg',Buffer.from(pilot.walkJpeg,'base64'));console.log('ROCKETBOX_GAIT',JSON.stringify({samples:pilot.gaitSamples.length,maximumError:Math.max(...pilot.gaitSamples.flat().map(x=>x.error)),plantedMaximumError:Math.max(...pilot.gaitSamples.flat().filter(x=>x.plant).map(x=>x.error))}));await writeFile(dest+'/realistic-contact.jpg',Buffer.from(pilot.contactJpeg,'base64'));console.log('ROCKETBOX_LIGHTING',JSON.stringify(pilot.lightingSamples));console.log('ROCKETBOX_CONTACT',JSON.stringify(pilot.contactSamples));const plantedMax=Math.max(...pilot.gaitSamples.flat().filter(x=>x.plant).map(x=>x.error)),contactMax=Math.max(...pilot.contactSamples.flatMap(x=>x.hands.map(h=>h.error)));console.log('ROCKETBOX_IK_GATE',JSON.stringify({plantedMax,contactMax,gaitPass:plantedMax<=.035,contactPass:contactMax<=.045}));console.log('ROCKETBOX_GAIT_WORST',JSON.stringify(pilot.gaitSamples.flat().sort((a,b)=>b.error-a.error)[0]));console.log('ROCKETBOX_CAST',JSON.stringify(pilot.castIds));await writeFile(dest+'/realistic-pilot.webm',Buffer.from(pilot.video,'base64'));const audit=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=width,height,nb_read_frames,avg_frame_rate:format=duration','-of','json',dest+'/realistic-pilot.webm'],{encoding:'utf8'}));if(Number(audit.streams[0].nb_read_frames)!==36)throw Error('Realistic pilot frame count');console.log('ROCKETBOX_RENDER',JSON.stringify(pilot.rigs));console.log('ROCKETBOX_VIDEO',JSON.stringify(audit));report.realisticPilot={ok:true,rigs:pilot.rigs,video:audit,ikGate:{plantedMax,contactMax,gaitPass:plantedMax<=.035,contactPass:contactMax<=.045}};
   await page.selectOption('#characterStyle','realistic3d');await page.waitForFunction(()=>window.StudioAsset3D?.realisticReady===true&&document.querySelector('#status')?.textContent.includes('3D-модели загружены'),{timeout:30000});await page.waitForTimeout(400);if((await page.locator('#status').textContent()).includes('Ошибка рендера'))throw Error('Realistic user mode render failed');report.realisticPilot.userMode=true;console.log('ROCKETBOX_UI','realistic3d rendered');await page.selectOption('#characterStyle','asset3d');
 }catch(e){report.realisticPilot={ok:false,error:String(e)};console.log('ROCKETBOX_FAILURE',String(e));}
 if(report.version!==10)throw Error('Wrong asset renderer version '+report.version);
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
 // Bounded CPU-only motion proofs. These are deliberately NOT production
 // exports: 432x768 at six fps, same scene plans, actual Studio encoder.
 report.proofFormat={width:432,height:768,fps:6,duration:12,diagnostic:true};
 for(const [id,script] of cases){
  const started=Date.now();const result=await page.evaluate(async ({id,script})=>{
   const plan=window.MotionDirector.create(script,12,{graphic:true});
   const engine=new window.MotionEngine(document.createElement('canvas'),{duration:12,characterStyle:'asset3d',style:'amber',plan,captions:[],diagnosticProof:true});
   const v=await window.MotionOfflineExport.render(engine,{duration:12,width:432,fps:6,diagnostic:true});
   if(engine._rendererUsed!=='three-asset-v1')throw Error('Wrong renderer');
   const bytes=new Uint8Array(await v.blob.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
   return {base64:btoa(binary),frames:v.count,renderer:engine._rendererUsed,stats:{...window.StudioAsset3D.world().frameStats}};
  },{id,script});
  const name='diagnostic-'+id+'.webm';await writeFile(dest+'/'+name,Buffer.from(result.base64,'base64'));
  const p=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=width,height,nb_read_frames,avg_frame_rate:format=duration','-of','json',dest+'/'+name],{encoding:'utf8'}));
  const stream=p.streams[0];const proof={name,frames:Number(stream.nb_read_frames),width:stream.width,height:stream.height,fps:stream.avg_frame_rate,duration:p.format.duration,renderer:result.renderer,wallMs:Date.now()-started,stats:result.stats};
  if(proof.frames!==72||proof.width!==432||proof.height!==768||proof.fps!=='6/1')throw Error('Invalid diagnostic proof '+id);
  report.videos.push(proof);console.log('STUDIO_VIDEO_PROOF',JSON.stringify(proof));await writeFile(dest+'/report.json',JSON.stringify(report,null,2));
 }
 report.complete=report.videos.length===6&&report.errors.length===0;
 report.fullQualityVerified=false;
 // One non-diagnostic export through the same engine and encoder used by the customer.
 if(process.env.STUDIO_FULLHD_QA!=='0'&&report.realisticPilot?.userMode){try{
  const clock=Date.now();const hd=await page.evaluate(async()=>{
   await window.StudioAsset3D.prepareRealistic();const plan=window.MotionDirector.create('В офисе коллеги обсуждали проект. Друзья пожали руки.',6,{graphic:true});for(const scene of plan.scenes){scene.variant=0;scene.secondaryVariant=9;}
   const e=new window.MotionEngine(document.createElement('canvas'),{duration:6,characterStyle:'asset3d',style:'amber',plan,captions:[],realisticPilot:true,gaitExperiment:true});
   const v=await window.MotionOfflineExport.render(e,{duration:6,width:1080,fps:30,onProgress:(n,total)=>{if(n%30===1||n===total)console.log('FULLHD_PROGRESS '+n+'/'+total);}});
   const raw=new Uint8Array(await v.blob.arrayBuffer());let binary='';for(let i=0;i<raw.length;i+=8192)binary+=String.fromCharCode(...raw.subarray(i,i+8192));return {base64:btoa(binary),count:v.count,renderer:e._rendererUsed,codec:v.codec};
  });const name='realistic-fullhd.webm';await writeFile(dest+'/'+name,Buffer.from(hd.base64,'base64'));
  const p=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=width,height,nb_read_frames,avg_frame_rate:format=duration','-of','json',dest+'/'+name],{encoding:'utf8'})),v=p.streams[0];
  if(hd.count!==180||Number(v.nb_read_frames)!==180||v.width!==1080||v.height!==1920||v.avg_frame_rate!=='30/1'||Math.abs(Number(p.format.duration)-6)>.05||hd.renderer!=='three-asset-v1')throw Error('Invalid Full HD output '+JSON.stringify(p));
  report.fullQualityVerified=true;report.fullHD={name,frames:180,width:v.width,height:v.height,fps:v.avg_frame_rate,duration:p.format.duration,wallMs:Date.now()-clock,codec:hd.codec};console.log('ROCKETBOX_FULLHD',JSON.stringify(report.fullHD));
 }catch(e){report.fullHDError=String(e);console.log('ROCKETBOX_FULLHD_FAILURE',String(e));}}
}catch(e){report.errors.push(String(e.stack||e).slice(0,1800));console.log('STUDIO_VISUAL_FAILURE',String(e.stack||e).slice(0,1500));}
finally{if(browser)await browser.close().catch(()=>{});server.kill();await writeFile(dest+'/report.json',JSON.stringify(report,null,2));console.log('STUDIO_VISUAL_REPORT',JSON.stringify({version:report.version,samples:report.samples.length,videos:report.videos,complete:!!report.complete,fullQualityVerified:!!report.fullQualityVerified,fullHD:report.fullHD,fullHDError:report.fullHDError,errors:report.errors.slice(0,5)}));}
