"""Preview-only: use existing AO maps, restrained PBR and lighting, continuous outdoor ground."""
from pathlib import Path
import hashlib
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V20 anchor mismatch: '+a[:120])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/look-v20.mjs';module.write_bytes((root/'scripts/ara-v20-look.mjs').read_bytes())
env=vendor/'runtime/environment-v13.mjs'
patch(env,[
 ("['roughness','roughnessMap'],['metallic','metalnessMap']","['roughness','roughnessMap'],['metallic','metalnessMap'],['ao','aoMap']"),
 ("if(mat.normalMap)mat.normalScale.set(.65,.65);return mat;","if(mat.normalMap)mat.normalScale.set(.65,.65);if(mat.aoMap){mat.aoMap.channel=0;mat.aoMapIntensity=Math.min(.85,m.defaults?.aoMapIntensity??.7);}return mat;")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {frameAraV17} from './camera-v17.mjs';","import {frameAraV17} from './camera-v17.mjs';\nimport {improveAraLook} from './look-v20.mjs';"),
 ("applyAraEnvironmentLighting(T,r,scene,pilot.env,hdr);","applyAraEnvironmentLighting(T,r,scene,pilot.env,hdr);const look=improveAraLook(T,r,scene,pilot);"),
 ("state={key,renderer:r,scene,camera,pilot,motions:","state={key,renderer:r,scene,camera,pilot,look,motions:"),
 ("mode:'ara-pilot-v19'","mode:'ara-pilot-v20'"),
 ("travel:pilot.travelProof,facialMode:","look:w.look,travel:pilot.travelProof,facialMode:")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA PILOT V19 · мимика и артикуляция · многосценовый фильм","ARA PILOT V20 · материалы и освещение · многосценовый фильм"),("url.searchParams.set('v','19');","url.searchParams.set('v','20');")])
s=ui.read_text().replace('ara-pilot-19','ara-pilot-20').replace('golosovaya-ara-v19-','golosovaya-ara-v20-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-19','ara-pilot-20'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=19','araPilot=1&v=20'))
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/environment-v13.mjs','runtime/studio-bridge.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V20 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/look-v20.mjs')
manifest.write_text('\n'.join(rows)+'\n')
print('PASS V20 installer: AO maps, shared micro normals, balanced lights, ground extension; no audio changes')
