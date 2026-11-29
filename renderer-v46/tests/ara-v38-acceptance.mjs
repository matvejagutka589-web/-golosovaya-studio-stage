// V38 acceptance test: run after preview runtime installation, before packaging.
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
function review(report){
 const fail=[],warnings=[],stats={frames:0,post:0,aligned:0,continuityCuts:0,maxJump:0};
 const check=(ok,label)=>{if(!ok)fail.push(label)};
 const count=report?.count,rows=report?.episodes;
 if(!report||report.version!==37||!Number.isInteger(count)||count<=0||!Array.isArray(rows)||!rows.length||report.fps!==30)return {status:'FAIL',fail:['V37, 30 FPS, nonempty report required'],warnings,stats};
 check(report.checked===count&&report.complete===true,'incomplete export');
 const positions=(p,cast)=>Array.isArray(p)&&p.length===cast.length&&new Set(p.map(v=>v?.id)).size===cast.length&&p.every(v=>v&&cast.includes(v.id)&&[v.x,v.z,v.yaw].every(Number.isFinite));
 const counters=['cameraWarnings','blockedTravelFrames','postFrames','postFallbackFrames','criticFrames','criticWarningFrames','poseWarningFrames','pixelSamples','pixelWarningSamples','physicalFrames','contactWarningFrames','gazeFrames','pointMissingFrames','speechCheckedFrames','silentMouthViolationFrames','speechUnavailableFrames','pointAlignedFrames','pointMisalignedFrames','pointTransitionFrames','pointRigMissingFrames'];
 for(const [i,e] of rows.entries()){
  const tag='episode '+i;
  check(e.episode===i&&Number.isInteger(e.frames)&&e.frames>=0&&e.expected===e.frames,tag+' frame count');
  if(!Number.isInteger(e.frames)||e.frames<1)continue;
  stats.frames+=e.frames;
  check(counters.every(k=>Number.isInteger(e[k])&&e[k]>=0&&e[k]<=e.frames),tag+' missing/invalid counters');
  check(e.speechCheckedFrames===e.frames&&e.speechUnavailableFrames===0&&e.silentMouthViolationFrames===0,tag+' speech proof');
  check(e.criticFrames===e.frames&&e.physicalFrames===e.frames,tag+' incomplete critic/physical proof');
  check(e.postFrames+e.postFallbackFrames===e.frames,tag+' incomplete post proof');stats.post+=e.postFrames||0;stats.aligned+=e.pointAlignedFrames||0;
  check(e.pointMissingFrames===0&&e.pointRigMissingFrames===0,tag+' missing gesture target/rig');
  if(e.pointMisalignedFrames)warnings.push(tag+' misaligned pointing: '+e.pointMisalignedFrames);
  for(const k of ['cameraWarnings','blockedTravelFrames','criticWarningFrames','poseWarningFrames','pixelWarningSamples','contactWarningFrames','postFallbackFrames'])if(e[k])warnings.push(tag+' '+k+': '+e[k]);
  check(Array.isArray(e.cast)&&e.cast.length===2,tag+' invalid cast');
  if(!Array.isArray(e.cast))continue;
  check(Array.isArray(e.garment)&&e.garment.length===2&&e.garment.every(v=>v&&e.cast.includes(v.actor)&&Number.isFinite(v.maxOffset)&&v.maxOffset>=0&&v.maxOffset<=.012),tag+' garment proof');
  check(!!e.humanSurface&&Number.isInteger(e.humanSurface.skin)&&e.humanSurface.skin>0&&Number.isInteger(e.humanSurface.hair)&&e.humanSurface.hair>0,tag+' surface proof');
  check(e.cineLight?.status==='active'&&e.cineLight.lightCount===3&&e.cineLight.additionalPasses===0,tag+' lighting proof');
  check(positions(e.continuity?.start,e.cast)&&positions(e.endPositions,e.cast),tag+' position proof');
  const prior=rows[i-1];
  if(prior?.frames&&prior.environment===e.environment&&Array.isArray(prior.cast)&&prior.cast.every(id=>e.cast.includes(id))&&positions(prior.endPositions,prior.cast)&&positions(e.continuity?.start,e.cast)){
   for(const p of e.continuity.start){const q=prior.endPositions.find(v=>v.id===p.id);const d=Math.hypot(p.x-q.x,p.z-q.z);stats.maxJump=Math.max(stats.maxJump,d);check(d<=.15,tag+' position discontinuity '+p.id);}
   stats.continuityCuts++;
  }
 }
 check(stats.frames===count,'total frame mismatch');
 if(stats.aligned===0)warnings.push('no successfully aligned pointing demonstrated; use a pointing test');
 if(stats.continuityCuts===0)warnings.push('no same-location continuity demonstrated');
 return {status:fail.length?'FAIL':warnings.length?'REVIEW':'PASS',fail,warnings,stats};
}
function runFixtures(create,review){
 let frames=0,tests=0;
 const ok=(x,label)=>{if(!x)throw Error(label);tests++;};
 for(const seconds of [30,60]){
  const fps=30,count=seconds*fps,beats=Array.from({length:seconds/3},(_,i)=>({index:i,start:i*3,end:(i+1)*3,environment:'env_apartment',cast:i%2?['b','a']:['a','b'],motions:['auto','auto'],camera:'medium'})),film={beats};
  function proof(i){
   const b=beats[Math.floor(i/90)],speaker=i%5===0?0:null,position=b.cast.map(id=>({id,x:id==='a'?-1:1,z:0,yaw:0}));
   return {renderer:'three-ara-pilot-v1',episode:b.index,time:i/fps,environmentId:b.environment,actors:b.cast,motions:b.motions,cameraMode:b.camera,triangles:100,cameraAccepted:true,travel:[],speaker,speechProof:b.cast.map((actor,j)=>({actor,channels:14,invalid:0,peak:j===speaker?.4:0,silent:j!==speaker,violation:false})),physical:[{contact:'bone-height',residual:0,point:i%90===40?{status:'aligned'}:null}],critic:{warnings:[],poseWarnings:[],pixels:i%30===0?{status:'sampled',warnings:[]}:null},post:{mode:'hdr-cine-v26'},garment:b.cast.map(actor=>({actor,maxOffset:.006})),look:{humanSurface:{skin:2,hair:2},cineLight:{status:'active',lightCount:3,additionalPasses:0}},continuity:{groupStart:0,priorBeats:b.index,start:position,position}};
  }
  let a=create(film,count,fps),uninterrupted=create(film,count,fps);
  for(let i=0;i<count;i++){const p=proof(i);a.record(i,p);uninterrupted.record(i,p);frames++;if(i%137===136){a=create(film,count,fps,JSON.parse(JSON.stringify(a.snapshot())));}}
  const p=a.snapshot();
  ok(JSON.stringify(p)===JSON.stringify(uninterrupted.snapshot()),'resume mismatch');
  ok(review(p).status==='PASS','valid report rejected '+JSON.stringify(review(p)));
  for(const mutation of [x=>x.checked--,x=>x.episodes[0].silentMouthViolationFrames=1,x=>x.episodes[0].pointMissingFrames=1,x=>x.episodes[0].humanSurface=null,x=>x.episodes[1].continuity.start=x.episodes[1].continuity.start.map(v=>({...v,x:v.x+1})),x=>x.episodes[0].physicalFrames--]){
   const bad=JSON.parse(JSON.stringify(p));mutation(bad);ok(review(bad).status==='FAIL','corruption accepted');
  }
  const bad=JSON.parse(JSON.stringify(p));bad.episodes[0].speechCheckedFrames--;let rejected=false;try{create(film,count,fps,bad)}catch{rejected=true;}ok(rejected,'checkpoint corruption accepted');
 }
 return {frames,tests};
}
if(process.argv[2]==='--report'){
 const report=JSON.parse(await readFile(process.argv[3],'utf8')),result=review(report);
 console.log(JSON.stringify(result,null,2));if(result.status==='FAIL')process.exitCode=1;
}else{
 const source=await readFile('web/video-editor/motion-offline-export.js','utf8');
 const start=source.indexOf('function validateSpeechProof('),end=source.indexOf('function exportWorld(options){',start);
 if(start<0||end<0)throw Error('V38 requires installed V37 audit');
 const create=vm.runInNewContext(source.slice(start,end)+'\ncreateAraAudit');
 const result=runFixtures(create,review);console.log('PASS V38 '+JSON.stringify(result)+' synthetic frames, not a video render');
}
