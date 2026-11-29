"""V40: destination-aware walking and reporting on the V39 recovery visual profile."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V40 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/destination-v40.mjs'
module.write_text(r'''// V40 deterministic, collision-checked door approach; no new render effects.
import {routeClear,pathLength,pathAt} from './path-v24.mjs';
export function doorIntent(beat){
 const t=String(beat?.text||'').replace(/«[^»]+»|“[^”]+”|"[^"]+"/g,' ');
 return /(?:направил(?:ся|ась|ись)|подош[её]л|подошла|подошли|пош[её]л|пошла|пошли|приблизил(?:ся|ась|ись)|ид[её]т|ш[её]л|шла|шли|шагнул[аи]?)\s+(?:[а-яё-]+\s+){0,4}(?:к\s+двери|до\s+двери)/iu.test(t);
}
export function destinationRoute(start,door,bounds,obstacles,speed,limit=4){
 const zero={start:start.slice(),direction:[0,1],length:0,speed,blocked:true,source:'v40-door',destination:{kind:'door',status:'blocked',goal:null}};
 if(!door){zero.destination.status='target-missing';return zero;}
 if(!(speed>0)||!door.center.every(Number.isFinite)||!door.normal.every(Number.isFinite)||obstacles.length>48)return zero;
 const r=.36,margin=r+.08,inside=p=>p.every((v,i)=>Number.isFinite(v)&&v>=bounds.min[i]+margin&&v<=bounds.max[i]-margin);
 const clear=(a,b)=>routeClear([a,b],bounds,obstacles,r);
 const n=door.normal,nn=Math.hypot(...n);if(nn<.01)return zero;
 const dir=n.map(v=>v/nn),tangent=[-dir[1],dir[0]];
 const goals=[];
 for(const sign of [1,-1])for(const d of [.78,.98,1.18])for(const side of [0,.24,-.24]){
  const p=door.center.map((v,i)=>v+sign*dir[i]*d+tangent[i]*side);
  if(inside(p)&&clear(p,p))goals.push({p,penalty:Math.abs(side)*.5+(d-.78)*.6});
 }
 if(!inside(start)||!clear(start,start)||!goals.length)return zero;
 const near=goals.find(g=>Math.hypot(g.p[0]-start[0],g.p[1]-start[1])<=.14);
 if(near)return {...zero,blocked:false,destination:{kind:'door',status:'already-near',goal:near.p},source:'v40-door-near'};
 // Visibility graph with corners slightly beyond the expanded collision boxes.
 const nodes=[start.slice(),...goals.map(g=>g.p)];
 for(const b of obstacles)for(const x of [b.min[0]-r-.035,b.max[0]+r+.035])for(const z of [b.min[1]-r-.035,b.max[1]+r+.035]){
  const p=[x,z];if(inside(p)&&clear(p,p))nodes.push(p);
 }
 if(nodes.length>220)return zero;
 const dist=nodes.map(()=>Infinity),prev=nodes.map(()=>-1),done=nodes.map(()=>false);dist[0]=0;
 for(let iter=0;iter<nodes.length;iter++){
  let u=-1;for(let j=0;j<nodes.length;j++)if(!done[j]&&(u<0||dist[j]<dist[u]))u=j;
  if(u<0||!Number.isFinite(dist[u]))break;done[u]=true;
  for(let v=1;v<nodes.length;v++)if(!done[v]&&clear(nodes[u],nodes[v])){
   const d=dist[u]+Math.hypot(nodes[u][0]-nodes[v][0],nodes[u][1]-nodes[v][1]);
   if(d+1e-8<dist[v]){dist[v]=d;prev[v]=u;}
  }
 }
 let best=-1,value=Infinity;for(let i=1;i<=goals.length;i++)if(dist[i]+goals[i-1].penalty<value){value=dist[i]+goals[i-1].penalty;best=i;}
 if(best<0)return zero;
 const points=[];for(let i=best;i>=0;i=prev[i])points.unshift(nodes[i].slice());
 const len=pathLength(points);if(points.length<2||len<1e-6||!routeClear(points,bounds,obstacles,r))return zero;
 return {start:start.slice(),direction:pathAt(points,.001).direction,length:Math.min(len,limit),speed,blocked:false,points,source:'v40-door',destination:{kind:'door',status:'planned',goal:points.at(-1),fullLength:len}};
}
export function actualDoor(T,env){
 let found=null;
 env.group.traverse(o=>{if(!found&&o.visible&&/(?:^|[_ .-])door(?:$|[_ .-])|двер/i.test(o.name||''))found=o;});
 if(!found)return null;
 const box=new T.Box3().setFromObject(found);
 if(box.isEmpty())return null;
 const p=box.getCenter(new T.Vector3()),s=box.getSize(new T.Vector3());
 return {center:[p.x,p.z],normal:s.x<s.z?[1,0]:[0,1]};
}
''')
travel=vendor/'runtime/travel-v18.mjs'
patch(travel,[
 ("import baked from './recast-v24-routes.mjs';","import baked from './recast-v24-routes.mjs';\nimport {doorIntent,destinationRoute,actualDoor} from './destination-v40.mjs';"),
 ("export function createAraTravel(T,actors,env,motions){","export function createAraTravel(T,actors,env,motions,beat=null){"),
 ("const route=chooseBakedRoute(baked.environments?.[env.environmentId]?.[i],starts[i],front,bounds,blockers,speed,limit)||planAraTravel(starts[i],front,bounds,blockers,speed,limit,.36);","const route=i===0&&speed>0&&doorIntent(beat)?destinationRoute(starts[i],actualDoor(T,env),bounds,blockers,speed,limit):chooseBakedRoute(baked.environments?.[env.environmentId]?.[i],starts[i],front,bounds,blockers,speed,limit)||planAraTravel(starts[i],front,bounds,blockers,speed,limit,.36);"),
 ("if(!route.blocked){root.position.x=p.position[0];","if(!route.blocked&&route.length>0){root.position.x=p.position[0];"),
 ("navigation:route.source,waypoints:route.points?.length||2","navigation:route.source,waypoints:route.points?.length||2,destination:route.destination?{...route.destination,remaining:route.destination.goal?Math.hypot(root.position.x-route.destination.goal[0],root.position.z-route.destination.goal[1]):null}:null")
])
# Zero-distance arrival must not divide by zero or create movement.
patch(travel,[("if(route.blocked||!speed||!Number.isFinite(span)||span<=0)","if(route.blocked||!speed||route.length<=0||!Number.isFinite(span)||span<=0)")])
continuity=vendor/'runtime/continuity-v37.mjs'
patch(continuity,[("route=createAraTravel(T,ordered,pilot.env,b.motions);","route=createAraTravel(T,ordered,pilot.env,b.motions,b);")])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[("mode:'ara-pilot-v39-recovery'","mode:'ara-pilot-v40-destination'")])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V39 · восстановление V31","ARA CINE V40 · движение к цели"),("url.searchParams.set('v','39');","url.searchParams.set('v','40');")])
s=ui.read_text().replace('ara-pilot-39','ara-pilot-40').replace('golosovaya-ara-v39-','golosovaya-ara-v40-').replace('ara-v39-qa-','ara-v40-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-39','ara-pilot-40'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=39','araPilot=1&v=40'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:50,checkpointVersion","version:51,checkpointVersion"),
 ("resume.version!==39","resume.version!==40"),
 ("return {version:39,visualProfile:'v31-recovery',count","return {version:40,visualProfile:'v31-recovery',count"),
 ("continuity:null,endPositions:null}","continuity:null,endPositions:null,destination:null,travelMovedFrames:0}"),
 ("b.endPositions=a.endPositions??null;","b.endPositions=a.endPositions??null;b.destination=a.destination??null;if(!Number.isInteger(a.travelMovedFrames)||a.travelMovedFrames<0||a.travelMovedFrames>n)throw Error('Ara audit invalid travel count');b.travelMovedFrames=a.travelMovedFrames;"),
 ("if(Array.isArray(p.travel)&&p.travel.some(v=>v?.blocked))b.blockedTravelFrames++;","if(Array.isArray(p.travel)){if(p.travel.some(v=>v?.blocked))b.blockedTravelFrames++;if(p.travel.some(v=>v?.velocity>.02))b.travelMovedFrames++;const d=p.travel.find(v=>v?.destination)?.destination;if(d)b.destination=d;}")
])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/travel-v18.mjs','runtime/continuity-v37.mjs','runtime/studio-bridge.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V40 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/destination-v40.mjs')
manifest.write_text('\n'.join(rows)+'\n')
for p in [module,travel,continuity,bridge,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import {destinationRoute,doorIntent} from './vendor/ara-pilot/runtime/destination-v40.mjs';
import {routeClear} from './vendor/ara-pilot/runtime/path-v24.mjs';
function fixtures(){
 const b={min:[-4,-4],max:[4,4]},door={center:[0,-3.8],normal:[0,1]},start=[0,1],speed=1.3;
 const ok=(x,label)=>{if(!x)throw Error(label);};
 let count=0;
 const check=(x,l)=>{ok(x,l);count++};
 let p=destinationRoute(start,door,b,[],speed);
 check(!p.blocked&&p.destination.status==='planned','direct route');
 check(routeClear(p.points,b,[]),'direct clearance');
 check(p.destination.goal[1]>-3.4&&p.length<=4,'stand-off and max distance');
 const box={min:[-.6,-1.8],max:[.6,-.5]};
 p=destinationRoute(start,door,b,[box],speed);
 check(!p.blocked&&p.points.length>2,'detour');
 check(routeClear(p.points,b,[box]),'detour clearance');
 check(JSON.stringify(p)===JSON.stringify(destinationRoute(start,door,b,[box],speed)),'deterministic');
 check(destinationRoute(start,door,b,[{min:[-4,-2],max:[4,0]}],speed).blocked,'barrier');
 check(destinationRoute(start,null,b,[],speed).destination.status==='target-missing','missing');
 check(destinationRoute([0,-3.02],door,b,[],speed).destination.status==='already-near','near');
 check(doorIntent({text:'Мужчина направился к двери.'}),'intent');
 check(doorIntent({text:'Мужчина подошёл медленно к двери.'}),'intent adverb');
 check(!doorIntent({text:'Она сказала: «Он пошёл к двери».'}),'quote');
 check(!doorIntent({text:'Мужчина указал на дверь.'}),'point only');
 return count;
}
console.log('PASS V40 '+fixtures()+' route fixtures; actual GPU/scene NOT TESTED');'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
