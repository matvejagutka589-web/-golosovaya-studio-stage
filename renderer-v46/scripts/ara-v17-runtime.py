"""Preview-only camera framing and enclosed indoor sets."""
from pathlib import Path
import hashlib
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V17 anchor mismatch: '+a[:120])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/camera-v17.mjs';module.write_bytes((root/'scripts/ara-v17-camera.mjs').read_bytes())
env=vendor/'runtime/environment-v13.mjs'
patch(env,[
 ("const surfaces=e.surfaces.filter(s=>s.id!=='ceiling');","const surfaces=e.surfaces;"),
 ("group.add(...meshes,...objects);group.updateMatrixWorld(true);","""group.add(...meshes,...objects);
 if(e.indoor&&!group.getObjectByName('wall_front')){
  const back=group.getObjectByName('wall_back'),floor=e.surfaces.find(s=>s.id==='floor');
  if(back&&floor){const front=back.clone();front.name='wall_front';front.position.z=2*floor.position[2]-back.position.z;group.add(front);}
 }
 group.updateMatrixWorld(true);""")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {applyAraEnvironmentLighting,frameAraEnvironment} from './environment-v13.mjs';","import {applyAraEnvironmentLighting} from './environment-v13.mjs';\nimport {frameAraV17} from './camera-v17.mjs';"),
 ("frameAraEnvironment(T,camera,pilot.actors,phase,cameraMode);","const shot=frameAraV17(T,camera,pilot.actors,phase,cameraMode,pilot.env);"),
 ("mode:'ara-pilot-v16'","mode:'ara-pilot-v17'"),
 ("episode:beat?.index??null,time:actual,triangles:","episode:beat?.index??null,time:actual,actualShot:shot.shot,cameraAccepted:shot.accepted,faceDot:shot.face,framingExtent:shot.extent,blocked:shot.blocked,triangles:")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA PILOT V16 · стабилизация стоячих поз · многосценовый фильм","ARA PILOT V17 · адаптивная камера · многосценовый фильм"),("url.searchParams.set('v','16');","url.searchParams.set('v','17');")])
s=ui.read_text().replace('ara-pilot-16','ara-pilot-17').replace('golosovaya-ara-v16-','golosovaya-ara-v17-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-16','ara-pilot-17'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=16','araPilot=1&v=17'))
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/environment-v13.mjs','runtime/studio-bridge.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V17 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/camera-v17.mjs')
manifest.write_text('\n'.join(rows)+'\n')
print('PASS V17 installer: adaptive camera and indoor walls; no audio changes')
