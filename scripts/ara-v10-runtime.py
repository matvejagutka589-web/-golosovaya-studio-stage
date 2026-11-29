"""V10 uses already uploaded assets; no new binary archive. Preserve V9 audio export."""
from pathlib import Path
import hashlib,json
root=Path.cwd()
if not (root/'ara-v9-materials.zip').exists():print('Ara V10 requires V9 assets; keeping previous preview');raise SystemExit(0)
vendor=root/'vendor/ara-pilot'
def patch(path,pairs):
    s=path.read_text()
    for a,b in pairs:
        if s.count(a)!=1:raise SystemExit('V10 anchor mismatch: '+a[:120])
        s=s.replace(a,b,1)
    path.write_text(s)
module=vendor/'runtime/hands-v10.mjs'
module.write_bytes((root/'scripts/ara-v10-hands.mjs').read_bytes())
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[
 ('import {applyAraMaterials','import {createHandRefinement,actingWeights} from "./hands-v10.mjs";\nimport {applyAraMaterials'),
 ('const sample=actorSampler(gltf);const hair=','const sample=actorSampler(gltf);const hands=createHandRefinement(root);const hair='),
 ('return {id,root,sample};','return {id,root,sample,hands};'),
 ("const speech=speechEnergy>.045;const weight=.38+.30*speechEnergy;actors[0].sample(speech?'Talk':'Idle',t,speech?{from:'Idle',time:t,weight}:{from:'Talk',time:t,weight:1});",
  "const weights=actingWeights(speechEnergy,phase);actors[0].sample('Talk',t,{from:'Idle',time:t,weight:weights.talk});"),
 ("actors[1].sample(phase<3.5?'Idle':'Nod',phase<3.5?t:phase-3.5,phase>=3.5?{from:'Idle',time:t,weight:Math.min(.72,(phase-3.5)/.35)}:null);",
  "actors[1].sample('Nod',Math.max(0,phase-3.5),{from:'Idle',time:t,weight:weights.nod});actors[0].hands(t,speechEnergy);actors[1].hands(t,0);"),
 ("const layout={prop_sofa_01:[0,0,-1.75],prop_wooden_bookshelf_worn:[1.15,0,-2.65],prop_potted_plant_01:[-1.15,0,-2.2],prop_armchair_01:[-1.85,0,-1.35]};if(layout[spec.propId])o.position.fromArray(layout[spec.propId]);",
  "const layout={prop_sofa_01:[0,0,-2.28],prop_wooden_bookshelf_worn:[1.57,0,-2.65],prop_potted_plant_01:[-1.17,0,-2.59],prop_armchair_01:[-2.0,0,-1.40],prop_coffeetable_01:[-.95,0,-1.12],prop_tea_set_01:[-.95,.526,-1.12],prop_desk_lamp_arm_01:[-1.92,.84,-2.45]};if(layout[spec.propId])o.position.fromArray(layout[spec.propId]);if(spec.propId==='prop_woodentable_02'&&spec.position[0]<0){o.position.set(-1.92,0,-2.45);o.scale.set(2.2,1.8,2.2);}")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("mode:'ara-pilot-v9'","mode:'ara-pilot-v10'"),
 ("camera.position.set(-.80,1.52,2.05-.08*(t-2.65));camera.lookAt(-.55,1.43,.2);","camera.position.set(-.92,1.51,2.16-.06*(t-2.65));camera.lookAt(-.55,1.40,.2);"),
 ("camera.position.set(.80,1.51,2.06-.07*(t-4.4));camera.lookAt(.55,1.43,.2);","camera.position.set(.92,1.50,2.16-.06*(t-4.4));camera.lookAt(.55,1.40,.2);"),
 ("['#b8d7ff',.38,[3,2,1]]","['#dceaff',.48,[3,2.4,2]]")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[('ARA PILOT V9 · материалы кожи, глаз и причёски MakeHuman','ARA PILOT V10 · кисти, плавная пластика и постановка сцены')])
s=ui.read_text().replace('ara-pilot-9','ara-pilot-10').replace('golosovaya-ara-v9-','golosovaya-ara-v10-').replace('golosovaya-ara-pilot-v9','golosovaya-ara-pilot-v10')
ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-9','ara-pilot-10'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=9','araPilot=1&v=10'))
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/pilot-runtime.mjs','runtime/studio-bridge.mjs'}
sha=lambda b:hashlib.sha256(b).hexdigest()
rows=[];seen=set()
for line in manifest.read_text().splitlines():
    h,p=line.split('  payload/',1)
    if p in changed:h=sha((vendor/p).read_bytes());seen.add(p)
    rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V10 hash rows')
rows.append(sha(module.read_bytes())+'  payload/runtime/hands-v10.mjs')
manifest.write_text('\n'.join(rows)+'\n')
print('V10: hand articulation, continuous acting weights, existing props staged; no audio changes')
