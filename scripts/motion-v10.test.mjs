// V10 offline/free regression: cue planning, quality gate and scene continuity.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const scope={window:{},console};
vm.createContext(scope);
for(const path of ['motion-director.js','motion-soundscape.js','motion-quality.js']){
 vm.runInContext(readFileSync(new URL('../'+path,import.meta.url),'utf8'),scope,{filename:path,timeout:8000});
}
const director=scope.window.MotionDirector,sound=scope.window.MotionSoundscape,qa=scope.window.MotionQuality;
assert.ok(director.version>=9,'Director must support V9 scene contract');
assert.equal(sound.version,10);assert.ok(qa.version>=10,'Quality API retains V10 contract');
const plan={version:3,duration:12,scenes:[
 {index:0,mode:'letter',pose:'read',start:0,end:2.6,transition:'cut',title:'Тайный документ',text:'Письмо'},
 {index:1,mode:'phone',pose:'phone',start:2.6,end:5.1,transition:'dissolve',title:'Звонок',text:'Звонок'},
 {index:2,mode:'chase',pose:'run',start:5.1,end:8.8,transition:'slide',title:'Погоня',text:'Погоня'},
 {index:3,mode:'reveal',pose:'celebrate',start:8.8,end:12,transition:'wipe',title:'Разгадка',text:'Финал'}
]};
assert.equal(director.validate(plan),true);
const cues=sound.events(plan,12);
assert.ok(cues.length>=9,'Story should contain actionable SFX events');
for(const type of ['paper','ring','footstep','swish','impact'])assert.ok(cues.some(x=>x.type===type),'No '+type+' cue');
assert.ok(cues.every(x=>Number.isFinite(x.at)&&x.at>=0&&x.at<=12));
assert.ok(cues.every((x,i)=>i===0||x.at>=cues[i-1].at),'Cue timeline must be ordered');
assert.equal(JSON.stringify(cues),JSON.stringify(sound.events(plan,12)),'Offline sound planning must be deterministic');
const noSounds={...plan,scenes:plan.scenes.map(x=>({...x,mode:'portrait',pose:'gesture',transition:'cut'}))};
assert.equal(sound.events(noSounds,12).length,0,'No unrelated sound for neutral portraits');
const noContext=sound.schedule(null,null,cues,0,{level:'cinematic'});
assert.equal(noContext.scheduled,0);
const valid=qa.audit(plan,[{start:0,end:3,text:'Начало'}, {start:3,end:10,text:'Продолжение'}],12);
assert.ok(valid.ok);assert.equal(valid.errors.length,0);assert.equal(valid.scenes.length,4);
const withGap={...plan,scenes:plan.scenes.map(x=>({...x}))};
withGap.scenes[1].start=3.0;
const invalid=qa.audit(withGap);
assert.equal(invalid.ok,false);assert.match(invalid.errors.join(' '),/Пустой промежуток/);
const badEnd={...plan,scenes:plan.scenes.map(x=>({...x}))};badEnd.scenes.at(-1).end=11.2;
assert.equal(qa.audit(badEnd).ok,false,'Truncated video must fail preflight');
const warned=qa.audit(plan,[{start:0,end:13,text:'Текст за пределами ролика'}],16);
assert.equal(warned.ok,true);assert.ok(warned.warnings.length>=2);
assert.ok(qa.summary(valid).includes('4 сцен'));
const story='В старом архиве нашли письмо. Потом зазвонил телефон. Герой побежал по улице. В конце тайна раскрылась.';
const proposed=director.create(story,15);
assert.ok(director.validate(proposed));
assert.ok(qa.audit(proposed,[],15).ok);
const proposedCues=sound.events(proposed,15);
assert.ok(proposedCues.length>0);
console.log('V10 PASS: deterministic cue map, optional sound, structural gate, mismatch/gap failures and Russian storyboard.');
