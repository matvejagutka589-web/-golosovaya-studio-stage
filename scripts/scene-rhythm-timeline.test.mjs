import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const coreScript=await readFile(new URL('../free-start/logic.js',import.meta.url),'utf8');
const runtime={window:{}};
runInNewContext(coreScript,runtime);
const core=runtime.window.__studioFreeBrowserCore;

const round=n=>Math.round(n*1000)/1000;
test('hook pace has a fast opening and fills the exact voice length',()=>{
 const plan=core.buildSceneTimeline(10,40,{rhythm:'hook'});
 assert.equal(plan.segments.length,10);
 assert.equal(plan.segments[0].start,0);
 assert.equal(plan.segments[9].end,40);
 assert.ok(plan.segments[0].end<2.5,'opening should be short, not a 4sec slide');
 assert.ok(plan.segments[1].end<5.5,'second scene still fast');
 assert.ok(plan.segments.every(x=>x.length>=0.35&&x.end>x.start));
 assert.ok(plan.segments.every((x,i)=>i===0||round(plan.segments[i-1].end)===round(x.start)));
 assert.ok(plan.segments[8].length>plan.segments[0].length);
});
test('individual seconds stay exact and auto scenes consume only remaining audio',()=>{
 const timeline=core.buildSceneTimeline(3,6,{
  rhythm:'dynamic',seconds:['1.50',null,'1.50']
 });
 assert.deepEqual(Array.from(timeline.segments.map(s=>round(s.length))),[1.5,3,1.5]);
 assert.equal(core.planSceneTimeline(timeline,0).index,0);
 assert.equal(core.planSceneTimeline(timeline,1.49).index,0);
 assert.equal(core.planSceneTimeline(timeline,1.5).index,1);
 assert.equal(core.planSceneTimeline(timeline,3.5).index,1);
 assert.equal(core.planSceneTimeline(timeline,4.5).index,2);
 assert.equal(core.planSceneTimeline(timeline,6).index,2);
 assert.equal(core.planSceneTimeline(timeline,6).progress,1);
});
test('crossfades respect small scenes, while cut can ignore pre-roll',()=>{
 const timeline=core.buildSceneTimeline(4,4,{rhythm:'balanced'});
 const cue=core.planSceneTimeline(timeline,0.85);
 assert.ok(cue.fade>0&&cue.fade<1);
 assert.equal(cue.next,1);
 assert.equal(core.planSceneTimeline(timeline,0.85,0).fade,0);
 const exact=core.planSceneTimeline(timeline,1);
 assert.equal(exact.index,1);
 assert.equal(exact.fade,0);
});
test('invalid seconds fail rather than trim narration, overlap scenes or lose audio',()=>{
 assert.throws(()=>core.buildSceneTimeline(3,6,{seconds:[3.5,2.5,2.5]}),/превышают|совпадать/);
 assert.throws(()=>core.buildSceneTimeline(3,6,{seconds:[1,1,1]}),/совпадать/);
 assert.throws(()=>core.buildSceneTimeline(3,6,{seconds:[3,3,null]}),/превышают/);
 assert.throws(()=>core.buildSceneTimeline(3,6,{seconds:['1,50']}),/только секунды/);
 assert.throws(()=>core.buildSceneTimeline(3,6,{seconds:[0.1]}),/0,35/);
 assert.throws(()=>core.buildSceneTimeline(3,6,{rhythm:'unknown'}),/ритм/);
 assert.throws(()=>core.buildSceneTimeline(11,40),/сцен/);
 assert.throws(()=>core.buildSceneTimeline(3,70),/озвучка/i);
 assert.throws(()=>core.planSceneTimeline(null,0),/шкалу/);
 assert.throws(()=>core.planSceneTimeline(core.buildSceneTimeline(3,8),-1),/время/);
});
test('cinematic, documentary, dynamic and portrait camera modes give safe crop paths',()=>{
 const modes=['cinematic','gentle','energetic','documentary'];
 const starts=modes.map(style=>core.cameraMotion(1,0,style));
 const ends=modes.map(style=>core.cameraMotion(1,1,style));
 assert.equal(new Set(starts.map((v,i)=>v.zoom+':'+ends[i].zoom)).size,4);
 for(const style of modes){
  for(const p of [0,.1,.45,.8,1]){
   const v=core.cameraMotion(2,p,style);
   assert.ok(v.zoom>=1&&v.zoom<1.25);
   assert.ok(v.panX>=0&&v.panX<=1);
   assert.ok(v.panY>=0&&v.panY<=1);
  }
 }
 assert.equal(core.cameraMotion(2,.8,'energetic',true).panX,.5);
 assert.throws(()=>core.cameraMotion(1,.2,'unknown'),/стиль/);
});
test('browser editor binds seconds per uploaded File so reordering keeps its own duration',async()=>{
 const html=await readFile(new URL('../free-start/index.html',import.meta.url),'utf8');
 const js=await readFile(new URL('../free-start/app.js',import.meta.url),'utf8');
 assert.match(html,/id="rhythm"/);
 assert.match(html,/value="hook" selected/);
 assert.match(html,/id="timeline-summary"/);
 assert.match(html,/value="energetic"/);
 assert.match(html,/value="documentary"/);
 assert.match(js,/sceneSeconds=new WeakMap/);
 assert.match(js,/sceneSeconds\.set\(file,v\)/);
 assert.match(js,/sceneSeconds\.get\(file\)/);
 assert.match(js,/core\.buildSceneTimeline\(photos\.length,duration/);
 assert.match(js,/core\.planSceneTimeline\(timeline/);
 assert.match(js,/core\.cameraMotion\(index,progress/);
 assert.match(js,/renderFrame\(0,activeTimeline,cues/);
 assert.match(js,/renderFrame\(Math\.min\(t,duration\),activeTimeline,cues/);
});
