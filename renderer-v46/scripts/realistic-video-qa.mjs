import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const base=process.env.BASE_URL||'http://127.0.0.1:4174/video-editor/';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist']});
const context=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:true});
const page=await context.newPage(),errors=[];await page.route('**/favicon.ico',route=>route.fulfill({status:204,body:''}));
// Keep local JS under test while optionally using an ephemeral cache of the
// exact production CC0/MIT assets on restricted CI machines.
if(process.env.ASSET_CACHE)await page.route('**/studio-assets/**',async route=>{const pathname=new URL(route.request().url()).pathname.replace(/^\/studio-assets\//,'');if(pathname.includes('..'))throw Error('Invalid asset path');const body=await readFile(join(process.env.ASSET_CACHE,pathname));await route.fulfill({status:200,body,contentType:pathname.endsWith('.json')?'application/json':pathname.endsWith('.jpg')?'image/jpeg':'model/gltf-binary'});});
page.on('pageerror',error=>errors.push(String(error)));page.on('console',message=>{if(message.type()==='error')errors.push('console: '+message.text());});
try{
 await page.goto(base,{waitUntil:'networkidle',timeout:90000});
 await page.locator('#script').fill(process.env.QA_SCRIPT||'В кабинете исследователь внимательно изучил письмо. Он поднял взгляд и спокойно улыбнулся.');
 const seconds=String(Number(process.env.QA_DURATION)||6);await page.locator('#dur').fill(seconds);await page.locator('#dur').dispatchEvent('change');await page.locator('#apply').click();
 await page.locator('#quality').selectOption('720',{force:true});await page.locator('#characterStyle').selectOption('realistic3d');
 await page.locator('#status').filter({hasText:/Реалистичн.*загружен|Реалистичн.*готовы/}).waitFor({timeout:120000});
 const started=Date.now();await page.locator('#offlineExport').click();
 const link=page.locator('#result a[download$=".webm"]');await link.waitFor({state:'visible',timeout:900000});
 const downloadPromise=page.waitForEvent('download');await link.click();const download=await downloadPromise;
 await mkdir('qa-artifacts',{recursive:true});const video=process.env.OUTPUT_VIDEO||'qa-artifacts/realistic-candidate-720p30.webm';await download.saveAs(video);
 const diagnostics=await page.evaluate(()=>({rendererProfile:window.StudioAsset3D?.world?.().profileSnapshot?.()||null,encoderMetrics:window.__lastOfflineMetrics||null}));
 const report={base,elapsedMs:Date.now()-started,status:await page.locator('#status').textContent(),href:await link.getAttribute('href'),suggestedFilename:download.suggestedFilename(),errors,video,...diagnostics,pass:!errors.length};
 await writeFile(process.env.OUTPUT_REPORT||'qa-artifacts/realistic-video-export-candidate.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(!report.pass)process.exitCode=1;
}finally{await browser.close();}
