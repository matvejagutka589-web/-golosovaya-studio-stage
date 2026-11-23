import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {
 selectCommonsVideos,searchCommonsVideos,resolveCommonsVideo,
 downloadCommonsVideo,transcodeCommonsExcerpt,validateExtractWindow
} from '../free-commons-video.mjs';

const title='File:1961-04-19 First Pictures-Yuri Gagarin-selection.ogv';
const media=(name=title,{license='Public domain',
 mime='video/ogg',size=15000000,
 url='https://upload.wikimedia.org/wikipedia/commons/3/34/1961-04-19_First_Pictures-Yuri_Gagarin-selection.ogv'
}={})=>({title:name,imageinfo:[{mime,size,width:640,height:480,url,
 extmetadata:{LicenseShortName:{value:license},LicenseUrl:{value:'https://creativecommons.org/publicdomain/mark/1.0/'},
 Artist:{value:'<b>Universal Newsreel</b>'},ImageDescription:{value:'Gagarin at Moscow airport'}}}]});
test('video results accept explicit PD/CC BY and reject unsupported, hostile or oversized items',()=>{
 const entries=selectCommonsVideos({query:{pages:[
  media(),media('File:Cosmonaut.webm',{mime:'video/webm',license:'CC BY 4.0',
   url:'https://upload.wikimedia.org/wikipedia/commons/a/ab/Cosmonaut.webm'}),
  media('File:Russian_video.ogv',{license:'CC BY-SA 4.0'}),
  media('File:Too_large.ogv',{size:50*1024*1024}),
  media('File:Private_server.ogv',{url:'https://127.0.0.1/private.ogv'}),
  media('File:Unrelated_photo.jpg',{mime:'image/jpeg'}),
  media('File:Wrong_mime.ogv',{mime:'image/jpeg'})
 ]}});
 assert.equal(entries.length,2);
 assert.equal(entries[0].creator,'Universal Newsreel');
 assert.equal(entries[0].license,'Public domain');
 assert.equal(entries[1].attributionRequired,true);
 assert.ok(entries[0].sourceUrl.startsWith('https://commons.wikimedia.org/wiki/File:'));
});
test('search and exact title re-query Wikimedia while declining wrong license',async()=>{
 let query=null;
 const fetchImpl=async(url,opts)=>{
  query=new URL(url);
  assert.equal(query.host,'commons.wikimedia.org');
  assert.equal(opts.redirect,'error');
  assert.match(opts.headers['User-Agent'],/GolosovayaStudio/);
  return new Response(JSON.stringify({query:{pages:[media()]}}),{status:200});
 };
 const items=await searchCommonsVideos('Gagarin universal newsreel QA unique test 2026',{fetchImpl});
 assert.equal(items.length,1);
 assert.equal(query.searchParams.get('gsrnamespace'),'6');
 assert.match(query.searchParams.get('gsrsearch'),/filetype:video/);
 assert.equal((await resolveCommonsVideo(title,{fetchImpl})).title,title);
 await assert.rejects(resolveCommonsVideo('File:../secret.ogv',{fetchImpl}),/Недопустимое/);
 await assert.rejects(resolveCommonsVideo('File:Wrong_video.ogv',{fetchImpl}),/лицензия|отсутствует/);
 await assert.rejects(searchCommonsVideos('<script>alert(1)</script>',{fetchImpl}),/Запрос/);
});
test('download validates actual OGV/WebM binary and 36 MB max; no arbitrary hosts',async()=>{
 const item=selectCommonsVideos({query:{pages:[media()]}})[0];
 const ogg=Buffer.concat([Buffer.from('OggS'),Buffer.alloc(4000,0)]);
 const downloaded=await downloadCommonsVideo(item,{fetchImpl:async(u,opts)=>{
  assert.equal(new URL(u).host,'upload.wikimedia.org');
  assert.equal(opts.redirect,'error');
  return new Response(ogg,{status:200});
 }});
 assert.equal(downloaded.length,4004);
 await assert.rejects(downloadCommonsVideo({...item,downloadUrl:'https://evil.example/clip.ogv'},{
  fetchImpl:async()=>{throw Error('Invalid outbound network call');}
 }),/Недостоверный/);
 await assert.rejects(downloadCommonsVideo(item,{fetchImpl:async()=>new Response(Buffer.alloc(4000,0),{status:200})}),/не видеоконтейнер/);
 await assert.rejects(downloadCommonsVideo(item,{fetchImpl:async()=>new Response(ogg,{
  status:200,headers:{'content-length':String(40*1024*1024)}})}),/36 МБ/);
});
test('extract window bound rejects overly long footage or arbitrary clip position',()=>{
 assert.deepEqual(validateExtractWindow(2,4),{start:2,duration:4});
 assert.throws(()=>validateExtractWindow(101,4),/0–100/);
 assert.throws(()=>validateExtractWindow(0,12),/2–7/);
 assert.throws(()=>validateExtractWindow(-1,3),/0–100/);
});
test('real FFmpeg converts original WebM footage into silent H264 MP4 safely without paid API',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'studio-newsreel-'));
 const input=path.join(dir,'footage.webm'),output=path.join(dir,'four-second.mp4');
 try{
  const enc=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',
   '-f','lavfi','-i','testsrc2=size=320x240:rate=30:duration=4',
   '-f','lavfi','-i','sine=frequency=350:duration=4',
   '-c:v','libvpx','-deadline','realtime','-cpu-used','5','-c:a','libopus','-shortest',input],
   {timeout:35000});
  assert.equal(enc.status,0,String(enc.stderr));
  const converted=await transcodeCommonsExcerpt(input,output,{startSeconds:0.3,clipSeconds:3.2});
  assert.equal(converted.format,'mp4');
  assert.equal(converted.originalSoundRemoved,true);
  assert.equal(converted.aiCalls,0);
  const p=spawnSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',output],{encoding:'utf8'});
  assert.equal(p.status,0,p.stderr);
  const m=JSON.parse(p.stdout);
  assert.equal(m.streams.length,1,'historical video soundtrack must not override licensed music and narration');
  assert.equal(m.streams[0].codec_name,'h264');
  assert.equal(m.streams[0].height,480);
  assert.equal(m.streams[0].width,640);
  assert.ok(Number(m.format.duration)>=2.8&&Number(m.format.duration)<=3.3);
  assert.ok(Number(m.format.size)>6000);
 }finally{await rm(dir,{force:true,recursive:true});}
});
test('site requires manual source review and cannot auto-replace uploads',async()=>{
 const {readFile}=await import('node:fs/promises');
 const server=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
 const html=await readFile(new URL('../video.html',import.meta.url),'utf8');
 const ui=await readFile(new URL('../free-commons-ui.js',import.meta.url),'utf8');
 const docker=await readFile(new URL('../Dockerfile',import.meta.url),'utf8');
 assert.match(server,/confirmedHistoricalContext!==true/);
 assert.match(server,/if\(previous&&body\.replace!==true\)/);
 assert.match(server,/originalAudioRemoved:true/);
 assert.match(server,/duration<1\.9\|\|duration>7\.4/);
 assert.match(html,/id="commons-video-results"/);
 assert.match(html,/id="commons-video-search"/);
 assert.match(ui,/check\.checked/);
 assert.match(ui,/confirmedHistoricalContext:true/);
 assert.match(docker,/free-commons-video\.mjs/);
});


test('newsreel daily budget is separate from exhausted photo searches/imports',async()=>{
 const {readFile}=await import('node:fs/promises');
 const server=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
 const begin=server.indexOf("if(pathname.startsWith('/api/video/free/commons-video/'))");
 const end=server.indexOf("if(pathname.startsWith('/api/video/free/commons/'))",begin+1);
 assert.ok(begin>0&&end>begin,'Both independently authenticated archive routes exist');
 const movie=server.slice(begin,end),photos=server.slice(end);
 assert.match(server,/let commonsDay=\{day:'',searches:0,imports:0\};/);
 assert.match(server,/let commonsVideoDay=\{day:'',searches:0,imports:0\};/);
 assert.match(movie,/commonsVideoDay\.imports\+\+/);
 assert.match(movie,/commonsVideoDay\.searches\+\+/);
 assert.doesNotMatch(movie,/commonsDay\./);
 assert.match(photos,/commonsDay\.imports\+\+/);
 assert.match(photos,/commonsDay\.searches\+\+/);
});


test('editorial full-vertical newsreel close-up requires explicit opt-in and leaves other clips untouched',async()=>{
 const {readFile}=await import('node:fs/promises');
 const server=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
 const ui=await readFile(new URL('../free-commons-ui.js',import.meta.url),'utf8');
 const html=await readFile(new URL('../video.html',import.meta.url),'utf8');
 assert.match(server,/body\.framingMode==='fill'\?'fill':'preserve'/);
 assert.match(server,/clips\[i\]\.source==='commons-video'&&clips\[i\]\.videoFramingMode==='fill'/);
 assert.match(server,/if\(body\.framingMode!==undefined&&!/);
 assert.match(ui,/byId\('commons-video-fill'\)\?\.checked\?'fill':'preserve'/);
 assert.match(html,/<input id="commons-video-fill" type="checkbox"/);
 assert.doesNotMatch(html,/<input id="commons-video-fill" type="checkbox" checked/);
});
