// Pure local visual-storyboard QA for Motion V13: no speech model, audio, or paid services.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const sandbox={window:{},console};vm.createContext(sandbox);
for(const file of ['motion-director.js','motion-quality.js']){
 vm.runInContext(readFileSync(new URL('../'+file,import.meta.url),'utf8'),sandbox,{filename:file,timeout:10000});
}
const D=sandbox.window.MotionDirector,Q=sandbox.window.MotionQuality;
assert.equal(D.version,16);
assert.ok(Q.version>=12,'Quality API retains V12 contract');
const stories=[
 'В старом архиве исследователь нашёл письмо. Затем прочитал его. Потом побежал за преступником по тёмному переулку. Разгадка оказалась неожиданной.',
 'Два друга встретились в кафе. Они долго говорили. В конце друзья пожали друг другу руки и улыбнулись.',
 'Программист работал в лаборатории. Он получил важное сообщение на телефон. Затем открыл данные и объяснил результат.',
 'На вокзале стоял поезд. Пассажир вышел на перрон. Он отправился в парк и увидел старого знакомого. Потом они раскрыли загадку.'
];
for(const story of stories){
 const plan=D.create(story,18);
 assert.ok(D.validate(plan),'Storyboard remains valid');
 assert.equal(plan.scenes[0].composition.hook,true,'Opening scene must have a visually clear hook');
 assert.equal(plan.scenes.at(-1).composition.hook,false);
 assert.ok(plan.scenes.length>=3);
 for(const s of plan.scenes){
  const c=s.composition;
  assert.ok(Number.isFinite(c.horizontal)&&Math.abs(c.horizontal)<=24);
  assert.ok(Number.isFinite(c.vertical)&&Math.abs(c.vertical)<=12);
  assert.ok(Number.isFinite(c.tilt)&&Math.abs(c.tilt)<=.014);
  assert.ok(Number.isFinite(c.zoom)&&c.zoom>=1&&c.zoom<=1.06);
 }
 assert.equal(JSON.stringify(plan),JSON.stringify(D.create(story,18)),'Cinematography must be deterministic');
 assert.ok(Q.audit(plan,[]).ok,'Visual improvements must not invalidate timestamps');
}
// V14 emotional actions remain bound to their intended story beats (no voice required).
const emotionCases=[
 ['Он кивнул в знак согласия. После этого посмотрел на собеседника.', 'nod'],
 ['Он вздрогнул и отшатнулся, когда дверь открылась. В комнате стало тихо.', 'recoil'],
 ['Герой внимательно прислушался к шагам. Вдруг он понял, кто рядом.', 'listen']
];
for(const [story,pose] of emotionCases){
 const plan=D.create(story,14);
 assert.ok(D.validate(plan),'Emotional storyboard has valid scene boundaries: '+pose);
 const actions=plan.scenes.filter(x=>x.pose===pose);
 assert.ok(actions.length>0,'Director did not interpret the reaction: '+pose);
 assert.ok(actions.some(x=>x.mode==='portrait'),'Close-up should preserve face and action: '+pose);
}
// V13 near-plane camera metadata must remain deterministic across all visual plots.
for(const story of stories){
 const p=D.create(story,18);
 assert.ok(p.scenes.some(scene=>['track','drift'].includes(scene.camera)),'Visual plan needs camera movement');
 assert.ok(p.scenes.every(scene=>scene.composition&&Number.isFinite(scene.composition.horizontal)));
}
// Strong anti-repetition guarantee for hand-authored plans with two identical adjacent setups.
const originals=Array.from({length:4},(_,i)=>({index:i,mode:'dialogue',location:'cafe',
 camera:'drift',shot:'two-shot',pose:'gesture',start:i*2,end:(i+1)*2,title:'Разговор'}));
const copy=JSON.parse(JSON.stringify(originals));
D.composeShots(copy,18);
assert.deepEqual(copy.map(x=>x.mode),originals.map(x=>x.mode));
assert.deepEqual(copy.map(x=>x.pose),originals.map(x=>x.pose));
assert.deepEqual(copy.map(x=>x.start),originals.map(x=>x.start));
assert.notEqual(copy[0].camera,copy[1].camera,'Adjacent duplicate shots need camera variation');
assert.ok(copy[0].composition.horizontal*copy[1].composition.horizontal<=0,'Alternate camera framing in dialogue');
for(const x of copy)assert.ok(Math.abs(x.composition.horizontal)<=12,'Keep two actors within frame');
// Pure warning, not a hard failure or unsubstantiated quality claim.
const warningPlan={version:3,duration:8,scenes:originals.map(x=>({...x,transition:'cut'}))};
const audit=Q.audit(warningPlan,[]);
assert.ok(audit.ok,'A valid but monotonous storyboard may still export');
assert.ok(audit.warnings.some(x=>x.includes('повторяют одну композицию')),'Warning for visual repetition');
const originalIntro=JSON.parse(JSON.stringify(warningPlan));
originalIntro.scenes[0].end=5;
originalIntro.scenes[1].start=5;originalIntro.scenes[1].end=6;
originalIntro.scenes[2].start=6;originalIntro.scenes[2].end=7;
originalIntro.scenes[3].start=7;originalIntro.scenes[3].end=8;
assert.ok(Q.audit(originalIntro).warnings.some(x=>x.includes('Первый кадр')),'Long intro should be flagged');
console.log('MOTION V15 VISUAL PASS: four different plots, safe 2D framing, alternate compositions, visual-duplication audit.');
