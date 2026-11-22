import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,stat,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {parallaxArgs,runParallaxVideo,validPng} from '../parallax-video.mjs';

test('CPU portrait layer animation validates inputs and never calls provider',()=>{
 assert.throws(()=>parallaxArgs({originalPath:'../evil',foregroundPath:'/fg.png',outputPath:'/x.mp4',duration:4}),/Некорректные/);
 assert.throws(()=>parallaxArgs({originalPath:'/i.jpg',foregroundPath:'/fg.png',outputPath:'/x.mp4',duration:90}),/3 до 6/);
 const args=parallaxArgs({originalPath:'/input.jpg',foregroundPath:'/person.png',outputPath:'/output.mp4',duration:4});
 const graph=args[args.indexOf('-filter_complex')+1];
 assert.match(graph,/overlay=x=/);
 assert.match(graph,/boxblur=/);
 assert.match(graph,/format=yuv420p\[out\]/);
 assert.doesNotMatch(graph,/;,/);
 assert.ok(args.includes('libx264'));
 assert.ok(args.includes('30'));
 assert.equal(validPng(Buffer.alloc(6000)),false);
});
test('FFmpeg produces a real vertical 30fps MP4 with independently moving cutout',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'studio-parallax-'));
 const photo=path.join(dir,'portrait.jpg');
 const cutout=path.join(dir,'cutout.png');
 const out=path.join(dir,'portrait-animated.mp4');
 try{
  execFileSync('ffmpeg',[
   '-hide_banner','-y','-loglevel','error','-f','lavfi','-i',
   'testsrc2=size=720x1280:rate=1','-frames:v','1','-q:v','5',photo
  ],{timeout:15000});
  execFileSync('ffmpeg',[
   '-hide_banner','-y','-loglevel','error','-f','lavfi','-i',
   'color=c=black@0.0:s=720x1280:r=1',
   '-vf','format=rgba,drawbox=x=230:y=300:w=280:h=600:color=red@1:t=fill',
   '-frames:v','1',cutout
  ],{timeout:15000});
  assert.equal(validPng(await readFile(cutout)),true);
  const rendered=await runParallaxVideo({
   originalPath:photo,foregroundPath:cutout,outputPath:out,duration:3,timeoutMs:45000
  });
  assert.equal(rendered.width,720);
  assert.equal(rendered.height,1280);
  assert.equal(rendered.frames,90);
  const info=JSON.parse(execFileSync('ffprobe',[
   '-v','error','-show_entries','stream=width,height,avg_frame_rate,nb_frames:format=duration',
   '-of','json',out
  ]).toString());
  assert.equal(info.streams[0].width,720);
  assert.equal(info.streams[0].height,1280);
  assert.equal(info.streams[0].avg_frame_rate,'30/1');
  assert.equal(Number(info.streams[0].nb_frames),90);
  assert.ok(Number(info.format.duration)>2.8);
  assert.ok((await stat(out)).size>1500);
  const hashes=execFileSync('ffmpeg',[
   '-hide_banner','-v','error','-i',out,
   '-vf','fps=1','-an','-f','framemd5','-'
  ],{timeout:12000}).toString().split('\n')
  .filter(x=>/^\d+,/.test(x.trim()))
  .map(x=>x.split(',').at(-1).trim());
  assert.ok(new Set(hashes).size>1,'Video must show actual changing portrait/background layers');
 }finally{await rm(dir,{recursive:true,force:true});}
});
