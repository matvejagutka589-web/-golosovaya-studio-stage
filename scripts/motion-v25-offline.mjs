import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,join} from 'node:path';

import {execFileSync} from 'node:child_process';
const {chromium}=createRequire(import.meta.url)('/tmp/motion-v12-deps/node_modules/playwright-core');
const out=resolve('motion-v25-offline');await mkdir(out,{recursive:true});
// Isolated browser integration fixture. The HTTP converter uses real FFmpeg
// but does not claim to test deployed production authentication or routing.
const code='TEST_ONLY_MOTION_MP4_2026_11_24';
let requests=0;
const server=createServer(async(req,res)=>{
 try{
  if(req.url==='/api/video/motion-lab/convert'&&req.method==='POST'){
   assert.equal(req.headers['x-video-access'],code);
   assert.equal(req.headers['content-type'],'video/webm');
   const chunks=[];let length=0;
   for await(const c of req){length+=c.length;if(length>32*1024*1024)throw Error('oversize');chunks.push(c)}
   const file=join(out,'offline.webm');await writeFile(file,Buffer.concat(chunks));
   if(++requests===1){res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'test retry'}));return}
   const mp4=join(out,'offline.mp4');
   execFileSync('ffmpeg',['-v','error','-y','-i',file,'-c:v','libx264','-pix_fmt','yuv420p','-an',mp4],{timeout:120000});
   res.writeHead(200,{'Content-Type':'video/mp4'});res.end(await readFile(mp4));return;
  }
  const name=(req.url||'').slice(1);
  if(!/^motion-[a-z-]+\.(?:js|html)$/.test(name)){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':name.endsWith('.js')?'application/javascript':'text/html; charset=utf-8'});res.end(await readFile(resolve(name)));
 }catch(e){res.writeHead(500);res.end(String(e.message))}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({acceptDownloads:true,viewport:{width:430,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/motion-lab.html',{waitUntil:'load'});
 await page.locator('#script').fill('Друзья встретились в кафе. Они пожали руки. В конце оба улыбнулись.');
 await page.locator('#dur').fill('6');await page.locator('#apply').click();
 await page.locator('#autoMP4').click();
 assert.match(await page.locator('#status').innerText(),/код доступа/);
 assert.equal(requests,0);
 await page.locator('#access').fill(code);
 await page.locator('#autoMP4').click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('test retry'),{},{timeout:240000});
 assert.equal(requests,1);
 // Failed conversion retains a complete downloadable WebM and retries only FFmpeg.
 assert.equal(await page.locator('#result a').count(),1);
 const download=page.waitForEvent('download',{timeout:120000});
 await page.locator('#mp4').click();
 await page.getByText('Скачать готовый MP4',{exact:true}).click({timeout:120000});
 await (await download).saveAs(join(out,'downloaded.mp4'));
 assert.equal(requests,2);
 const file=join(out,'offline.webm');
 const probe=f=>JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_entries','format=duration','-of','json',f],{encoding:'utf8'}));
 const v=probe(file),track=v.streams.find(x=>x.codec_type==='video');
 assert.equal(Number(track.nb_read_frames),180);assert.equal(track.width,720);assert.equal(track.height,1280);
 assert.equal(track.avg_frame_rate,'30/1');assert.ok(Math.abs(Number(v.format.duration)-6)<.06);
 assert.equal(Number(probe(join(out,'downloaded.mp4')).streams[0].nb_read_frames),180);
 assert.deepEqual(errors,[]);
 console.log('PASS: one-click offline rendering, WebM preserved after converter failure, retry delivers 180-frame MP4.');
}finally{await browser.close();await new Promise(r=>server.close(r))}
