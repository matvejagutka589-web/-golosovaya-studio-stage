import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const {chromium}=createRequire(import.meta.url)('/tmp/motion-v12-deps/node_modules/playwright-core');
const out=resolve('motion-v25-offline');await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({acceptDownloads:true,viewport:{width:430,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(resolve('motion-lab.html')).href,{waitUntil:'load'});
 await page.locator('#script').fill('Друзья встретились в кафе. Они пожали руки. В конце оба улыбнулись.');
 await page.locator('#dur').fill('6');await page.locator('#apply').click();
 const downloaded=page.waitForEvent('download',{timeout:240000});
 // The link appears only after the encoder emits every expected frame.
 await page.locator('#offlineExport').click();
 await page.locator('#result a').waitFor({timeout:240000});
 await page.locator('#result a').click();
 const file=join(out,'offline.webm');await (await downloaded).saveAs(file);
 const probe=f=>JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_entries','format=duration','-of','json',f],{encoding:'utf8'}));
 const v=probe(file),track=v.streams.find(x=>x.codec_type==='video');
 assert.equal(Number(track.nb_read_frames),180);assert.equal(track.width,720);assert.equal(track.height,1280);
 assert.equal(track.avg_frame_rate,'30/1');assert.ok(Math.abs(Number(v.format.duration)-6)<.06);
 const mp4=join(out,'offline.mp4');
 execFileSync('ffmpeg',['-v','error','-y','-i',file,'-c:v','libx264','-pix_fmt','yuv420p','-an',mp4],{timeout:120000});
 assert.equal(Number(probe(mp4).streams[0].nb_read_frames),180);
 assert.deepEqual(errors,[]);
 console.log('V25 PASS: UI offline export, 180 frames, 30 FPS, 6 seconds and MP4 conversion.');
}finally{await browser.close()}
