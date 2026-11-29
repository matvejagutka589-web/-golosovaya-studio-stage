import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const create=vm.runInNewContext((await readFile('scripts/ara-v21-audit.js','utf8'))+'\ncreateAraAudit');
let count=0;
for(const duration of [6,11,30,60]){
 const beats=[0,1,2].map(i=>({index:i,start:i*duration/3,end:(i+1)*duration/3,environment:'env_'+i,cast:['a','b'],motions:['auto','auto'],camera:'auto'}));
 const film={beats},n=duration*30,fps=30;
 const proof=i=>{const b=beats.find(b=>i/fps<b.end)||beats.at(-1);return {renderer:'three-ara-pilot-v1',episode:b.index,environmentId:b.environment,actors:b.cast,motions:b.motions,cameraMode:b.camera,time:i/fps,triangles:10,cameraAccepted:i%10!==0,travel:[]};};
 let a=create(film,n,fps);assert.throws(()=>a.record(0,{...proof(0),environmentId:'wrong'}));
 for(let i=0;i<n;i++){a.record(i,proof(i));count++;if(i===149||i===299){const p=a.snapshot();a=create(film,n,fps,JSON.parse(JSON.stringify(p)));}}
 const p=a.snapshot();assert.equal(p.checked,n);assert.equal(p.complete,true);assert.equal(p.episodes.reduce((s,e)=>s+e.frames,0),n);assert.equal(p.episodes.reduce((s,e)=>s+e.cameraWarnings,0),Math.ceil(n/10));assert.throws(()=>a.record(n,proof(n-1)));
 const bad=JSON.parse(JSON.stringify(p));bad.episodes[0].frames--;assert.throws(()=>create(film,n,fps,bad));
}
assert.equal(count,3210);console.log('PASS V21 audit: '+count+' logical frames, resume and corruption rejection; no GPU claim');
