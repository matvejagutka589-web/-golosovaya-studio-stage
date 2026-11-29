"""Preview-only: director shot coverage and multi-pose camera preflight."""
from pathlib import Path
import hashlib
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V22 anchor mismatch: '+a[:120])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/cine-v22.mjs';module.write_bytes((root/'scripts/ara-cine-v22.mjs').read_bytes())
cam=vendor/'runtime/camera-v17.mjs';cam.write_bytes((root/'scripts/ara-cine-v22-camera.mjs').read_bytes())
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {frameAraV17} from './camera-v17.mjs';","import {frameCineV22} from './cine-v22.mjs';"),
 ("pilot.drawAt(local,energy,phase,span,{speech,emotion});const shot=frameAraV17(T,camera,pilot.actors,phase,cameraMode,pilot.env);","""const poseAt=at=>{
  const global=beat?beat.start+at:at;
  const e=.2*(engine.speechOpenAt(Math.max(0,global-.04))||0)+.6*(engine.speechOpenAt(global)||0)+.2*(engine.speechOpenAt(Math.min(total,global+.04))||0);
  pilot.drawAt(at,e,Math.max(0,Math.min(6,at/span*6)),span,{speech:sampleAraVisemes(timeline,global,e),emotion});
 };
 const shot=frameCineV22(T,w,local,span,beat||{motions},poseAt,beat?.index??-1);"""),
 ("mode:'ara-pilot-v21'","mode:'ara-pilot-v22-cine'"),
 ("actualShot:shot.shot,cameraAccepted:","cine:shot.cine,actualShot:shot.shot,cameraAccepted:")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA PILOT V21 · контроль экспорта · многосценовый фильм","ARA CINE V22 · автоматическая операторская работа"),("url.searchParams.set('v','21');","url.searchParams.set('v','22');")])
s=ui.read_text().replace('ara-pilot-21','ara-pilot-22').replace('golosovaya-ara-v21-','golosovaya-ara-v22-').replace('ara-v21-qa-','ara-v22-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-21','ara-pilot-22'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=21','araPilot=1&v=22'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[("version:35,checkpointVersion","version:36,checkpointVersion")])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/camera-v17.mjs','runtime/studio-bridge.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('Cine V22 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/cine-v22.mjs')
manifest.write_text('\n'.join(rows)+'\n')
print('PASS Cine V22 installer: bounded shot coverage and multi-pose angle selection')
