import {chromium} from 'playwright-core';

const base=process.env.BASE_URL||'https://golosovaya.matvejagutka589.workers.dev/';
const executable=process.env.CHROMIUM_PATH||'/usr/bin/chromium';
const browser=await chromium.launch({headless:true,executablePath:executable,args:['--use-gl=swiftshader','--enable-webgl']});
const reports=[];
let failed=false;
try{
 for(const profile of [
  {name:'desktop',viewport:{width:1440,height:900},mobile:false},
  {name:'android-emulation',viewport:{width:393,height:851},mobile:true},
  {name:'compact-mobile',viewport:{width:320,height:740},mobile:true}
 ]){
  const context=await browser.newContext({viewport:profile.viewport,isMobile:profile.mobile,hasTouch:profile.mobile});
  const page=await context.newPage(),errors=[],ignoredErrors=[],requests=[];
  page.on('pageerror',error=>errors.push(String(error)));
  page.on('console',message=>{
   if(message.type()!=='error')return;
   const location=message.location()?.url||'';
   const text=message.text();
   if(location.includes('fonts.googleapis.com')||location.includes('/api/events'))ignoredErrors.push({text,location});
   else errors.push({text,location});
  });
  page.on('requestfailed',request=>{
   const url=new URL(request.url());
   const origin=new URL(base).origin;
   if(url.origin===origin&&!url.pathname.endsWith('/api/events'))requests.push(url.href+' :: '+(request.failure()?.errorText||'failed'));
  });
  const response=await page.goto(base,{waitUntil:'networkidle',timeout:90000});
  await page.locator('#hero-title').waitFor({state:'visible',timeout:15000});
  await page.locator('.voice-visual').waitFor({state:'visible',timeout:15000});
  await page.locator('#script').waitFor({state:'visible',timeout:15000});
  const before=await page.evaluate(()=>{
   const box=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
   const intersects=(a,b)=>a.x<b.right&&a.right>b.x&&a.y<b.bottom&&a.bottom>b.y;
   const nav=box(document.querySelector('.work-nav')),script=box(document.querySelector('#script')),actions=box(document.querySelector('.generate-row'));
   const visual=document.querySelector('.voice-visual'),wave=document.querySelector('.voice-wave span');
   return {
    title:document.title,
    accent:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
    widths:{client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth},
    heroVisible:!!document.querySelector('.hero-start')?.getClientRects().length,
    visualVisible:!!visual.getClientRects().length,
    waveformAnimation:getComputedStyle(wave).animationName,
    navOverScript:intersects(nav,script),
    actionsOverScript:intersects(actions,script),
    actionPosition:getComputedStyle(document.querySelector('.generate-row')).position,
    heroArrow:document.querySelector('.hero-start span')?.textContent.trim(),
    voiceOptions:document.querySelector('#voice-quick')?.options.length||0
   };
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  const reducedMotion=await page.evaluate(()=>({wave:getComputedStyle(document.querySelector('.voice-wave span')).animationName,glow:getComputedStyle(document.querySelector('.voice-visual'),'::before').animationName}));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('.hero-start').click();
  await page.locator('#script').fill('Тестовая строка для проверки интерфейса.');
  const editorCount=await page.locator('#count').innerText();
  const report={profile:profile.name,status:response?.status(),before,reducedMotion,editorCount,errors,ignoredErrors,requestFailures:requests};
  report.ok=report.status===200&&before.widths.client===before.widths.scroll&&before.accent.toLowerCase()==='#fe5101'&&before.heroVisible&&before.visualVisible&&before.waveformAnimation==='voice-wave'&&reducedMotion.wave==='none'&&reducedMotion.glow==='none'&&!before.navOverScript&&!before.actionsOverScript&&before.actionPosition==='static'&&before.heroArrow==='→'&&before.voiceOptions>0&&/\d/.test(editorCount)&&!errors.length&&!requests.length;
  if(!report.ok)failed=true;
  reports.push(report);
  await context.close();
 }
}finally{await browser.close();}
console.log(JSON.stringify(reports,null,2));
if(failed)process.exitCode=1;
