import assert from 'node:assert/strict';
import {chooseAraCamera} from '../vendor/ara-pilot/runtime/camera-v17.mjs';
import {makeCineShots,selectCineCandidate,cineShotAt} from '../vendor/ara-pilot/runtime/cine-v22.mjs';
let count=0,passed=0;
const bounds={min:[-4,0,-4],max:[4,3.5,4]};
for(const span of [.7,1.4,3,6,9.5,30,60])for(const mode of ['auto','wide','medium','portrait'])for(const yaw of [0,Math.PI/2,Math.PI]){
 const shots=makeCineShots(span,mode,{dialogue:true,motions:['quaternius_ual1_walk_loop','auto']});
 assert.equal(shots[0].start,0);assert.equal(shots.at(-1).end,span);assert.ok(shots.length<=12);
 for(const shot of shots){
  assert.equal(cineShotAt(shots,shot.start).index,shot.index);assert.ok(shot.why);
  const poses=Array.from({length:5},(_,k)=>[-.6,.6].map((x,i)=>({head:[x+.025*k,1.64,.25],hip:[x+.025*k,.94,.25],foot:[x+.025*k,.08,.25],front:[Math.sin(yaw+.025*k),0,Math.cos(yaw+.025*k)]})));
  const a=selectCineCandidate(chooseAraCamera,poses,shot,9/16,bounds,[]);
  assert.ok(a);assert.deepEqual(a,selectCineCandidate(chooseAraCamera,poses,shot,9/16,bounds,[]));
  assert.ok(a.passed>=0&&a.passed<=5);passed+=a.passed;count++;
 }
}
console.log('PASS Cine V22 synthetic shot preflight',JSON.stringify({count,acceptedPoseSamples:passed}));
