// Assemble only reviewed renderer assets into the unchanged production application.
import {spawnSync} from 'node:child_process';
import {lstat,readdir,readFile,writeFile,mkdir,cp,rm,rename,realpath} from 'node:fs/promises';
import {join,resolve,relative,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {withAssembledHumanSources} from './with-assembled-human-sources.mjs';
export const PREVIEW_SHA='f7a49f5d9409481d3f5d76ead2e47d552216ceb9';
export const roots=['video-editor','human-v2-assets','env-library','integrated-pilot'];
export const styles=['studio.css','workspace.css'];
export function rebaseStaticUrls(text){
 // Match root-relative static URLs, including the bare Ara base used in runtime options.
 return text.replace(/(^|["'\x60(=\s])\/(video-editor\/|human-v2-assets\/|env-library\/|integrated-pilot(?=\/|["'\x60])|studio\.css\b|workspace\.css\b)/gm,'$1/video-beta/$2');
}
export const araCatalogs=[["cast/catalog.json","characters"],["motion-v12/catalog.json","clips"],["environments-v13/catalog.json","environments"]];
function validateAraCatalog(path,key,catalog){
 if(!Array.isArray(catalog?.[key])||catalog[key].length===0)throw Error('Missing or empty Ara catalog: '+path);
}
export function validateArtifact(shell,ui,exporter,bundle){
 if(!shell.includes('ara-pilot-46-camera2')||!ui.includes('ARA CINE V46 · исправление камеры 2')||!exporter.includes('version:57,checkpointVersion')||!bundle.includes('outdoor-mesh-verified')||!bundle.includes('ara-pilot-v45-visual-comparison'))throw Error('Wrong or incomplete V46 camera2 artifact');
 if(!ui.includes('golosovaya-ara-pilot-')||!ui.includes('video-import')||!ui.includes('video-ready'))throw Error('Missing isolated draft or voice transfer');
}
export function fixtures(){
 let n=0;const ok=(x,l)=>{if(!x)throw Error(l);n++;};
 const x='fetch("/video-editor/ara-pilot/catalog.json");fetch("/api/tts");load("/human-v2-assets/a.glb");url(/env-library/a.jpg);href="/studio.css";const y="https://other.example/video-editor/a";';
 const y=rebaseStaticUrls(x);
 ok(y.includes('"/video-beta/video-editor/ara-pilot/catalog.json"'),'editor root');
 ok(y.includes('"/video-beta/human-v2-assets/a.glb"'),'models');
 ok(y.includes('(/video-beta/env-library/a.jpg)'),'environments');
 ok(y.includes('"/video-beta/studio.css"'),'css');
 ok(y.includes('"/api/tts"'),'API unchanged');
 ok(y.includes('"https://other.example/video-editor/a"'),'external URL unchanged');
 ok(rebaseStaticUrls(y)===y,'idempotent');
 const a=['ara-pilot-46-camera2','ARA CINE V46 · исправление камеры 2 golosovaya-ara-pilot- video-import video-ready','version:57,checkpointVersion','outdoor-mesh-verified ara-pilot-v45-visual-comparison'];
 validateArtifact(...a);n++;
 for(let i=0;i<a.length;i++){let rejected=false;try{validateArtifact(...a.map((v,j)=>j===i?'legacy':v));}catch{rejected=true;}ok(rejected,'wrong artifact rejected');}
 for(const [a,b] of [["fetch('/integrated-pilot/cast/catalog.json')","fetch('/video-beta/integrated-pilot/cast/catalog.json')"],["base=\"/integrated-pilot\"","base=\"/video-beta/integrated-pilot\""],["base='/integrated-pilot'","base='/video-beta/integrated-pilot'"],["fetch(`/integrated-pilot/motion-v12/catalog.json`)","fetch(`/video-beta/integrated-pilot/motion-v12/catalog.json`)"],["\"/integrated-pilot/environments-v13/catalog.json\"","\"/video-beta/integrated-pilot/environments-v13/catalog.json\""],["\"https://other.example/integrated-pilot/cast/catalog.json\"","\"https://other.example/integrated-pilot/cast/catalog.json\""],["\"/api/tts\"","\"/api/tts\""],["\"/video-beta/integrated-pilot/cast/catalog.json\"","\"/video-beta/integrated-pilot/cast/catalog.json\""],["\"/integrated-pilot-backup/catalog.json\"","\"/integrated-pilot-backup/catalog.json\""]]){ok(rebaseStaticUrls(a)===b,'Ara URL: '+a);ok(rebaseStaticUrls(b)===b,'Ara URL idempotence: '+b);}
 ok(roots.includes('integrated-pilot'),'Ara root packaged');
 for(const [p,k] of araCatalogs){validateAraCatalog(p,k,{[k]:[{}]});n++;let rejected=false;try{validateAraCatalog(p,k,{[k]:[]});}catch{rejected=true;}ok(rejected,'Empty Ara catalog rejected: '+p);}
 return n;
}
const exec=(cmd,args,cwd,env=process.env)=>{
 const r=spawnSync(cmd,args,{cwd,env,stdio:'inherit'});if(r.error||r.status!==0)throw Error(cmd+' failed: '+(r.error?.message||r.status));
};
const git=(args,cwd)=>{const r=spawnSync('git',args,{cwd,encoding:'utf8'});if(r.status!==0)throw Error('git '+args.join(' ')+' failed');return r.stdout.trim();};
const sha=b=>createHash('sha256').update(b).digest('hex');
async function walk(dir){
 const rootStat=await lstat(dir);if(!rootStat.isDirectory()||rootStat.isSymbolicLink())throw Error('Invalid asset directory: '+dir);
 const out=[];for(const name of (await readdir(dir)).sort()){
  const p=join(dir,name),s=await lstat(p);if(s.isSymbolicLink())throw Error('Symlink rejected: '+p);
  if(s.isDirectory())out.push(...await walk(p));else if(s.isFile())out.push(p);else throw Error('Unexpected asset: '+p);
 }return out;
}
async function exists(p){try{await lstat(p);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}}
// A Cloudflare checkout can have no usable .git metadata. Verify the original
// 1012 Git blob IDs and reconstruct the pinned tree directly from file bytes.
export async function verifyEmbeddedTree(preview,root){
 const expected='63895a72615fca7ecb2df1d65fb778da950ba9c2';
 const manifest=JSON.parse(await readFile(join(root,'scripts/v46-embedded-tree.json'),'utf8'));
 if(manifest.tree!==expected||manifest.files.length!==1012)throw Error('Incorrect embedded manifest');
 const trie=new Map(),seen=new Set();
 const gitHash=(kind,b)=>createHash('sha1').update(kind+' '+b.length+'\0').update(b).digest('hex');
 for(const e of manifest.files){
  const parts=e.path.split('/');
  if(parts.some(x=>!x||x==='.'||x==='..'||x.includes('\\')||x.includes('\0'))||seen.has(e.path)||!Number.isSafeInteger(e.bytes)||e.bytes<0||!/^[0-9a-f]{40}$/.test(e.sha))throw Error('Bad manifest entry '+e.path);
  seen.add(e.path);
  let dir=trie;
  for(const part of parts.slice(0,-1)){
   if(!dir.has(part))dir.set(part,new Map());
   dir=dir.get(part);if(!(dir instanceof Map))throw Error('Manifest path collision');
  }
  const name=parts.at(-1);
  if(dir.has(name))throw Error('Manifest path collision '+e.path);
  dir.set(name,e.sha);
 }
 function treeHash(dir){
  const rows=[...dir].map(([name,v])=>({name,tree:v instanceof Map,sha:v instanceof Map?treeHash(v):v}));
  rows.sort((a,b)=>Buffer.compare(Buffer.from(a.name+(a.tree?'/':'')),Buffer.from(b.name+(b.tree?'/':''))));
  return gitHash('tree',Buffer.concat(rows.flatMap(r=>[Buffer.from((r.tree?'40000':'100644')+' '+r.name+'\0'),Buffer.from(r.sha,'hex')])));
 }
 if(treeHash(trie)!==expected)throw Error('Manifest tree hash differs from reviewed V46');
 // Check every path, including parent directories, and reject unexpected sources.
 async function verify(dir,expectedDir){
  const stat=await lstat(dir);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Invalid directory '+dir);
  const entries=await readdir(dir,{withFileTypes:true});
  for(const ent of entries){
   if(expectedDir.has(ent.name))continue;
   if(['node_modules','dist','.wrangler','.golosovaya-dev'].includes(ent.name)&&dir===preview&&ent.isDirectory()&&!ent.isSymbolicLink())continue;
   throw Error('Unexpected embedded path '+join(dir,ent.name));
  }
  for(const [name,v] of expectedDir){
   const p=join(dir,name);
   if(v instanceof Map){await verify(p,v);continue;}
   const s=await lstat(p);if(!s.isFile()||s.isSymbolicLink())throw Error('Invalid embedded file '+p);
   const bytes=await readFile(p);if(gitHash('blob',bytes)!==v)throw Error('Embedded V46 hash mismatch '+relative(preview,p));
  }
 }
 await verify(preview,trie);
 console.log('[V46] verified 1012 embedded source blobs and exact Git tree '+expected);
}

function replaceExact(s,a,b,label='patch'){
 if(s.split(a).length!==2)throw Error('V46 R1 '+label+' anchor mismatch: '+a.slice(0,140));
 return s.replace(a,b);
}

function patchDirector(s){
 const p=(a,b)=>{s=replaceExact(s,a,b,'director');};
 p(' function plan(text,duration,catalogs,director){', '\n'+actionRepair.toString()+'\n'+splitRepairClauses.toString()+'\n function plan(text,duration,catalogs,director){');
 p('const protectedText=protectSpeech(text);','const protectedText=protectSpeech(splitRepairClauses(text));');
 p("const pose=explicitMovement(t)||(['walk','run'].includes(fallbackPose)?'idle':fallbackPose),dialogue=sem.dialogue||null;let motion=actionClips[pose];",
   "const repair=actionRepair(t);const pose=repair.turn?'turn':repair.raise?'gesture':repair.push?'idle':explicitMovement(t)||(['walk','run'].includes(fallbackPose)?'idle':fallbackPose),dialogue=repair.speech||sem.dialogue||null;let motion=repair.turn?'quaternius_ual1_walk_loop':actionClips[pose];");
 p("const item={index,beat:b.beat,start:b.start,end:b.end,text:t,","const item={repairTurn:repair.turn,repairRaise:repair.raise,repairPush:repair.push,repairForward:repair.forward,repairStep:repair.oneStep,index,beat:b.beat,start:b.start,end:b.end,text:t,");
 // A merged turn and another primary action would otherwise silently discard the latter.
 p("const repair=actionRepair(t);const pose=", "const repair=actionRepair(t);if(repair.turn&&(repair.raise||repair.forward||repair.push||repair.speech))throw Error('V46: слишком мало времени для последовательного поворота и следующего действия. Увеличь длительность сцены.');const pose=");
 return s;
}

function patchTravel(s){
 const p=(a,b)=>{s=replaceExact(s,a,b,'travel');};
 p("import {chooseBakedRoute,pathAt} from './path-v24.mjs';","import {chooseBakedRoute,pathAt,routeClear} from './path-v24.mjs';\n"+pivotGoal.toString()+"\n"+pivotSample.toString()+"\nexport "+stageSlots.toString());
 p("maxDistance=7,radius=.36){","maxDistance=7,radius=.36,angles=null){");
 p("for(const angle of [0,.35,-.35,.7,-.7,1.05,-1.05,1.57,-1.57,2.1,-2.1,Math.PI]){","for(const angle of angles||[0,.35,-.35,.7,-.7,1.05,-1.05,1.57,-1.57,2.1,-2.1,Math.PI]){");
 p("const b=new T.Box3().setFromObject(o);if(b.isEmpty()||b.max.y<ground.position[1]+.15||b.min.y>ground.position[1]+1.65||!b.min.toArray().concat(b.max.toArray()).every(Number.isFinite))continue;\n  obstacles.push({min:[b.min.x,b.min.z],max:[b.max.x,b.max.z]});",
   "const parts=[];if(o.name.startsWith('prop_'))o.traverse(m=>{if(m.isMesh){for(let q=m;q;q=q.parent){if(q.visible===false)return;if(q===o)break;}parts.push(m);}});if(!parts.length)parts.push(o);\n  for(const part of parts){const b=new T.Box3().setFromObject(part,true);if(b.isEmpty()||b.max.y<ground.position[1]+.15||b.min.y>ground.position[1]+1.65||!b.min.toArray().concat(b.max.toArray()).every(Number.isFinite))continue;obstacles.push({min:[b.min.x,b.min.z],max:[b.max.x,b.max.z]});}");
 p("const route=i===0&&speed>0&&doorIntent(beat)?destinationRoute(starts[i],actualDoor(T,env),bounds,blockers,speed,limit):chooseBakedRoute(baked.environments?.[env.environmentId]?.[i],starts[i],front,bounds,blockers,speed,limit)||planAraTravel(starts[i],front,bounds,blockers,speed,limit,.36);",
   "const turn=i===0&&beat?.repairTurn;const route=turn?{start:starts[i].slice(),direction:front.slice(),length:0,speed:0,blocked:false,turn,goal:pivotGoal(yaw,turn)+(root.rotation.y-yaw),source:'v46-r1-step-pivot'}:i===0&&speed>0&&doorIntent(beat)?destinationRoute(starts[i],actualDoor(T,env),bounds,blockers,speed,limit):i===0&&speed>0&&beat?.repairForward?planAraTravel(starts[i],front,bounds,blockers,speed,beat.repairStep?.65:limit,.36,[0,.12,-.12,.24,-.24]):chooseBakedRoute(baked.environments?.[env.environmentId]?.[i],starts[i],front,bounds,blockers,speed,limit)||planAraTravel(starts[i],front,bounds,blockers,speed,limit,.36);");
 p("if(!route.speed)return null;","if(route.turn){const q=pivotSample(rest.yaw,route.goal,t,span);root.rotation.y=q.yaw;root.updateMatrixWorld(true);return {distance:0,weight:q.weight,position:route.start.slice(),clipTime:q.clipTime,velocity:0,blocked:false,turn:route.turn,clip:motions[i],navigation:route.source,waypoints:1};}if(!route.speed)return null;");
 return s;
}

function patchActing(s){
 const p=(a,b)=>{s=replaceExact(s,a,b,'acting');};
 const old="(?:сказал[аи]?|спросил[аи]?|ответил[аи]?|прошептал[аи]?|произн[её]с(?:ла|ли)?|крикнул[аи]?|воскликнул[аи]?|заявил[аи]?)";
 const newer=old.slice(0,-1)+"|говорит|говорят|спрашивает|отвечает|шепчет|произносит|кричит|восклицает|заявляет)";
 if(s.split(old).length!==4)throw Error('V46 speech verb anchors changed');
 s=s.split(old).join(newer);
 p("(?:сказал[аи]?|спросил[аи]?|ответил[аи]?)\\s*,?\\s+(?:что|чтобы)","(?:сказал[аи]?|спросил[аи]?|ответил[аи]?|говорит|спрашивает|отвечает)\\s*,?\\s+(?:что|чтобы)");
 p("export function gestureAt(beat,at,span){","export function gestureAt(beat,at,span){");
 p("const text=String(beat?.text||''),events=rules.flatMap","const text=String(beat?.text||'').replace(/«[^»]*»|“[^”]*”|\"[^\"]*\"/g,m=>' '.repeat(m.length));if(beat?.repairRaise)return {kind:'raise-'+beat.repairRaise,local:at,span};const events=rules.flatMap");
 p("if(kind==='think'){",`if(kind==='raise-right'||kind==='raise-left'){
  const root=actor.root,side=kind==='raise-left'?'Left':'Right',bone=n=>root.getObjectByName(n);
  const a=bone(side+'Arm'),b=bone(side+'ForeArm'),c=bone(side+'Hand'),l=bone('LeftArm'),r=bone('RightArm');
  if(![a,b,c,l,r].every(x=>x?.isBone))return {kind,applied:false,reason:'rig mapping'};
  root.updateMatrixWorld(true);
  const p=n=>n.getWorldPosition(new T.Vector3()),up=new T.Vector3(0,1,0),left=p(l).sub(p(r));left.y=0;
  if(left.lengthSq()<1e-8)return {kind,applied:false,reason:'body basis'};
  left.normalize();const forward=left.clone().cross(up).normalize(),out=left.clone().multiplyScalar(side==='Left'?1:-1);
  const desired=up.clone().multiplyScalar(.72).addScaledVector(forward,.60).addScaledVector(out,.24);
  aim(T,a,p(b).sub(p(a)),desired,w*.93);
  aim(T,b,p(c).sub(p(b)),up.clone().addScaledVector(forward,.20),w*.95);
  root.updateMatrixWorld(true);
  return {kind,applied:true,weight:w};
 }
 if(kind==='think'){`);
 return s;
}

function trackSubjects(T,actors){
 return cameraSubjects(T,actors).map((a,i)=>({...a,anchor:[actors[i].root.position.x,actors[i].root.position.z]}));
}

function trackHit(a,b,box,pad=.06){
 let lo=0,hi=1;
 for(let i=0;i<3;i++){
  const d=b[i]-a[i],min=box.min[i]-pad,max=box.max[i]+pad;
  if(Math.abs(d)<1e-8){if(a[i]<min||a[i]>max)return false;}
  else{let u=(min-a[i])/d,v=(max-a[i])/d;if(u>v)[u,v]=[v,u];lo=Math.max(lo,u);hi=Math.min(hi,v);if(lo>hi)return false;}
 }
 return true;
}

function trackFrame(subjects,c,aspect,bounds,obstacles){
 const a=subjects[c.focus],anchor=a.anchor||[a.hip[0],a.hip[2]],base=c.fixed||anchor;
 const position=[base[0]+c.offset[0],c.height,base[1]+c.offset[1]],target=[anchor[0],c.targetY,anchor[1]];
 const sub=(x,y)=>x.map((v,i)=>v-y[i]),dot=(x,y)=>x.reduce((n,v,i)=>n+v*y[i],0),norm=x=>{const n=Math.hypot(...x);return n>1e-8?x.map(v=>v/n):[0,0,0]},cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
 const forward=norm(sub(target,position)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),tan=Math.tan(c.fov*Math.PI/360);
 const crown=a.crown||[a.head[0],a.head[1]+.14,a.head[2]];
 const feet=a.feet||[a.foot],hands=a.hands||[],hip=a.hip;
 const points=[crown,a.head,hip,...feet,...hands,[hip[0]-.20,hip[1],hip[2]],[hip[0]+.20,hip[1],hip[2]]];
 let extent=0,top=-Infinity,bottom=Infinity;
 for(const p of points){
  const v=sub(p,position),depth=dot(v,forward);if(depth<=.15)return null;
  const x=dot(v,right)/(depth*tan*aspect),y=dot(v,up)/(depth*tan);
  extent=Math.max(extent,Math.abs(x),Math.abs(y));top=Math.max(top,y);bottom=Math.min(bottom,y);
 }
 if(!Number.isFinite(extent)||extent>.91||top-bottom<.66)return null;
 if(bounds&&position.some((v,i)=>v<bounds.min[i]+.18||v>bounds.max[i]-.18))return null;
 if(obstacles.some(o=>trackHit(position,position,o,.18)||[a.head,hip,...feet].some(p=>trackHit(position,p,o,.025))))return null;
 // Reject a partner standing in front of the active subject. Rear/side coverage is legitimate when walking away.
 const face=dot(norm([a.front[0],0,a.front[2]]),norm([position[0]-a.head[0],0,position[2]-a.head[2]]));
 const result={position,target,fov:c.fov,shot:'wide',requested:'wide',focus:c.focus,soloTravel:true,accepted:true,blocked:0,face,extent,distance:Math.hypot(...sub(position,target)),angle:c.angle};
 if(typeof frameCritique==='function'&&frameCritique(subjects,result,aspect,false).penalty>0)return null;
 return {...result,bodyCoverage:top-bottom};
}

function selectTrack(samples,focus,aspect,bounds,obstacles){
 if(!samples.length)return null;
 const subject=samples[Math.floor(samples.length/2)][focus],yaw=Math.atan2(subject.front[0],subject.front[2]);
 const mid=subject.anchor||[subject.hip[0],subject.hip[2]],targetY=(subject.head[1]+subject.foot[1])*.5+.07;
 let best=null,score=-Infinity;
 for(const fixed of [null,mid.slice()])for(const angle of [0,.45,-.45,.9,-.9,1.35,-1.35,1.8,-1.8,2.4,-2.4,Math.PI])
 for(const distance of [1.8,2.2,2.6,3.1,3.7,4.4])for(const fov of [42,48,54,60,68,76])for(const heightDelta of [.35,.65]){
  const c={focus,fixed,offset:[Math.sin(yaw+angle)*distance,Math.cos(yaw+angle)*distance],height:targetY+heightDelta,targetY,fov,angle};
  let sum=0,previous=null,valid=true;
  for(const sample of samples){
   const p=trackFrame(sample,c,aspect,bounds,obstacles);
   if(!p||previous&&obstacles.some(o=>trackHit(previous,p.position,o,.18))){valid=false;break;}
   previous=p.position;
   sum+=Math.abs(p.bodyCoverage-1.42)*-25+Math.max(-.4,p.face)*12-Math.abs(p.extent-.76)*9;
  }
  if(!valid)continue;
  const value=sum/samples.length-(fixed?2:0)-Math.abs(angle)*1.5-Math.abs(fov-54)*.12;
  if(value>score){score=value;best={...c,samples:samples.length,score};}
 }
 return best;
}

function planTrack(samples,focus,aspect,bounds,obstacles){
 const whole=selectTrack(samples.map(x=>x.subjects),focus,aspect,bounds,obstacles);
 if(whole)return [{start:samples[0].t,end:samples.at(-1).t,candidate:whole}];
 // At most three planned cuts; never let a per-frame change of lens become the normal camera strategy.
 for(const count of [2,3]){
  const parts=[];
  for(let i=0;i<count;i++){
   const from=Math.floor(i*(samples.length-1)/count),to=Math.floor((i+1)*(samples.length-1)/count);
   const part=samples.slice(from,to+1),candidate=selectTrack(part.map(x=>x.subjects),focus,aspect,bounds,obstacles);
   if(!candidate)break;
   parts.push({start:part[0].t,end:part.at(-1).t,candidate});
  }
  if(parts.length===count)return parts;
 }
 return null;
}

function patchR2Camera(code){
 const helper=[trackSubjects,trackHit,trackFrame,selectTrack,planTrack].map(x=>x.toString()).join("\n\n");
 code=replaceExact(code,"export function frameCineV22(T,w,local,span,beat,poseAt,cacheKey){",helper+"\nexport {trackSubjects,trackFrame,planTrack};\nexport function frameCineV22(T,w,local,span,beat,poseAt,cacheKey){",'R2 camera functions');
 const anchor="const key=JSON.stringify([cacheKey,span,camera.aspect,cameraMode,shot.index]);";
 const block=`${anchor}
 if(bounds&&shot.move==='track'&&!beat?.repairTurn){
  const trackKey='r2:'+key;
  if(w.r2Track?.key!==trackKey||w.r2Track.beat!==beat){
   const count=Math.max(9,Math.min(49,Math.ceil(span*12)+1)),samples=[];
   for(let i=0;i<count;i++){const t=shot.start+(shot.end-shot.start)*i/(count-1);poseAt(Math.min(t,Math.max(0,span-.00001)));samples.push({t,subjects:trackSubjects(T,pilot.actors)});}
   w.r2Track={key:trackKey,beat,parts:planTrack(samples,0,camera.aspect,bounds,obstacles)};
  }
  const parts=w.r2Track.parts;
  if(parts){
   const part=parts.find(x=>local<x.end)||parts.at(-1);
   poseAt(local);const subjects=trackSubjects(T,pilot.actors),result=trackFrame(subjects,part.candidate,camera.aspect,bounds,obstacles);
   if(result){
    camera.fov=result.fov;camera.position.fromArray(result.position);camera.lookAt(...result.target);camera.updateProjectionMatrix();
    return {...result,critic:{...frameCritique(subjects,result,camera.aspect,false),poseWarnings:poseCritique(subjects,beat),selectionPenalty:0},cine:{shot:parts.indexOf(part),why:'full-body collision-checked follow',move:'track',focus:0,samples:part.candidate.samples,passed:part.candidate.samples,fallback:false,repair:'v46-r2-camera'}};
   }
  }
  // Existing guarded fallback stays visible in the QA report if no continuous camera is possible.
 }`;
 return replaceExact(code,anchor,block,'R2 tracking');
}

function patchR2Light(code){
 return replaceExact(code,"hemi.intensity=plan.hemisphere;lights[2].intensity=plan.fill;",
 `hemi.intensity=plan.hemisphere;lights[2].intensity=plan.fill;
 // Scene-local only, constant throughout the shot. Balance the existing directional pair instead of relighting from the camera.
 if(indoor){
  const key=lights[0],fill=lights[2],target=key.target.position,d=key.position.clone().sub(target);
  fill.position.set(target.x-d.x,target.y+Math.max(1.8,d.y*.55),target.z-d.z);
  fill.target.position.copy(target);fill.updateMatrixWorld(true);fill.target.updateMatrixWorld(true);
  key.intensity=plan.key=Math.max(.45,plan.key*.90);fill.intensity=plan.fill=Math.min(.59,plan.fill*1.22);
 }`,'R2 scene light');
}

async function applyV46Repair(root){
 const runtime=join(root,'vendor/ara-pilot/runtime'),web=join(root,'web/video-editor');
 const edit=async(file,fn)=>{const s=await readFile(file,'utf8'),after=fn(s);if(s===after)throw Error('Empty repair '+file);await writeFile(file,after);};
 await edit(join(web,'ara-director-v14.js'),patchDirector);
 await edit(join(runtime,'travel-v18.mjs'),patchTravel);
 await edit(join(runtime,'acting-v25.mjs'),patchActing);
 await edit(join(runtime,'continuity-v37.mjs'),s=>{
  s=replaceExact(s,"import {createAraTravel} from './travel-v18.mjs';","import {createAraTravel,travelGeometry,stageSlots} from './travel-v18.mjs';",'continuity imports');
  s=replaceExact(s,"const pos=new Map(first.cast.map((id,i)=>[id,{x:slots[i].position[0],z:slots[i].position[2],yaw:slots[i].facingYawRad}]));",
   "let end=start+1;while(end<film.beats.length&&sameGroup(first,film.beats[end]))end++;const geometry=travelGeometry(T,pilot.env);const staging=stageSlots(geometry.bounds,geometry.obstacles,slots,first,film.beats.slice(start,end));const pos=new Map(first.cast.map((id,i)=>[id,{x:staging.positions[i][0],z:staging.positions[i][1],yaw:slots[i].facingYawRad}]));",'continuity staging');
  return replaceExact(s,"const proof={groupStart:start,priorBeats:beat.index-start,","const proof={staging:staging.status,groupStart:start,priorBeats:beat.index-start,",'continuity proof');
 });
 await edit(join(runtime,'cine-v22.mjs'),s=>{
  s=replaceExact(s,"hands=handAction({...beat,text});","hands=handAction({...beat,text})||!!beat?.repairRaise;",'camera hands');
  return replaceExact(s,"if(travel){push(span,'wide',0,'follow locomotion','track');return list;}","if(beat?.repairPush){push(span,'portrait',0,'explicit camera push','push');return list;}\n if(beat?.repairTurn){push(span,'wide',0,'show stepped turn','hold');return list;}\n if(travel){push(span,'wide',0,'follow locomotion','track');return list;}",'camera movement');
 });
 await edit(join(runtime,'cine-v22.mjs'),patchR2Camera);
 await edit(join(runtime,'camera-v17.mjs'),s=>replaceExact(s,"hands:[p('LeftHand').toArray(),p('RightHand').toArray()]","hands:[p('LeftHand').toArray(),p('RightHand').toArray()],feet:[p('LeftFoot').toArray(),p('RightFoot').toArray()]",'R2 individual feet'));
 await edit(join(runtime,'critic-v29.mjs'),s=>replaceExact(s,"camera.shot==='wide'?subjects:[subjects[camera.focus??0]]","camera.shot==='wide'&&!camera.soloTravel?subjects:[subjects[camera.focus??0]]",'R2 active subject critique'));
 await edit(join(runtime,'visual-v45.mjs'),patchR2Light);
 await edit(join(web,'motion-lab-ui.js'),s=>s.replaceAll('ARA CINE V46 · исправление камеры 2','ARA CINE V46 · исправление камеры 2 · R2 камера').replaceAll('golosovaya-ara-v46-','golosovaya-ara-v46-r2-').replaceAll('ara-v46-qa-','ara-v46-r2-qa-'));
 await edit(join(web,'index.html'),s=>s.replaceAll('ara-pilot-46-camera2','ara-pilot-46-camera2-r2').replace(/(ara-director-v14\.js\?v=)[^"']+/g,'$1v46-r2'));
 await edit(join(web,'motion-offline-export.js'),s=>replaceExact(s,"return {version:46,visualProfile:","return {version:46,repair:'v46-r2-camera',visualProfile:",'QA repair marker'));
 // Build-time tests exercise the patched runtime and the real environment GLBs, not copied geometry.
 const test=String.raw`
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadAraEnvironment} from './vendor/ara-pilot/runtime/environment-v13.mjs';
import {travelGeometry,stageSlots,createAraTravel} from './vendor/ara-pilot/runtime/travel-v18.mjs';
import {routeClear} from './vendor/ara-pilot/runtime/path-v24.mjs';
import {speechWindow,gestureAt} from './vendor/ara-pilot/runtime/acting-v25.mjs';
import {makeCineShots,trackSubjects,trackFrame,planTrack} from './vendor/ara-pilot/runtime/cine-v22.mjs';
import {cameraConstraints} from './vendor/ara-pilot/runtime/camera-v17.mjs';
const json=async p=>JSON.parse(await readFile(p,'utf8')),base='vendor/ara-pilot/pilot';
const catalogs={cast:await json(base+'/cast/catalog.json'),motion:await json(base+'/motion-v12/catalog.json'),env:await json(base+'/environments-v13/catalog.json')};
const ctx={window:{}};for(const p of ['motion-director.js','ara-director-v14.js'])vm.runInNewContext(await readFile('web/video-editor/'+p,'utf8'),ctx);
const plan=(t,d=16.5)=>ctx.window.AraDirectorV14.plan(t,d,catalogs,ctx.window.MotionDirector);
const original='Антон стоит в офисе у окна. Он поворачивается к камере, поднимает правую руку и говорит: «Сегодня всё изменится». Затем делает шаг вперёд. Камера плавно приближается к его лицу.';
const past='Мужчина стоял в офисе. Он развернулся. Мужчина сказал: «Сегодня всё изменится». Затем он пошёл вперёд.';
const a=plan(original),b=plan(past,11.4);
const words=t=>(t.match(/[а-яёa-z0-9]+/giu)||[]).join(' ').toLowerCase();
assert.equal(words(a.beats.map(x=>x.text).join(' ')),words(original),'no loss/repetition of spoken words');
assert.equal(words(b.beats.map(x=>x.text).join(' ')),words(past),'past tense text');
const turn=a.beats.find(x=>x.repairTurn),raise=a.beats.find(x=>x.repairRaise),walk=a.beats.find(x=>x.repairStep),push=a.beats.find(x=>x.repairPush);
assert.equal(turn?.repairTurn,'camera');assert.equal(raise?.repairRaise,'right');assert.ok(turn.index<raise.index&&raise.index<walk.index&&walk.index<push.index);
assert.ok(speechWindow(raise,raise.end-raise.start));assert.equal(gestureAt(raise,.4,raise.end-raise.start)?.kind,'raise-right');
assert.ok(b.beats.some(x=>x.repairTurn==='around'));assert.ok(b.beats.some(x=>speechWindow(x,x.end-x.start)));
assert.ok(makeCineShots(push.end-push.start,'auto',push).every(s=>s.move==='push'));
assert.equal(speechWindow({text:'Он говорит, что увидел вывеску «Вход».'},4),null);
const negative=plan('Мужчина стоял в офисе. Он не поднимает руку. Он говорит: «Я повернулся».',9);
assert.ok(negative.beats.every(x=>!x.repairRaise&&!x.repairTurn));
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const loader=new GLTFLoader(),load=async p=>{const x=await readFile(p);return loader.parseAsync(x.buffer.slice(x.byteOffset,x.byteOffset+x.byteLength),'');};
const env=await loadAraEnvironment(T,{loadAsync:load},base+'/environments-v13','env_office',{fetchJson:json,textureLoader:{loadAsync:async p=>{await readFile(p);return new T.Texture();}}});
const geo=travelGeometry(T,env),slots=env.manifest.characterSlots;
for(const film of [a,b]){
 const first=film.beats[0],staging=stageSlots(geo.bounds,geo.obstacles,slots,first,film.beats);
 assert.notEqual(staging.status,'blocked','real office staging');
 assert.ok(staging.positions.every(p=>routeClear([p,p],geo.bounds,geo.obstacles)));
 const actors=await Promise.all(first.cast.map(async(id,i)=>{
  const row=catalogs.cast.characters.find(c=>c.id===id),path=['athletic-man','businesswoman'].includes(id)?base+'/'+id+'-lod1.glb':base+'/cast/'+id+'-lod1.glb';
  assert.ok(row);const root=(await load(path)).scene;root.position.set(staging.positions[i][0],slots[i].position[1],staging.positions[i][1]);root.rotation.y=slots[i].facingYawRad;root.updateMatrixWorld(true);return {id,root};
 }));
 let moved=false,turned=false;
 for(const beat of film.beats){
  const ordered=beat.cast.map(id=>actors.find(x=>x.id===id));assert.ok(ordered.every(Boolean));
  const start=ordered[0].root.position.clone(),yaw=ordered[0].root.rotation.y,route=createAraTravel(T,ordered,env,beat.motions,beat),span=beat.end-beat.start;
  const middle=route.apply(span*.5,span),end=route.apply(span,span);
  if(beat.repairTurn){assert.ok(middle[0]?.turn);assert.ok(Math.abs(ordered[0].root.rotation.y-yaw)>.2);turned=true;}
  if(beat.repairForward){
   assert.ok(!end[0]?.blocked,'actual office forward route');assert.ok(ordered[0].root.position.distanceTo(start)>.2,'actual office position changes');moved=true;
   const {bounds,obstacles}=cameraConstraints(T,env),samples=[];
   for(let i=0;i<=24;i++){const t=span*i/24;route.apply(t,span);samples.push({t,subjects:trackSubjects(T,ordered)});}
   const parts=planTrack(samples,0,9/16,bounds,obstacles);
   assert.ok(parts?.length,'R2 actual office path has full-body camera coverage');
   for(let i=0;i<=60;i++){const t=span*i/60;route.apply(t,span);const part=parts.find(x=>t<x.end)||parts.at(-1);assert.ok(trackFrame(trackSubjects(T,ordered),part.candidate,9/16,bounds,obstacles),'R2 office in-between camera frame '+i);}
   route.apply(span,span);console.log('PASS R2 office camera: '+parts.length+' shot(s), 61 verified positions, static skeletons; GPU not tested');
  }
 }
 assert.ok(moved&&turned,'office actual geometry and GLB bone root checks');
 console.log('V46 R1 office staging',staging.status,JSON.stringify(staging.positions));
}
console.log('PASS V46 R1 scenario, direct speech, arm intent, camera push, real office GLB staging and root travel (no GPU/visual validation)');
`;
 const r=spawnSync(process.execPath,['--input-type=module','-e',test],{cwd:root,stdio:'inherit'});
 if(r.error||r.status!==0)throw Error('V46 R1 acceptance blocked: '+(r.error?.message||r.status));
 // Refresh the reviewed vendor payload manifest for changed runtime files before final bundling.
 const manifest=join(root,'vendor/ara-pilot/PAYLOAD-SHA256.txt'),rows=(await readFile(manifest,'utf8')).trimEnd().split('\n'),changed=new Set(['runtime/travel-v18.mjs','runtime/acting-v25.mjs','runtime/continuity-v37.mjs','runtime/cine-v22.mjs','runtime/camera-v17.mjs','runtime/critic-v29.mjs','runtime/visual-v45.mjs']);
 const updated=[];for(const line of rows){const [hash,path]=line.split('  payload/');if(changed.has(path)){updated.push(sha(await readFile(join(root,'vendor/ara-pilot',path)))+'  payload/'+path);changed.delete(path);}else updated.push(line);}
 if(changed.size)throw Error('V46 R1 missing payload hash records: '+[...changed].join(','));
 await writeFile(manifest,updated.join('\n')+'\n');
}

async function buildPinnedWithRepair(preview,root,env){
 const installer=join(preview,'scripts/install-ara-build.py'),original=await readFile(installer,'utf8'),anchor="        run('node','scripts/build.mjs')";
 const patched=replaceExact(original,anchor,"        run('node',os.environ['ARA_REPAIR_ENTRY'],'--apply-v46-repair')\n"+anchor,'temporary installer hook');
 try{await writeFile(installer,patched);exec('npm',['run','build'],preview,{...env,ARA_REPAIR_ENTRY:join(root,'scripts/build-integrated-beta.mjs')});}
 finally{await writeFile(installer,original);}
}

function actionRepair(text){
 const plain=String(text||'').replace(/«[^»]*»|“[^”]*”|"[^"]*"/g,m=>' '.repeat(m.length));
 const positive=rx=>{for(const m of plain.matchAll(rx)){const pre=plain.slice(Math.max(0,m.index-45),m.index);if(!/(?:^|[^а-яё])(?:не|хотел[аи]?|хочет|решил[аи]?|собирался|собирается|может|должен|должна)\s+(?:[а-яё]+\s+){0,2}$/iu.test(pre))return m;}return null;};
 const turn=positive(/(?:^|(?<=[^а-яё]))(?:поворачива(?:ется|ются|лся|лась)|повернул(?:ся|ась|ись)|разворачива(?:ется|ются|лся|лась)|развернул(?:ся|ась|ись))(?![а-яё])/giu);
 const raise=positive(/(?:^|(?<=[^а-яё]))(?:поднима(?:ет|ют|л|ла)|поднял[аи]?)\s+(?:(?:свою|одну)\s+)?(?:(?:правую|левую)\s+)?(?:руку|ладонь)(?![а-яё])/giu);
 const speech=positive(/(?:^|(?<=[^а-яё]))(?:говорит|говорят|сказал[аи]?|произносит|произн[её]с(?:ла|ли)?|спрашивает|спросил[аи]?|отвечает|ответил[аи]?|шепчет|прошептал[аи]?|заявляет|заявил[аи]?)(?![а-яё])/giu);
 const push=positive(/(?:^|(?<=[^а-яё]))камера\s+(?:плавно\s+|медленно\s+)?(?:приближается|приблизилась|наезжает|подъезжает|движется\s+к)(?![а-яё])/giu);
 const forward=positive(/(?:^|(?<=[^а-яё]))(?:шаг(?:а|ов)?|шагнул[аи]?|шагает|пош[её]л|пошла|ид[её]т|ш[её]л|шла)\s+(?:прямо\s+)?впер[её]д(?![а-яё])/giu);
 return {turn:turn?(/(?:к|на)\s+камер/i.test(plain)?'camera':/налево|влево/i.test(plain)?'left':/направо|вправо/i.test(plain)?'right':'around'):null,raise:raise?(/левую/i.test(raise[0])?'left':'right'):null,speech:speech&&/«[^»]+»|“[^”]+”|"[^"]+"/.test(text)?'speak':null,push:!!push,forward:!!forward,oneStep:!!forward&&/(?:делает|сделал[аи]?)\s+(?:один\s+)?шаг\s|шагнул[аи]?/i.test(plain)};
}

function splitRepairClauses(text){
 const masked=String(text).replace(/«[^»]*»|“[^”]*”|"[^"]*"/g,m=>' '.repeat(m.length));
 const rx=/(?:,\s*(?:и\s+|затем\s+|потом\s+)?|\s+(?:и|затем|потом)\s+)(?=(?:он\s+|она\s+)?(?:поворачива[а-яё]+|повернул[а-яё]+|разворачива[а-яё]+|развернул[а-яё]+|поднима(?:ет|ют|л|ла)\s+(?:(?:правую|левую|свою)\s+)*руку|поднял[аи]?\s+(?:(?:правую|левую|свою)\s+)*руку|говорит|сказал[аи]?|произносит|произн[её]с(?:ла|ли)?|делает\s+шаг|сделал[аи]?\s+шаг|шагнул[аи]?|пош[её]л|ид[её]т|пошла|отвечает|спрашивает|кивает|кивнул[аи]?|помахал[аи]?|машет)(?![а-яё]))/giu;
 const matches=[...masked.matchAll(rx)];let out=String(text);
 for(const m of matches.reverse()){
  const preceding=masked.slice(0,m.index).trimEnd();
  if(/[.!?…;]$/.test(preceding))continue;
  const clause=preceding.split(/[.!?…;,]/).at(-1)||'';
  const next=masked.slice(m.index+m[0].length);
  // A raised hand may accompany the following direct speech, rather than reset before it.
  if(actionRepair(clause).raise&&/^(?:он\s+|она\s+)?(?:говорит|сказал[аи]?|произносит|произн[её]с(?:ла|ли)?|отвечает|спрашивает)/iu.test(next))continue;
  const original=out.slice(m.index,m.index+m[0].length);
  out=out.slice(0,m.index)+'. '+original.replace(/^,\s*/,'').trimStart()+out.slice(m.index+m[0].length);
 }
 return out;
}

function pivotGoal(yaw,kind){
 const target=kind==='camera'?0:kind==='left'?yaw+Math.PI/2:kind==='right'?yaw-Math.PI/2:yaw+Math.PI;
 return yaw+Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw));
}

function pivotSample(from,to,t,span){
 const u=Math.max(0,Math.min(1,t/Math.max(.001,span))),smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 return {yaw:from+(to-from)*smooth(u),weight:.82*smooth(u/.16)*smooth((1-u)/.16),clipTime:u*Math.min(1.25,Math.max(.6,span))};
}

function stageSlots(bounds,obstacles,slots,first,beats){
 const positions=slots.slice(0,2).map(s=>[s.position[0],s.position[2]]);
 const requirements=first.cast.map((id,i)=>{
  let yaw=slots[i].facingYawRad;
  for(const beat of beats){
   const a=beat.cast.indexOf(id);
   if(a<0)continue;
   if(a===0&&beat.repairTurn){yaw=pivotGoal(yaw,beat.repairTurn);continue;}
   if(araTravelSpeed(beat.motions[a])>0)return {yaw,speed:araTravelSpeed(beat.motions[a]),forward:a===0&&beat.repairForward,step:a===0&&beat.repairStep};
  }
  return null;
 });
 const boxes=p=>({min:p.map(v=>v-.36),max:p.map(v=>v+.36)});
 const valid=(p,i,other)=>{
  const blocker=[...obstacles,boxes(other)];
  if(!routeClear([p,p],bounds,blocker))return false;
  const r=requirements[i];if(!r)return true;
  const front=[Math.sin(r.yaw),Math.cos(r.yaw)],route=planAraTravel(p,front,bounds,blocker,r.speed,r.step?.65:4,.36,r.forward?[0,.12,-.12,.24,-.24]:null);
  return !route.blocked&&route.length>=(r.step?.5:.65);
 };
 if(valid(positions[0],0,positions[1])&&valid(positions[1],1,positions[0]))return {positions,status:'authored'};
 const choices=positions.map(base=>{
  const out=[];
  for(let x=-15;x<=15;x++)for(let z=-15;z<=15;z++){
   const p=[base[0]+x*.2,base[1]+z*.2];
   if(routeClear([p,p],bounds,obstacles))out.push({p,cost:(x*x+z*z)*.04});
  }
  return out.sort((a,b)=>a.cost-b.cost).slice(0,96);
 });
 let best=null,score=Infinity;
 for(const a of choices[0])for(const b of choices[1]){
  const cost=a.cost+b.cost;
  if(cost>=score||!valid(a.p,0,b.p)||!valid(b.p,1,a.p))continue;
  best=[a.p,b.p];score=cost;
 }
 return best?{positions:best,status:'collision-checked-restaging',cost:score}:{positions,status:'blocked'};
}

async function main(){
 const root=await realpath(process.cwd());
 const embedded=!process.env.ARA_PREVIEW_CHECKOUT;
 const preview=await realpath(resolve(process.env.ARA_PREVIEW_CHECKOUT||join(root,'renderer-v46')));
 if(embedded){
  if(preview!==join(root,'renderer-v46'))throw Error('Unexpected embedded renderer path');
  await verifyEmbeddedTree(preview,root);
  if(!((await readFile(join(preview,'package-lock.json'))).equals(await readFile(join(root,'package-lock.json')))))throw Error('Embedded dependency lock differs');
 }else{
  if(preview===root||preview.startsWith(root+'/')||root.startsWith(preview+'/'))throw Error('Separate checkout required');
  if(git(['rev-parse','HEAD'],preview)!==PREVIEW_SHA||git(['status','--porcelain'],preview))throw Error('Preview checkout must match pinned SHA and be clean');
 }
 const env={...process.env,WORKERS_CI_BRANCH:'fix/human-v2-android-pilot',CF_PAGES_BRANCH:'fix/human-v2-android-pilot'};
 await withAssembledHumanSources(preview,()=>buildPinnedWithRepair(preview,root,env));
 const source=join(preview,'dist/client'),ed=join(source,'video-editor');
 const read=name=>readFile(join(ed,name),'utf8');
 validateArtifact(...await Promise.all(['motion-shell.asset','motion-lab-ui.js','motion-offline-export.js','motion-assets.bundle.js'].map(read)));
 if(embedded)await verifyEmbeddedTree(preview,root);
 else if(git(['status','--porcelain'],preview))throw Error('Preview installer did not restore sources');
 // The production server, app, account and payment bundles are built exclusively from this checkout.
 exec('node',['scripts/build.mjs'],root);
 const target=join(root,'dist/client'),stage=join(root,'dist/.video-beta-stage'),dest=join(target,'video-beta');
 if(await exists(dest))throw Error('Existing beta path; refusing to overwrite');
 await mkdir(stage,{recursive:false});
 try{
  for(const d of roots){const p=join(source,d);if(!await exists(p)){if(d==='video-editor'||d==='integrated-pilot')throw Error('Required V46 assets missing: '+d);continue;}await walk(p);await cp(p,join(stage,d),{recursive:true,errorOnExist:true,force:false});}
  for(const f of styles){const p=join(source,f),s=await lstat(p);if(!s.isFile()||s.isSymbolicLink())throw Error('Invalid stylesheet');await cp(p,join(stage,f),{errorOnExist:true,force:false});}
  // Fail closed on the exact catalogs requested by the Ara runtime.
  for(const [path,key] of araCatalogs)validateAraCatalog(path,key,JSON.parse(await readFile(join(stage,'integrated-pilot',path),'utf8')));
  const files=await walk(stage),inventory=[];
  for(const p of files){
   let b=await readFile(p);
   if(['.js','.mjs','.css','.asset','.html','.json','.gltf'].includes(extname(p))){const before=b.toString('utf8'),after=rebaseStaticUrls(before);if(after!==before){await writeFile(p,after);b=Buffer.from(after);}}
   if(b.length>25*1024*1024)throw Error('Cloudflare static file exceeds 25 MiB: '+p);
   inventory.push({path:relative(stage,p),bytes:b.length,sha256:sha(b)});
  }
  const count=(await walk(target)).length+files.length+2;
  if(count>20000)throw Error('Cloudflare Free static asset count exceeded: '+count);
  const manifest=JSON.stringify({version:46,source:PREVIEW_SHA,files:inventory});
  await writeFile(join(stage,'inventory.json'),manifest);
  await writeFile(join(stage,'availability.json'),JSON.stringify({version:46,source:PREVIEW_SHA,profile:'experimental',inventorySha256:sha(manifest)}));
  // Atomic directory rename: no availability marker until every asset passes.
  const shellPath=join(target,'studio-shell.asset'),shell=await readFile(shellPath,'utf8'),anchor='id="video-beta-link"';
  if(shell.split(anchor).length!==2)throw Error('Missing beta entry anchor');
  await rename(stage,dest);
  await writeFile(shellPath,shell.replace(anchor,anchor+' data-beta-source="'+PREVIEW_SHA+'"'));
  console.log('PASS staged V46 renderer assets:',files.length,'total static files:',count);
 }finally{await rm(stage,{recursive:true,force:true});}
}
if(process.argv.includes('--self-test'))console.log('PASS '+fixtures()+' integration packaging assertions');
else if(process.argv.includes('--apply-v46-repair'))await applyV46Repair(process.cwd());
else await main();
