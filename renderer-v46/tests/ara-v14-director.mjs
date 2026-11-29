import assert from 'node:assert/strict';
import vm from 'node:vm';import {readFile} from 'node:fs/promises';
const ctx={window:{MotionEngine:{characterCount:32}}};
for(const p of ['web/video-editor/motion-director.js','web/video-editor/ara-director-v14.js'])vm.runInNewContext(await readFile(p,'utf8'),ctx);
const {MotionDirector,AraDirectorV14}=ctx.window;
const base='vendor/ara-pilot/pilot/',json=async p=>JSON.parse(await readFile(base+p,'utf8'));
const catalogs={cast:await json('cast/catalog.json'),motion:await json('motion-v12/catalog.json'),env:await json('environments-v13/catalog.json')};
const C=new Set(catalogs.cast.characters.map(a=>a.id)),M=new Set(catalogs.motion.clips.map(a=>a.id)),E=new Set(catalogs.env.environments.map(a=>a.id));
const cases=[
 ['В больнице врач объяснял лечение медсестре. Он кивнул.','the-doctor','env_hospital'],
 ['В лесу фотограф шёл по тропинке. Он задумался.','the-photographer','env_forest'],
 ['На складе детектив осмотрел предмет. Затем он побежал.','detective','env_warehouse'],
 ['В школе школьница читала книгу. Она улыбнулась.','the-schoolgirl','env_school'],
 ['В офисе бизнесмен объяснял задачу. В парке он побежал.','the-corporate-high-flier','env_office'],
 ['В квартире повар говорил. Затем он поклонился.','the-chef','env_apartment']
];
let count=0;
for(const [text,actor,place] of cases)for(const seconds of [6,18,30,60]){
 const p=AraDirectorV14.plan(text,seconds,catalogs,MotionDirector);const q=AraDirectorV14.plan(text,seconds,catalogs,MotionDirector);assert.equal(JSON.stringify(p),JSON.stringify(q));
 assert.equal(p.beats[0].cast[0],actor);assert.equal(p.beats[0].environment,place);assert.equal(p.beats[0].start,0);assert.equal(p.beats.at(-1).end,seconds);
 for(const [i,b] of p.beats.entries()){assert.ok(b.cast.every(x=>C.has(x)));assert.ok(b.cast[0]!==b.cast[1]);assert.ok(b.motions.every(x=>x==='auto'||M.has(x)));assert.ok(E.has(b.environment));assert.ok(b.end>b.start);if(i)assert.equal(b.start,p.beats[i-1].end);}
 count++;
}
const p=AraDirectorV14.plan(cases[4][0],30,catalogs,MotionDirector);assert.equal(p.beats.at(-1).environment,'env_park');assert.equal(p.beats.at(-1).cast[0],'the-corporate-high-flier');
assert.throws(()=>AraDirectorV14.plan('',6,catalogs,MotionDirector),/сценарий/);
assert.throws(()=>AraDirectorV14.plan('Тест',6,{...catalogs,cast:{characters:[]}},MotionDirector),/Каталоги/);
console.log('PASS V14',count,'semantic storyboard cases with actual catalogs; no render claim');
