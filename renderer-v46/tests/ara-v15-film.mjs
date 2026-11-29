import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import vm from 'node:vm';
import {validateAraFilm,araFilmBeat,araSelectionKey,araProofMatches} from '../vendor/ara-pilot/runtime/timeline-v15.mjs';
const ctx={window:{MotionEngine:{characterCount:32}}};
for(const p of ['web/video-editor/motion-director.js','web/video-editor/ara-director-v14.js'])vm.runInNewContext(await readFile(p,'utf8'),ctx);
const base='vendor/ara-pilot/pilot/',json=async p=>JSON.parse(await readFile(base+p,'utf8'));
const catalogs={cast:await json('cast/catalog.json'),motion:await json('motion-v12/catalog.json'),env:await json('environments-v13/catalog.json')};
let frames=0;
for(const duration of [6,18,30,60]){
 const f=ctx.window.AraDirectorV14.plan('В офисе бизнесмен объяснял задачу. В парке он побежал. В квартире повар говорил.',duration,catalogs,ctx.window.MotionDirector);
 validateAraFilm(f,duration);assert.ok(f.beats.length>=2);let last=-1,transitions=0;
 for(let i=0;i<duration*30;i++){
  const t=i/30,b=araFilmBeat(f,t);assert.ok(t>=b.start-.00001&&t<b.end);assert.ok(b.index>=last);
  if(b.index!==last){transitions++;last=b.index;}
  const p={renderer:'three-ara-pilot-v1',actors:b.cast,motions:b.motions,environmentId:b.environment,cameraMode:b.camera,episode:b.index,time:t,triangles:1};
  assert.ok(araProofMatches(p,b,t));assert.ok(!araProofMatches({...p,episode:-1},b,t));assert.ok(!araProofMatches({...p,time:t+1/30},b,t));frames++;
 }
 assert.equal(transitions,f.beats.length);assert.equal(araFilmBeat(f,duration).index,f.beats.length-1);assert.throws(()=>validateAraFilm({...f,beats:f.beats.slice(1)},duration));
}
const source=await readFile('web/video-editor/motion-offline-export.js','utf8');assert.match(source,/await window\.StudioAsset3D\.prepareAraFilmFrame\(film,i\/fps\)/);assert.match(source,/araProofMatches\(engine\._araPilotProof/);assert.match(source,/muxAraSpeech/);
console.log('PASS V15 timeline and frame identity proof',frames,'frames at 30 FPS (logical, not WebGL or encoded frames)');
