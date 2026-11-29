"""V37: deterministic planar continuity across same-location cast permutations."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V37 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/continuity-v37.mjs'
module.write_text(r'''// Deterministic timeline continuity for consecutive beats with the same two identities and location.
import {createAraTravel} from './travel-v18.mjs';
export function sameGroup(a,b){
 return !!a&&!!b&&a.environment===b.environment&&a.cast.length===2&&b.cast.length===2&&new Set(a.cast).size===2&&a.cast.every(id=>b.cast.includes(id));
}
export function groupStart(beats,index){
 let i=index;while(i>0&&sameGroup(beats[i-1],beats[i]))i--;return i;
}
export function interaction(beat){
 return !!beat?.dialogue||/собесед|(?:сказал[аи]?|ответил[аи]?|спросил[аи]?)\s+(?:ему|ей)|друг\s+друг[ауе]|(?:посмотрел[аи]?|взглянул[аи]?)\s+на\s+(?:него|не[её])|кивнул[аи]?|указал[аи]?/i.test(String(beat?.text||''));
}
export function configureContinuity(T,w,film,beat){
 if(!film||!beat)return null;
 if(w.continuity?.film===film&&w.continuity.index===beat.index)return w.continuity.proof;
 const {pilot}=w,actors=pilot.actors,slots=pilot.env.manifest.characterSlots;
 const start=groupStart(film.beats,beat.index),first=film.beats[start],byId=new Map(actors.map(a=>[a.id,a]));
 if(new Set(beat.cast).size!==2)return null;
 const baselineY=actors.map((_,i)=>slots[i].position[1]);
 const pos=new Map(first.cast.map((id,i)=>[id,{x:slots[i].position[0],z:slots[i].position[2],yaw:slots[i].facingYawRad}]));
 let route=null;
 for(let i=start;i<=beat.index;i++){
  const b=film.beats[i],ordered=b.cast.map(id=>byId.get(id));
  if(ordered.some(a=>!a))throw Error('V37 continuity identity mismatch');
  for(const a of ordered){
   const p=pos.get(a.id);
   a.sample('Idle',0);a.root.position.set(p.x,baselineY[actors.indexOf(a)],p.z);a.root.rotation.y=p.yaw;a.root.updateMatrixWorld(true);
  }
  route=createAraTravel(T,ordered,pilot.env,b.motions);
  if(i<beat.index){
   route.apply(b.end-b.start,b.end-b.start);
   for(const a of ordered)pos.set(a.id,{x:a.root.position.x,z:a.root.position.z,yaw:a.root.rotation.y});
  }
 }
 // Current beat order matches the loaded pilot. Route is reused for all camera samples and export frames.
 pilot.setTravelV37(route);
 const proof={groupStart:start,priorBeats:beat.index-start,start:actors.map(a=>({id:a.id,x:a.root.position.x,z:a.root.position.z,yaw:a.root.rotation.y}))};
 w.continuity={film,index:beat.index,proof};w.cinePlan=null;return proof;
}
''')
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[
 ("const travel=createAraTravel(T,actors,env,motions);let travelProof=[];return {actors,env,duration:6,get travelProof()","let travel=createAraTravel(T,actors,env,motions);let travelProof=[];return {actors,env,duration:6,setTravelV37(next){travel=next;},get travelProof()")
])
cine=vendor/'runtime/cine-v22.mjs'
patch(cine,[
 ("import {frameCritique,poseCritique,handAction} from './critic-v29.mjs';","import {frameCritique,poseCritique,handAction} from './critic-v29.mjs';\nimport {interaction} from './continuity-v37.mjs';"),
 ("const hands=handAction(beat);if(hands&&shot==='portrait')shot='medium';","const hands=handAction(beat);if(hands&&shot==='portrait')shot='medium';if(i===0&&interaction(beat)&&!hands&&!travel&&(mode==='auto'||mode==='medium'))shot='wide';")
])
physical=vendor/'runtime/physical-v30.mjs'
patch(physical,[
 ("const partner=worldPoint(T,actors[1].root,'Head');","const partner=worldPoint(T,actors[1].root,'Head');\n  if(beat?.dialogue||/собесед|(?:сказал[аи]?|ответил[аи]?|спросил[аи]?)\\s+(?:ему|ей)|друг\\s+друг[ауе]/i.test(text)){proof[1].gaze=yawHead(T,actors[1].root,worldPoint(T,actors[0].root,'Head'),fade*.5);}")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {applyCineLight} from './light-v36.mjs';","import {applyCineLight} from './light-v36.mjs';\nimport {configureContinuity} from './continuity-v37.mjs';"),
 ("const actor=pilot.actors[0];let procedural=null,physical=null;","const continuity=configureContinuity(T,w,film,beat);const actor=pilot.actors[0];let procedural=null,physical=null;"),
 ("look:w.look,garment:w.garment,travel:","look:w.look,garment:w.garment,continuity:continuity?{...continuity,position:pilot.actors.map(a=>({id:a.id,x:a.root.position.x,z:a.root.position.z,yaw:a.root.rotation.y}))}:null,travel:"),
 ("mode:'ara-pilot-v36-light'","mode:'ara-pilot-v37-continuity'")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V36 · кинематографический свет","ARA CINE V37 · непрерывность сцен"),("url.searchParams.set('v','36');","url.searchParams.set('v','37');")])
s=ui.read_text().replace('ara-pilot-36','ara-pilot-37').replace('golosovaya-ara-v36-','golosovaya-ara-v37-').replace('ara-v36-qa-','ara-v37-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-36','ara-pilot-37'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=36','araPilot=1&v=37'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:48,checkpointVersion","version:49,checkpointVersion"),
 ("resume.version!==36","resume.version!==37"),
 ("return {version:36,count,fps,checked,complete:","return {version:37,count,fps,checked,complete:"),
 ("cineLight:null}","cineLight:null,continuity:null,endPositions:null}"),
 ("b.cineLight=a.cineLight??null;","b.cineLight=a.cineLight??null;b.continuity=a.continuity??null;b.endPositions=a.endPositions??null;"),
 ("if(b.cineLight===null&&p.look?.cineLight)b.cineLight=p.look.cineLight;","if(b.cineLight===null&&p.look?.cineLight)b.cineLight=p.look.cineLight;if(p.continuity){if(b.continuity===null)b.continuity={groupStart:p.continuity.groupStart,priorBeats:p.continuity.priorBeats,start:p.continuity.start};b.endPositions=p.continuity.position;}")
])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/studio-bridge.mjs','runtime/pilot-runtime.mjs','runtime/cine-v22.mjs','runtime/physical-v30.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('Cine V37 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/continuity-v37.mjs')
manifest.write_text('\n'.join(rows)+'\n')
for p in [module,runtime,cine,physical,bridge,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import {sameGroup,groupStart,interaction} from './vendor/ara-pilot/runtime/continuity-v37.mjs';
function checks(){
 const a={cast:['a','b'],environment:'room'},b={cast:['b','a'],environment:'room'},c={cast:['b','c'],environment:'room'},d={cast:['b','c'],environment:'street'};
 const rows=[sameGroup(a,b),!sameGroup(b,c),!sameGroup(c,d),groupStart([a,b,a,b],3)===0,groupStart([a,b,c,c,d],3)===2,groupStart([a,b,c,c,d],4)===4,interaction({text:'Он кивнул.'}),interaction({dialogue:'reply'}),!interaction({text:'Он шёл по улице.'}),interaction({text:'Она посмотрела на него.'}),!sameGroup(a,{...a,cast:['a','a']})];
 if(rows.some(x=>!x))throw Error('V37 logic fixture '+rows.findIndex(x=>!x));return rows.length;
}
console.log('PASS V37 '+checks()+' identity and interaction fixtures; actual rig continuity NOT TESTED');
'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
