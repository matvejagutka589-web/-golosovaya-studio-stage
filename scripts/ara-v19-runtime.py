"""Preview-only text-timed, audio-gated visemes and scene emotion."""
from pathlib import Path
import hashlib
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V19 anchor mismatch: '+a[:120])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/face-v19.mjs';module.write_bytes((root/'scripts/ara-v19-face.mjs').read_bytes())
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[
 ('import {createAraTravel','import {applyAraActing} from "./face-v19.mjs";\nimport {createAraTravel'),
 ("drawAt(t,speechEnergy=0,phase=t,span=6){","drawAt(t,speechEnergy=0,phase=t,span=6,acting=null){"),
 ("const channels=refineAraSpeech(frame.channels,speechEnergy,i===0);applyFace(actors[i].root,{...frame,channels,viseme:null,speechActivity:i===0?speechEnergy:0});","if(acting)applyAraActing(actors[i].root,frame,acting.speech,acting.emotion,i);else{const channels=refineAraSpeech(frame.channels,speechEnergy,i===0);applyFace(actors[i].root,{...frame,channels,viseme:null,speechActivity:i===0?speechEnergy:0});}")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {frameAraV17} from './camera-v17.mjs';","import {frameAraV17} from './camera-v17.mjs';\nimport {buildAraVisemeTimeline,sampleAraVisemes} from './face-v19.mjs';\nconst actingCache=new WeakMap();"),
 ("pilot.drawAt(local,energy,phase,span);","""const captions=engine.options.captions;let timeline=[];
 if(Array.isArray(captions)){let cached=actingCache.get(captions);if(!cached||cached.duration!==total){cached={duration:total,cues:buildAraVisemeTimeline(captions,total)};actingCache.set(captions,cached);}timeline=cached.cues;}
 const semanticScene=engine.options.plan?.scenes?.find(s=>actual>=s.start&&actual<s.end);
 const emotion=beat?.emotion||semanticScene?.emotion||'neutral',speech=sampleAraVisemes(timeline,actual,energy);
 pilot.drawAt(local,energy,phase,span,{speech,emotion});"""),
 ("mode:'ara-pilot-v18'","mode:'ara-pilot-v19'"),
 ("travel:pilot.travelProof,actualShot:","travel:pilot.travelProof,facialMode:'text-timed-audio-gated',emotion,visemeWeights:speech.weights,actualShot:")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA PILOT V18 · перемещение героев · многосценовый фильм","ARA PILOT V19 · мимика и артикуляция · многосценовый фильм"),("url.searchParams.set('v','18');","url.searchParams.set('v','19');")])
s=ui.read_text().replace('ara-pilot-18','ara-pilot-19').replace('golosovaya-ara-v18-','golosovaya-ara-v19-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-18','ara-pilot-19').replace('ara-director-v14.js?v=14','ara-director-v14.js?v=19'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=18','araPilot=1&v=19'))
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/pilot-runtime.mjs','runtime/studio-bridge.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V19 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/face-v19.mjs')
manifest.write_text('\n'.join(rows)+'\n')
print('PASS V19 installer: caption-timed visemes, energy gate, emotion layers; original audio mux unchanged')
