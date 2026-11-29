import {chromium} from 'playwright-core';

const base=process.env.BASE_URL||'https://golosovaya.matvejagutka589.workers.dev/';
const executable=process.env.CHROMIUM_PATH||'/usr/bin/chromium';
const browser=await chromium.launch({headless:true,executablePath:executable,args:['--use-gl=swiftshader','--enable-webgl']});
const reports=[];
let failed=false;
try{
 for(const profile of [
  {name:'desktop',viewport:{width:1440,height:900},mobile:false},
  {name:'android-emulation',viewport:{width:393,height:851},mobile:true}
 ]){
  const context=await browser.newContext({viewport:profile.viewport,isMobile:profile.mobile,hasTouch:profile.mobile});
  const page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',error=>errors.push(String(error)));
  page.on('console',message=>{if(message.type()==='error')errors.push('console: '+message.text());});
  page.on('requestfailed',request=>requests.push(request.url()+' :: '+(request.failure()?.errorText||'failed')));
  const response=await page.goto(base,{waitUntil:'networkidle',timeout:90000});
  await page.locator('[data-view="video"]').first().click();
  const frame=page.frameLocator('#video-workspace');
  await frame.locator('#characterStyle').waitFor({state:'visible',timeout:30000});
  const widths=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));
  const report={profile:profile.name,status:response?.status(),widths,style:await frame.locator('#characterStyle').inputValue(),canvas:await frame.locator('#stage').evaluate(el=>({width:el.width,height:el.height})),errors,requestFailures:requests};
  report.ok=report.status===200&&widths.scroll===widths.client&&report.canvas.width===432&&report.canvas.height===768&&!errors.length&&!requests.length;
  if(!report.ok)failed=true;
  reports.push(report);
  await context.close();
 }
}finally{await browser.close();}
console.log(JSON.stringify(reports,null,2));
if(failed)process.exitCode=1;
