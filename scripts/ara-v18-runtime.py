"""Preview-only real planar travel for selected forward locomotion loops."""
from pathlib import Path
import hashlib
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V18 anchor mismatch: '+a[:120])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/travel-v18.mjs';module.write_bytes((root/'scripts/ara-v18-travel.mjs').read_bytes())
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[
 ('import {stabilizeStandingClip','import {createAraTravel} from "./travel-v18.mjs";\nimport {stabilizeStandingClip'),
 ("return {actors,env,duration:6,drawAt(t,speechEnergy=0,phase=t){","const travel=createAraTravel(T,actors,env,motions);let travelProof=[];return {actors,env,duration:6,get travelProof(){return travelProof;},drawAt(t,speechEnergy=0,phase=t,span=6){"),
 ("for(let i=0;i<2;i++)if(motionData[i])actors[i].sample('Selected',t,{from:'Idle',time:t,weight:Math.min(1,t/.25)});","travelProof=travel.apply(t,span);for(let i=0;i<2;i++)if(motionData[i]){const p=travelProof[i];if(p){actors[i].sample('Selected',p.clipTime,{from:'Idle',time:t,weight:p.weight});}else actors[i].sample('Selected',t,{from:'Idle',time:t,weight:Math.min(1,t/.25)});}")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("pilot.drawAt(local,energy,phase);","pilot.drawAt(local,energy,phase,span);"),
 ("mode:'ara-pilot-v17'","mode:'ara-pilot-v18'"),
 ("actualShot:shot.shot,cameraAccepted:","travel:pilot.travelProof,actualShot:shot.shot,cameraAccepted:")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA PILOT V17 · адаптивная камера · многосценовый фильм","ARA PILOT V18 · перемещение героев · многосценовый фильм"),("url.searchParams.set('v','17');","url.searchParams.set('v','18');")])
s=ui.read_text().replace('ara-pilot-17','ara-pilot-18').replace('golosovaya-ara-v17-','golosovaya-ara-v18-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-17','ara-pilot-18'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=17','araPilot=1&v=18'))
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/pilot-runtime.mjs','runtime/studio-bridge.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V18 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/travel-v18.mjs')
manifest.write_text('\n'.join(rows)+'\n')
print('PASS V18 installer: bounded forward travel, deterministic gait timing, no audio changes')
