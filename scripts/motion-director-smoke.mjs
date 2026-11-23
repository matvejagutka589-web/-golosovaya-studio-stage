// Offline rule-based scene planner smoke test. Run with: node scripts/motion-director-smoke.mjs
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src=readFileSync(new URL('../motion-director.js',import.meta.url),'utf8');
const env={window:{}};vm.runInNewContext(src,env,{timeout:2500});
const director=env.window.MotionDirector;
const scripts=[
'В старом архиве нашли секретный документ. Солдат исчез, но историки узнали правду.',
'Мы вложили 1000 долларов в бизнес. Прибыль выросла до 3000, а потом появилась ошибка.',
'Два друга встретились. Один удивился, второй рассмеялся, затем они ушли домой.',
'Программист создал сайт и анимировал персонажа. Компьютер показал результат.'
];
const sequences=[];
for(const script of scripts){
 const plan=director.create(script,18);
 assert.ok(director.validate(plan));
 assert.equal(plan.scenes.at(-1).mode,'reveal');
 assert.ok(plan.scenes.slice(0,-1).every(s=>s.mode!=='reveal'));
 assert.ok(plan.scenes.every(s=>s.end>s.start));
 assert.equal(plan.duration,18);
 sequences.push(plan.scenes.map(s=>s.mode).join(','));
}
assert.equal(new Set(sequences).size,scripts.length,'Stories must not all look the same');
assert.ok(director.create(scripts[1],18).scenes.some(s=>s.metric),'Facts should be represented, not invented');
console.log('Motion Director V2 smoke passed:',sequences);