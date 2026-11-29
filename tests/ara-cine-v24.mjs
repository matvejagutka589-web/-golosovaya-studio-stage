import assert from 'node:assert/strict';
import {routeClear,pathLength,pathAt,chooseBakedRoute,freeFloorTriangles} from '../scripts/ara-cine-v24-path.mjs';
import baked from '../vendor/ara-pilot/runtime/recast-v24-routes.mjs';
import {readFile} from 'node:fs/promises';
const bounds={min:[-4,-4],max:[4,4]},obstacles=[{min:[-.5,-.5],max:[.5,.5]}],start=[-2,0],p=[start,[-1,1],[1,1],[2,0]];
assert.ok(routeClear(p,bounds,obstacles));assert.equal(routeClear([start,[2,0]],bounds,obstacles),false);
const r=chooseBakedRoute([[start,[2,0]],p],start,[1,0],bounds,obstacles,1.3,7);assert.equal(r.source,'recast-baked');
for(let i=0;i<=300;i++){const v=pathAt(r.points,r.length*i/300);assert.ok(routeClear([v.position,v.position],bounds,obstacles));}
const mesh=freeFloorTriangles(bounds,obstacles);assert.ok(mesh.indices.length>0&&mesh.indices.length%6===0);
const status=JSON.parse(await readFile('vendor/ara-pilot/pilot/recast-v24-status.json','utf8'));
if(status.state==='PASS'){assert.equal(baked.stats.environments,15);assert.ok(baked.stats.routes>0);}else{assert.equal(status.state,'BLOCKED');assert.equal(baked.backend,'fallback-v18');}
console.log('Cine V24 route adapter PASS; actual Recast status '+status.state);
