import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const raw=await readFile(new URL('../free-start/logic.js',import.meta.url),'utf8');
const runtime={window:{}};
runInNewContext(raw,runtime);
const core=runtime.window.__studioFreeBrowserCore;

test('audio-driven pacer paints a maximum of 30 unique frame slots each second',()=>{
 const scheduler=core.createFramePacer(30);
 let positive=0;
 for(let ms=0;ms<6000;ms+=10){
  if(scheduler.shouldPaint(ms/1000))positive++;
 }
 const m=scheduler.metrics(6);
 assert.equal(positive,180);
 assert.equal(m.expectedFrames,180);
 assert.equal(m.paintedFrames,180);
 assert.equal(m.skippedSlots,0);
 assert.equal(m.estimatedDrawFps,30);
 assert.equal(m.underpowered,false);
});
test('24fps capture produces 144 requests over six seconds, never 60fps',()=>{
 const scheduler=core.createFramePacer(24);
 for(let i=0;i<600;i++)scheduler.shouldPaint(i/100);
 const m=scheduler.metrics(6);
 assert.equal(m.paintedFrames,144);
 assert.equal(m.expectedFrames,144);
 assert.equal(m.estimatedDrawFps,24);
});
test('render cannot fabricate missing frames when browser stalls',()=>{
 const pacer=core.createFramePacer(30);
 for(let t=0;t<6;t+=0.053)pacer.shouldPaint(t);
 const m=pacer.metrics(6);
 assert.ok(m.paintedFrames<120);
 assert.ok(m.skippedSlots>45);
 assert.equal(m.underpowered,true);
 assert.ok(m.estimatedDrawFps<21);
});
test('invalid sample times do not corrupt counters and duplicate time slots are ignored',()=>{
 const p=core.createFramePacer(30);
 assert.equal(p.shouldPaint(-1),false);
 assert.equal(p.shouldPaint(NaN),false);
 assert.equal(p.shouldPaint(0),true);
 assert.equal(p.shouldPaint(0.01),false);
 assert.equal(p.shouldPaint(0.03),false);
 assert.equal(p.shouldPaint(0.04),true);
 assert.equal(p.metrics(1).paintedFrames,2);
 assert.throws(()=>core.createFramePacer(60),/24 или 30/);
 assert.throws(()=>p.metrics(-1),/длительность/);
});
test('UI drives rAF at frame slots, caches subtitle paintings, and never equates MP4 FPS with real frame count',async()=>{
 const app=await readFile(new URL('../free-start/app.js',import.meta.url),'utf8');
 const html=await readFile(new URL('../free-start/index.html',import.meta.url),'utf8');
 assert.match(app,/core\.createFramePacer\(fps\)/);
 assert.match(app,/canvas\.captureStream\(0\)/);
 assert.match(app,/pictureTrack\.requestFrame\(\)/);
 assert.match(app,/pictureStream=canvas\.captureStream\(fps\)/);
 assert.match(app,/if\(framePacer\.shouldPaint\(/);
 assert.match(app,/captionLayers\.get\(key\)/);
 assert.match(app,/captionLayers\.set\(key,layer\)/);
 assert.match(app,/captionLayers\.size>8/);
 assert.match(app,/frameStats\.underpowered/);
 assert.match(app,/const frameAt=Math\.min\(t,Math\.max\(0,duration-0\.001\)\)/);
 assert.match(app,/outputReady=!frameStats\?\.underpowered/);
 assert.match(html,/id="frame-health"/);
 assert.doesNotMatch(app,/ctx\.filter=/);
});
