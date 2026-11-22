import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {CAMERA_MODES,cameraFilter} from '../camera-motion.mjs';
test('all free camera modes are validated and safe',()=>{
 assert.deepEqual(CAMERA_MODES,['none','push','pan','cinematic']);
 assert.equal(cameraFilter('none',0,20),'');
 assert.throws(()=>cameraFilter('cinematic',0,1),/длину/);
 assert.throws(()=>cameraFilter('premium',0,20),/Неизвестный/);
});
test('cinematic scenes receive six different safe image motion patterns',()=>{
 const motions=Array.from({length:6},(_,i)=>cameraFilter('cinematic',i,25));
 assert.equal(new Set(motions).size,6);
 for(const filter of motions){
  assert.match(filter,/zoompan=/);
  assert.match(filter,/s=720x1280:fps=30/);
  assert.doesNotMatch(filter,/[;\n\r]/);
 }
});
test('FFmpeg actually decodes/render all six cinematic camera filters at 30 fps',()=>{
 for(let i=0;i<6;i++){
  const vf='scale=900:1600,'+cameraFilter('cinematic',i,14)+'trim=duration=0.47,setpts=PTS-STARTPTS,fps=30,format=yuv420p';
  const output=execFileSync('ffmpeg',[
   '-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=900x1600:rate=30',
   '-frames:v','14','-vf',vf,'-an','-f','framemd5','-'
  ],{timeout:16000,maxBuffer:1024*1024}).toString();
  const frames=output.split('\n').filter(line=>/^\d+,/.test(line.trim()));
  assert.ok(frames.length>=12,'Motion '+i+' rendered only '+frames.length+' frames');
  assert.ok(new Set(frames.map(line=>line.split(',').at(-1))).size>=2,'Motion '+i+' is static');
 }
});
