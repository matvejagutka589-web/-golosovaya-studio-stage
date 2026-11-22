import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const logic=await readFile(new URL('../free-start/logic.js',import.meta.url),'utf8');
const runtime={window:{}};
runInNewContext(logic,runtime);
const core=runtime.window.__studioFreeBrowserCore;
const photo=i=>({type:'image/png',size:250000,name:'scene-'+i+'.png'});
const audio={type:'audio/wav',size:220500,name:'voice.wav'};
test('up to 30 still scenes are allowed, but 31 and oversized budgets are rejected',()=>{
 assert.equal(core.MAX_SCENES,30);
 assert.equal(core.MAX_VIDEO_SCENES,8);
 assert.equal(core.safeFiles(Array.from({length:30},(_,i)=>photo(i)),{audio,seconds:45}).sceneCount,30);
 assert.throws(()=>core.safeFiles(Array.from({length:31},(_,i)=>photo(i)),{audio,seconds:45}),/30 сцен/);
 const t=core.buildSceneTimeline(30,45,{rhythm:'hook'});
 assert.equal(t.segments.length,30);
 assert.equal(t.segments.at(-1).end,45);
 assert.ok(t.segments[0].end<3);
 assert.ok(t.segments.every(s=>s.length>=.35));
});
test('director makes local deterministic edits but never pretends to be AI semantics',()=>{
 const params={sceneCount:20,duration:38,script:'Почему произошло это событие? Всё было иначе!',videoCount:3};
 const p=core.suggestDirectorPlan({...params,style:'documentary'});
 const p2=core.suggestDirectorPlan({...params,style:'documentary'});
 assert.equal(JSON.stringify(p),JSON.stringify(p2));
 assert.equal(p.schema,'golosovaya-director-heuristic-v1');
 assert.equal(p.color,'archive');
 assert.equal(p.audioProfile,'clear');
 assert.equal(p.scenes,20);
 assert.equal(p.cuts.length,19);
 assert.ok(p.cuts.every((c,i)=>i===0||c>p.cuts[i-1]));
 assert.ok(p.notes.includes('не AI-генерация'));
 assert.notEqual(core.suggestDirectorPlan({...params,style:'dramatic'}).color,p.color);
 assert.equal(core.suggestDirectorPlan({...params,style:'modern'}).suggestedWhoosh,true);
});
test('offline plan guards invalid inputs and preserves short audio limits',()=>{
 assert.throws(()=>core.suggestDirectorPlan({sceneCount:31,duration:40}),/30 сцен/);
 assert.throws(()=>core.suggestDirectorPlan({sceneCount:3,duration:66}),/4–65/);
 assert.throws(()=>core.suggestDirectorPlan({sceneCount:3,duration:20,style:'magic'}),/стиль/);
 assert.throws(()=>core.suggestDirectorPlan({sceneCount:3,duration:20,script:'a'.repeat(7600)}),/длина/i);
});
test('pause-assisted subtitles move only near silence and retain original script',()=>{
 const rate=16000,duration=5.8,pcm=new Float32Array(rate*duration);
 for(let i=0;i<pcm.length;i++){
  const time=i/rate;
  pcm[i]=(time<2.7||time>3.0)?0.09*Math.sin(i*.15):0;
 }
 const buf={duration,sampleRate:rate,getChannelData:()=>pcm};
 const script='Первое предложение звучит здесь. Второе предложение звучит затем.';
 const orig=core.approximateCaptions(script,duration);
 const next=core.audioAwareCaptions(script,buf);
 assert.equal(next.length,orig.length);
 assert.equal(next.map(c=>c.text).join(' '),orig.map(c=>c.text).join(' '));
 assert.ok(next.every((c,i)=>c.end>c.start&&
  (i===0||next[i-1].end<=c.start+.001)));
 assert.throws(()=>core.audioAwareCaptions(script,{duration:5.8,sampleRate:0}),/озвучка/);
});
test('technical checklist does not claim aesthetic, copyright or word-alignment verification',()=>{
 const good=core.videoQualityChecklist({sceneCount:16,duration:32,fps:30,width:720,
  drawFps:29.1,hasMusic:true,hasSubtitles:true,videoCount:3});
 assert.equal(good.passed,true);
 assert.equal(good.aestheticVerified,false);
 assert.equal(good.wordAlignmentVerified,false);
 const poor=core.videoQualityChecklist({sceneCount:2,duration:40,fps:30,width:1080,
  drawFps:12,hasMusic:false,hasSubtitles:false,videoCount:0});
 assert.equal(poor.passed,false);
 assert.ok(poor.warnings.length>=2);
 assert.ok(poor.notes.some(x=>x.includes('1080p')));
 assert.throws(()=>core.videoQualityChecklist({sceneCount:3,duration:5,fps:60,width:720}),/качества/);
});
test('browser actually wires image masks, 1080, audio polish, grade, sfx, and autoplay director',async()=>{
 const html=await readFile(new URL('../free-start/index.html',import.meta.url),'utf8');
 const app=await readFile(new URL('../free-start/app.js',import.meta.url),'utf8');
 for(const id of ['director-style','auto-direct','director-summary','grade',
  'audio-profile','sfx','audio-aware','quality-report']){
  assert.ok(html.includes('id="'+id+'"'),'Missing #'+id);
 }
 assert.match(html,/value="1080"/);
 assert.match(app,/depthFiles=new WeakMap/);
 assert.match(app,/foreground=await bitmapOf\(depthFile,quality\)/);
 assert.match(app,/item\.foreground/);
 assert.match(app,/drawColorLook\(\)/);
 assert.match(app,/scheduleWhooshes\(audio,dest,activeTimeline,startAt\)/);
 assert.match(app,/createDynamicsCompressor\(\)/);
 assert.match(app,/core\.audioAwareCaptions\(script,voiceBuffer\)/);
 assert.match(app,/core\.suggestDirectorPlan\(/);
 assert.match(app,/core\.videoQualityChecklist\(/);
 assert.match(app,/selectedFiles\.slice\(\)/);
 assert.doesNotMatch(app,/\bfetch\s*\(\s*['"]\/api\//);
});
