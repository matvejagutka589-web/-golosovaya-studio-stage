"""V16 standing-animation fix, preview only. Preserve locomotion and voice/export."""
from pathlib import Path
import hashlib
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V16 anchor mismatch: '+a[:120])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/stance-v16.mjs'
module.write_bytes((root/'scripts/ara-v16-stance.mjs').read_bytes())
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[
 ('import {retargetAraMotion','import {stabilizeStandingClip} from "./stance-v16.mjs";\nimport {retargetAraMotion'),
 ("if(motionData[i])gltf.animations.push(retargetAraMotion(T,root,motionData[i].meta,motionData[i].buffer,'Selected'));","if(motionData[i]){const m=motionData[i];const selected=retargetAraMotion(T,root,m.meta,m.buffer,'Selected');gltf.animations.push(stabilizeStandingClip(selected,gltf.animations.find(c=>c.name==='Idle'),m.meta));}")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[("mode:'ara-pilot-v15'","mode:'ara-pilot-v16'")])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA PILOT V15 · многосценовый фильм · 65 персонажей · 113 движений · 15 локаций","ARA PILOT V16 · стабилизация стоячих поз · многосценовый фильм"),("url.searchParams.set('v','15');","url.searchParams.set('v','16');")])
s=ui.read_text().replace('ara-pilot-15','ara-pilot-16').replace('golosovaya-ara-v15-','golosovaya-ara-v16-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-15','ara-pilot-16'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=15','araPilot=1&v=16'))
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/pilot-runtime.mjs','runtime/studio-bridge.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V16 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/stance-v16.mjs')
manifest.write_text('\n'.join(rows)+'\n')
print('PASS V16 installer: standing clip pelvis/leg layers, selected motion paths only')
