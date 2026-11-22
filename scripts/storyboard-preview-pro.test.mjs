import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const script=await readFile(new URL('../free-start/logic.js',import.meta.url),'utf8');
const runtime={window:{}};
runInNewContext(script,runtime);
const core=runtime.window.__studioFreeBrowserCore;

test('portrait focal crop centers left or right subjects while staying within original photo',()=>{
 const cam=core.cameraMotion(1,.45,'cinematic');
 const left=core.focalCrop(1600,900,540,960,cam,{x:15,y:50});
 const mid=core.focalCrop(1600,900,540,960,cam,{x:50,y:50});
 const right=core.focalCrop(1600,900,540,960,cam,{x:85,y:50});
 assert.ok(left.sx<mid.sx&&mid.sx<right.sx);
 for(const v of [left,mid,right]){
  assert.ok(v.sx>=0&&v.sy>=0&&v.sw>0&&v.sh>0);
  assert.ok(v.sx+v.sw<=1600+1e-6);
  assert.ok(v.sy+v.sh<=900+1e-6);
  assert.ok(Math.abs(v.sw/v.sh-540/960)<1e-5);
 }
});
test('portrait photos have real Y composition movement and crop remains in bounds',()=>{
 const cam=core.cameraMotion(4,.9,'energetic');
 const top=core.focalCrop(720,1400,540,960,cam,{x:50,y:10});
 const bottom=core.focalCrop(720,1400,540,960,cam,{x:50,y:90});
 assert.ok(top.sy<bottom.sy);
 for(const v of [top,bottom])assert.ok(v.sy+v.sh<=1400+1e-6);
});
test('focal crop rejects bad camera and target dimensions rather than drawing blank scene',()=>{
 assert.throws(()=>core.focalCrop(0,900,540,960,{zoom:1.1,panX:.5,panY:.5}),/размер/);
 assert.throws(()=>core.focalCrop(900,900,540,960,{zoom:.5,panX:.5,panY:.5}),/камеры/);
 assert.throws(()=>core.focalCrop(900,900,540,960,{zoom:1.1,panX:.5,panY:.5},{x:300,y:50}),/внутри/);
});
test('individual outgoing transitions use deliberate overrides and preserve defaults',()=>{
 assert.equal(core.transitionAt(0,'dissolve',['cut','push']),'cut');
 assert.equal(core.transitionAt(1,'cut',['cut','push']),'push');
 assert.equal(core.transitionAt(2,'push',['auto','auto','auto']),'push');
 assert.equal(core.transitionAt(2,'dissolve',[]),'dissolve');
 assert.throws(()=>core.transitionAt(2,'cut',['auto','auto','unknown']),/переход/);
});
test('first-screen title animates in and out without fabricating its text',()=>{
 assert.equal(core.hookState(' ',.5),null);
 assert.equal(core.hookState('hello',0),null);
 assert.equal(core.hookState('hello',2.25),null);
 assert.equal(core.hookState('hello',.08).text,'hello');
 assert.equal(core.hookState('hello',1.1).opacity,1);
 assert.ok(core.hookState('hello',2.15).opacity<.4);
 assert.equal(core.hookState('<b>Visible text</b>',1.0).text,'Visible text');
 assert.ok(core.hookState('x'.repeat(200),1).text.length<=92);
});
test('offline signal monitor detects silence and near-full-scale clipping, bounded gain',()=>{
 const make=(signal)=>{
  const samples=Float32Array.from({length:48000},(_,i)=>signal(i));
  return {sampleRate:48000,duration:1,getChannelData:()=>samples};
 };
 const normal=core.analyzeVoiceSignal(make(i=>.14*Math.sin(i*.06)));
 const silence=core.analyzeVoiceSignal(make(()=>0));
 const hard=core.analyzeVoiceSignal(make(i=>i%2?1:-1));
 assert.equal(normal.silence,false);
 assert.equal(silence.silence,true);
 assert.equal(hard.clipping,true);
 assert.ok(normal.recommendedGain<=1.5&&normal.recommendedGain>=.35);
 assert.ok(hard.recommendedGain<=.95);
 assert.throws(()=>core.analyzeVoiceSignal({sampleRate:0,getChannelData:()=>[]}),/декодированный/);
});
test('real preview, video seek, subject focus and user-authored hook use the final renderFrame',async()=>{
 const html=await readFile(new URL('../free-start/index.html',import.meta.url),'utf8');
 const app=await readFile(new URL('../free-start/app.js',import.meta.url),'utf8');
 for(const id of ['storyboard-mirror','storyboard-scrub','storyboard-audio',
  'preview-build','preview-clear','preview-status','hook-text','storyboard-timestamp'])
  assert.ok(html.includes('id="'+id+'"'),'Missing #'+id);
 assert.match(app,/async function buildPreview\(\)/);
 assert.match(app,/function updatePreviewFrame\(/);
 assert.match(app,/renderFrame\(t,preview\.timeline,preview\.cues/);
 assert.match(app,/core\.focalCrop\(/);
 assert.match(app,/core\.transitionAt\(/);
 assert.match(app,/core\.hookState\(/);
 assert.match(app,/let hookLayerCache=null/);
 assert.match(app,/ctx\.drawImage\(layer,-layer\.width\/2,-layer\.height\/2\)/);
 assert.match(app,/shotOptions=new WeakMap/);
 assert.match(app,/voiceAnalysis=core\.analyzeVoiceSignal/);
 assert.match(app,/stopPreview\(\);\s*cancelled=false/);
 assert.doesNotMatch(app,/\bfetch\s*\(\s*['"]\/api\//);
});
