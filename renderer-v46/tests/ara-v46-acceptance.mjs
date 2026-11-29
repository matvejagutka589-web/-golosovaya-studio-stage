// V46 technical acceptance. Never treat synthetic fixtures or a JSON report as visual approval.
import {readFile} from 'node:fs/promises';
export function review(report,{minSeconds=30,maxSeconds=60,requireDialogue=true,requireTravel=true}={}){
 const fail=[],warnings=[],stats={frames:0,spokenFrames:0,activeMouthFrames:0,travelFrames:0,alignedPointFrames:0,continuityCuts:0,maxJump:0};
 const check=(v,l)=>{if(!v)fail.push(l);};
 if(!report||report.version!==46||report.fps!==30||!Number.isInteger(report.count)||report.count<minSeconds*30||report.count>maxSeconds*30||!Array.isArray(report.episodes)||!report.episodes.length)return {status:'FAIL',fail:['Expected V46 report, 30 FPS, duration in requested range'],warnings,stats};
 check(report.checked===report.count&&report.complete===true,'incomplete export');
 const profile=report.visualProfile;check(['v45-candidate','v40-baseline'].includes(profile),'unknown profile');
 const positions=(p,cast)=>Array.isArray(p)&&p.length===cast.length&&new Set(p.map(v=>v?.id)).size===cast.length&&p.every(v=>v&&cast.includes(v.id)&&[v.x,v.z,v.yaw].every(Number.isFinite));
 const counters=['cameraWarnings','blockedTravelFrames','postFrames','postFallbackFrames','criticFrames','criticWarningFrames','poseWarningFrames','pixelSamples','pixelWarningSamples','physicalFrames','contactWarningFrames','gazeFrames','pointMissingFrames','speechCheckedFrames','silentMouthViolationFrames','speechUnavailableFrames','pointAlignedFrames','pointMisalignedFrames','pointTransitionFrames','pointRigMissingFrames','travelMovedFrames','speakingFrames','activeMouthFrames'];
 let end=0;
 for(const [i,e] of report.episodes.entries()){
  const tag='episode '+i;
  if(!e||typeof e!=='object'){fail.push(tag+' invalid row');continue;}
  check(e.episode===i&&Number.isInteger(e.frames)&&e.frames>0&&e.expected===e.frames,tag+' frame count');
  check(Number.isFinite(e.start)&&Number.isFinite(e.end)&&Math.abs(e.start-end)<.001&&e.end>e.start,tag+' timeline');
  end=e.end;
  if(!Number.isInteger(e.frames)||e.frames<1)continue;
  stats.frames+=e.frames;
  check(counters.every(k=>Number.isInteger(e[k])&&e[k]>=0&&e[k]<=e.frames),tag+' missing/invalid counters');
  check(e.speechCheckedFrames===e.frames&&e.speechUnavailableFrames===0&&e.silentMouthViolationFrames===0,tag+' speech proof');
  check(e.activeMouthFrames<=e.speakingFrames&&e.speakingFrames<=e.speechCheckedFrames,tag+' active speech counters');
  stats.spokenFrames+=e.speakingFrames||0;stats.activeMouthFrames+=e.activeMouthFrames||0;stats.travelFrames+=e.travelMovedFrames||0;stats.alignedPointFrames+=e.pointAlignedFrames||0;
  check(e.criticFrames===e.frames&&e.physicalFrames===e.frames&&e.postFrames+e.postFallbackFrames===e.frames,tag+' incomplete frame proofs');
  check(e.cameraWarnings===0&&e.blockedTravelFrames===0&&e.poseWarningFrames===0&&e.contactWarningFrames===0,tag+' critical camera/travel/pose/contact warning');
  check(e.pointMissingFrames===0&&e.pointRigMissingFrames===0,tag+' missing point target/rig');
  check(e.visual45?.profile===profile&&e.visual45.status===(profile==='v45-candidate'?'active':'baseline'),tag+' profile missing/skipped');
  for(const k of ['criticWarningFrames','pointMisalignedFrames','pixelWarningSamples','postFallbackFrames'])if(e[k])warnings.push(tag+' '+k+': '+e[k]);
  if(e.destination?.status==='planned'&&(!Number.isFinite(e.destination.remaining)||e.destination.remaining>.2))warnings.push(tag+' destination not reached');
  if(e.destination&&['blocked','target-missing'].includes(e.destination.status))fail.push(tag+' destination blocked');
  if(!Array.isArray(e.cast)||e.cast.length!==2||new Set(e.cast).size!==2){fail.push(tag+' invalid cast');continue;}
  check(positions(e.continuity?.start,e.cast)&&positions(e.endPositions,e.cast),tag+' position proof');
  const prior=report.episodes[i-1];
  if(prior?.environment===e.environment&&Array.isArray(prior.cast)&&prior.cast.every(id=>e.cast.includes(id))&&positions(prior.endPositions,prior.cast)&&positions(e.continuity?.start,e.cast)){
   for(const p of e.continuity.start){const q=prior.endPositions.find(v=>v.id===p.id);if(!q)continue;const d=Math.hypot(p.x-q.x,p.z-q.z);stats.maxJump=Math.max(stats.maxJump,d);check(d<=.15,tag+' discontinuity '+p.id);}
   stats.continuityCuts++;
  }
 }
 check(stats.frames===report.count,'total frames mismatch');
 check(Math.abs(end-report.count/30)<=1/30+.001,'timeline duration mismatch');
 if(requireDialogue)check(stats.spokenFrames>0&&stats.activeMouthFrames>0,'no actual active mouth evidence in dialogue test');
 if(requireTravel)check(stats.travelFrames>0,'no actual movement in travel test');
 if(!stats.alignedPointFrames)warnings.push('no aligned pointing demonstrated');
 if(!stats.continuityCuts)warnings.push('no same-location continuity demonstrated');
 if(report.sync?.method!=='imported-word-timestamps')warnings.push('word synchronization approximate or unavailable; manual listening required');
 return {status:fail.length?'FAIL':warnings.length?'REVIEW':'PASS',scope:'technical JSON evidence only; not a launch approval or video authenticity check',fail,warnings,stats};
}
export function fixtures(){
 let n=0;const ok=(x,l)=>{if(!x)throw Error(l);n++};
 function make(seconds){
 const frames=seconds*30,rows=Array.from({length:seconds/3},(_,i)=>{
 const cast=i%2?['b','a']:['a','b'],p=cast.map(id=>({id,x:id==='a'?-1:1,z:0,yaw:0}));
 return {episode:i,start:i*3,end:(i+1)*3,frames:90,expected:90,environment:'room',cast,cameraWarnings:0,blockedTravelFrames:0,postFrames:90,postFallbackFrames:0,criticFrames:90,criticWarningFrames:0,poseWarningFrames:0,pixelSamples:3,pixelWarningSamples:0,physicalFrames:90,contactWarningFrames:0,gazeFrames:0,pointMissingFrames:0,speechCheckedFrames:90,silentMouthViolationFrames:0,speechUnavailableFrames:0,pointAlignedFrames:5,pointMisalignedFrames:0,pointTransitionFrames:0,pointRigMissingFrames:0,travelMovedFrames:25,speakingFrames:20,activeMouthFrames:18,continuity:{start:p},endPositions:p,visual45:{profile:'v40-baseline',status:'baseline'}};});
 return {version:46,count:frames,checked:frames,complete:true,fps:30,episodes:rows,visualProfile:'v40-baseline',sync:{method:'imported-word-timestamps'}};
 }
 for(const seconds of [30,60]){
 const p=make(seconds);ok(review(p).status==='PASS','valid fixture');
 for(const change of [x=>x.version=40,x=>x.checked--,x=>x.episodes[0].silentMouthViolationFrames=1,x=>x.episodes.forEach(e=>e.activeMouthFrames=0),x=>x.episodes.forEach(e=>e.travelMovedFrames=0),x=>x.episodes[0].activeMouthFrames=21,x=>x.episodes[0].cameraWarnings=1,x=>x.episodes[0].visual45.status='skipped',x=>x.episodes[1].continuity.start=x.episodes[1].continuity.start.map(v=>({...v,x:v.x+1})),x=>x.episodes[0].end-=.5,x=>x.episodes[0].frames--,x=>delete x.episodes[0].speakingFrames]){
  const b=JSON.parse(JSON.stringify(p));change(b);ok(review(b).status==='FAIL','invalid fixture accepted');
 }
 const q=JSON.parse(JSON.stringify(p));q.sync={method:'audio-pause-estimate'};ok(review(q).status==='REVIEW','approximate timing should need review');
 }
 return n;
}
if(process.argv[2]==='--report'){
 const report=JSON.parse(await readFile(process.argv[3],'utf8'));
 const result=review(report);console.log(JSON.stringify(result,null,2));if(result.status==='FAIL')process.exitCode=1;
}else console.log('PASS V46 '+fixtures()+' synthetic acceptance assertions; no real render tested');
