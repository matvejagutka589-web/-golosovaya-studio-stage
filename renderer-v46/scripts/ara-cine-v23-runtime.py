"""Preview-only: pinned procedural motion solver and conservative Ara upper-body adapter."""
from pathlib import Path
import hashlib,shutil
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V23 anchor mismatch: '+a[:120])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/gesture-v23.mjs';module.write_bytes((root/'scripts/ara-cine-v23-gesture.mjs').read_bytes())
upstream=vendor/'runtime/three-ws-motion';shutil.copytree(root/'third-party/three-ws-motion',upstream)
notice=vendor/'pilot/THREE-WS-MOTION-LICENSE.txt';notice.write_bytes((upstream/'LICENSE').read_bytes())
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {frameCineV22} from './cine-v22.mjs';","import {frameCineV22} from './cine-v22.mjs';\nimport {gestureKind,applyProceduralGesture} from './gesture-v23.mjs';"),
 ("const poseAt=at=>{","const kind=gestureKind(beat),actor=pilot.actors[0];let procedural=null;\n const poseAt=at=>{"),
 ("pilot.drawAt(at,e,Math.max(0,Math.min(6,at/span*6)),span,{speech:sampleAraVisemes(timeline,global,e),emotion});","pilot.drawAt(at,e,Math.max(0,Math.min(6,at/span*6)),span,{speech:sampleAraVisemes(timeline,global,e),emotion});procedural=kind?applyProceduralGesture(T,actor.root,kind,at,span):null;"),
 ("mode:'ara-pilot-v22-cine'","mode:'ara-pilot-v23-cine'"),
 ("cine:shot.cine,actualShot:","procedural:procedural||null,cine:shot.cine,actualShot:")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V22 · автоматическая операторская работа","ARA CINE V23 · процедурная актёрская пластика"),("url.searchParams.set('v','22');","url.searchParams.set('v','23');")])
s=ui.read_text().replace('ara-pilot-22','ara-pilot-23').replace('golosovaya-ara-v22-','golosovaya-ara-v23-').replace('ara-v22-qa-','ara-v23-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-22','ara-pilot-23'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=22','araPilot=1&v=23'))
export=root/'web/video-editor/motion-offline-export.js';patch(export,[("version:36,checkpointVersion","version:37,checkpointVersion")])
manifest=vendor/'PAYLOAD-SHA256.txt';rows=[];seen=False
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p=='runtime/studio-bridge.mjs':h=hashlib.sha256(bridge.read_bytes()).hexdigest();seen=True
 rows.append(h+'  payload/'+p)
if not seen:raise SystemExit('Cine V23 bridge hash missing')
for p in [module,notice,*sorted(x for x in upstream.rglob('*') if x.is_file())]:
 rows.append(hashlib.sha256(p.read_bytes()).hexdigest()+'  payload/'+p.relative_to(vendor).as_posix())
manifest.write_text('\n'.join(rows)+'\n')
print('PASS Cine V23 installer: pinned three-ws-motion and direction retargeting')
