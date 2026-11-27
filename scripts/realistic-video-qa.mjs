import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const base=process.env.BASE_URL||'http://127.0.0.1:4174/video-editor/';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-gl=swiftshader','--enable-webgl']});
const context=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:true});
const page=await context.newPage(),errors=[];await page.route('**/favicon.ico',route=>route.fulfill({status:204,body:''}));
page.on('pageerror',error=>errors.push(String(error)));page.on('console',message=>{if(message.type()==='error')errors.push('console: '+message.text());});
try{
 await page.goto(base,{waitUntil:'networkidle',timeout:90000});
 await page.locator('#script').fill('В кабинете исследователь внимательно изучил письмо. Он поднял взгляд и спокойно улыбнулся.');
 await page.locator('#dur').fill('6');await page.locator('#dur').dispatchEvent('change');await page.locator('#apply').click();
 await page.locator('#quality').selectOption('720',{force:true});await page.locator('#characterStyle').selectOption('realistic3d');
 await page.locator('#status').filter({hasText:/Реалистичн.*загружен|Реалистичн.*готовы/}).waitFor({timeout:120000});
 const started=Date.now();await page.locator('#offlineExport').click();
 const link=page.locator('#result a[download$=".webm"]');await link.waitFor({state:'visible',timeout:900000});
 const downloadPromise=page.waitForEvent('download');await link.click();const download=await downloadPromise;
 await mkdir('qa-artifacts',{recursive:true});const video='qa-artifacts/realistic-baseline-720p30.webm';await download.saveAs(video);
 const report={base,elapsedMs:Date.now()-started,status:await page.locator('#status').textContent(),href:await link.getAttribute('href'),suggestedFilename:download.suggestedFilename(),errors,video,pass:!errors.length};
 await writeFile('qa-artifacts/realistic-video-export.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(!report.pass)process.exitCode=1;
}finally{await browser.close();}
