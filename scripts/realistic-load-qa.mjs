import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const base=process.env.BASE_URL||'http://127.0.0.1:4173/';
const executable=process.env.CHROMIUM_PATH||'/usr/bin/chromium';
const output=process.env.QA_OUTPUT||'qa-artifacts/realistic-selective-load.json';
const timeout=Number(process.env.QA_TIMEOUT||300000);
const direct=process.env.DIRECT_EDITOR==='1';
const browser=await chromium.launch({headless:true,executablePath:executable,args:['--use-gl=swiftshader','--enable-webgl']});
const context=await browser.newContext({viewport:{width:1280,height:900}});
const page=await context.newPage(),errors=[],pilotRequests=[];
await page.route('**/favicon.ico',route=>route.fulfill({status:204,body:''}));
page.on('pageerror',error=>errors.push(String(error)));
page.on('console',message=>{if(message.type()==='error')errors.push('console: '+message.text());});
page.on('response',response=>{const match=/\/studio-assets\/pilot\/([^/]+)\.glb$/.exec(new URL(response.url()).pathname);if(match)pilotRequests.push({name:match[1],status:response.status()});});
try{
 await page.goto(base,{waitUntil:'networkidle',timeout:90000});
 let frame;if(direct)frame=page.mainFrame();else{await page.locator('[data-view="video"]').first().click();const iframe=page.locator('#video-workspace');await iframe.waitFor({state:'visible'});for(let i=0;i<60&&!frame;i++){frame=page.frames().find(item=>item.url().includes('/video-editor/'));if(!frame)await page.waitForTimeout(500);}}
 if(!frame)throw Error('Video editor frame was not loaded');
 await frame.locator('#characterStyle').waitFor({state:'visible'});
 await frame.locator('#script').fill('В кабинете исследователь внимательно изучил письмо. Он поднял взгляд и спокойно улыбнулся.');
 await frame.locator('#apply').click();
 const started=Date.now();await frame.locator('#characterStyle').selectOption('realistic3d');
 const deadline=Date.now()+timeout;let status='';
 while(Date.now()<deadline){status=await frame.locator('#status').textContent();if(/Реалистичн.*загружен|Реалистичн.*готовы|Включён стабильный 3D|недоступна/.test(status))break;await frame.waitForTimeout(1000);}
 const state=await frame.evaluate(()=>({version:window.StudioAsset3D?.version,baseReady:window.StudioAsset3D?.realisticBaseReady,cast:window.StudioAsset3D?.realisticLoadState?.()||null}));
 const metrics=await frame.locator('#stage').evaluate(canvas=>{const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;let nonBlack=0,sum=0,min=255,max=0;for(let i=0;i<data.length;i+=4){const y=(data[i]+data[i+1]+data[i+2])/3;if(y>2)nonBlack++;sum+=y;min=Math.min(min,y);max=Math.max(max,y);}return {width:canvas.width,height:canvas.height,nonBlackRatio:nonBlack/(data.length/4),meanLuma:sum/(data.length/4),minLuma:min,maxLuma:max};});
 await mkdir('qa-artifacts',{recursive:true});
 await frame.locator('#stage').screenshot({path:'qa-artifacts/realistic-selective-preview.png'});
 const unique=[...new Map(pilotRequests.map(item=>[item.name,item])).values()];
 const cast=state.cast||{requested:[],loaded:[],pending:[]};
 const report={base,elapsedMs:Date.now()-started,status:status||await frame.locator('#status').textContent(),state,pilotRequests:unique,metrics,errors,pass:state.version===12&&state.baseReady&&cast.requested.length>0&&cast.requested.length<=2&&cast.loaded.length===cast.requested.length&&unique.length===cast.requested.length&&unique.every(item=>item.status===200)&&metrics.nonBlackRatio>.95&&!errors.length};
 await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(!report.pass)process.exitCode=1;
}finally{await browser.close();}
