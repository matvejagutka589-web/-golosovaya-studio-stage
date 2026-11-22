import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const code=await readFile(new URL('../free-start/logic.js',import.meta.url),'utf8');
const runtime={window:{}};runInNewContext(code,runtime);
const core=runtime.window.__studioFreeBrowserCore;
const photo=(name='still.png')=>({name,type:'image/png',size:500000});
const movie=(name='scene.mp4',size=3*1024*1024)=>({name,type:'video/mp4',size});
const voice={name:'voice.wav',type:'audio/wav',size:22050};
test('mixed photo and MP4 video scenes are accepted without changing duration guard',()=>{
 const mix=[photo(),movie(),photo('second.png')];
 const result=core.safeFiles(mix,{audio:voice,seconds:6});
 assert.equal(result.sceneCount,3);
 assert.equal(core.isVideoAsset(movie()),true);
 assert.equal(core.isVideoAsset({name:'scene.webm',type:'video/webm',size:200000}),true);
 assert.equal(core.isVideoAsset(photo()),false);
 assert.equal(core.planImages(3,6,2.6).index,1);
});
test('video sizes, media types and resource budgets stop unstable mobile renders',()=>{
 assert.throws(()=>core.safeFiles([movie('big.mp4',26*1024*1024)],{audio:voice}),/25 МБ/);
 assert.throws(()=>core.safeFiles(Array.from({length:9},(_,i)=>movie('v'+i+'.mp4')),{audio:voice}),/8 видеосцен/);
 assert.throws(()=>core.safeFiles([{name:'clip.mov',type:'video/quicktime',size:200000}],{audio:voice}),/Изображения/i);
 assert.throws(()=>core.safeFiles([movie('a.mp4',24*1024*1024),movie('b.mp4',24*1024*1024),movie('c.mp4',24*1024*1024),movie('d.mp4',24*1024*1024),movie('e.mp4',24*1024*1024),photo()],{audio:voice}),/120 МБ/);
 assert.throws(()=>core.safeFiles([photo()],{audio:voice,seconds:66}),/65 секунд/);
});
test('kinetic cue has time bounded highlighted word index, not fake speech recognition',()=>{
 const cues=[{start:1,end:3,text:'Очень важная историческая сцена'}];
 assert.equal(core.captionState(cues,.9),null);
 assert.equal(core.captionState(cues,1).wordIndex,0);
 assert.equal(core.captionState(cues,1.99).wordIndex,1);
 assert.equal(core.captionState(cues,2.8).wordIndex,3);
 assert.equal(core.captionState(cues,3),null);
 assert.equal(core.captionAt(cues,1.4),'Очень важная историческая сцена');
});
test('mixed-video UI includes safe transitions and no server uploading',async()=>{
 const app=await readFile(new URL('../free-start/app.js',import.meta.url),'utf8');
 const html=await readFile(new URL('../free-start/index.html',import.meta.url),'utf8');
 for(const id of ['transition','caption-style','motion','images','render'])
  assert.ok(html.includes('id="'+id+'"'));
 assert.match(html,/video\/mp4,video\/webm/);
 assert.match(app,/async function videoSceneOf\(file\)/);
 assert.match(app,/video\.muted=true/);
 assert.match(app,/video\.play\(\)/);
 assert.match(app,/core\.captionState\(cues,at\)/);
 assert.match(app,/transition==='push'/);
 assert.match(app,/transition==='dissolve'/);
 assert.match(app,/item\.kind==='video'/);
 assert.match(app,/if\(frameError\)throw frameError/);
 assert.doesNotMatch(app,/fetch\(\s*['"]\/api/);
});
