"""Optional V9 materials; keep V8 intact when package is absent."""
from pathlib import Path
import hashlib,json,zipfile
root=Path.cwd();archive=root/'ara-v9-materials.zip'
if not archive.exists():print('Ara V9 archive absent: retain V8');raise SystemExit(0)
if not (root/'ara-v8-appearance.zip').exists():raise SystemExit('V9 requires V8')
sha=lambda b:hashlib.sha256(b).hexdigest()
if sha(archive.read_bytes())!='2478be8acdab0bf21a31b525eb44d187e2cccba3be83bb69252f01b9c85101c9':raise SystemExit('V9 archive SHA mismatch')
vendor=root/'vendor/ara-pilot';dest=vendor/'pilot/materials-v9'
expected={'skin-normal.jpg','eyes-amber.png','eyes-hazel.png'}
with zipfile.ZipFile(archive) as z:
    names=z.namelist()
    if len(names)!=5 or set(names)!=expected|{'manifest.json','CC0-1.0.txt'}:raise SystemExit('V9 archive paths')
    m=json.loads(z.read('manifest.json'))
    if m['version']!=1 or len(m['assets'])!=3 or {a['path'] for a in m['assets']}!=expected:raise SystemExit('V9 manifest')
    for a in m['assets']:
        b=z.read(a['path'])
        if a['license']!='CC0-1.0' or sha(b)!=a['sha256'] or len(b)!=a['size']:raise SystemExit('V9 texture SHA mismatch')
    dest.mkdir()
    for n in names:(dest/n).write_bytes(z.read(n))
def patch(path,pairs):
    s=path.read_text()
    for a,b in pairs:
        if s.count(a)!=1:raise SystemExit('V9 anchor mismatch: '+a[:100])
        s=s.replace(a,b,1)
    path.write_text(s)
module=vendor/'runtime/face-v9.mjs'
module.write_bytes((root/'scripts/ara-v9-face.mjs').read_bytes())
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[
 ('import {attachAraHair}', 'import {applyAraMaterials,applyAraGaze,refineAraSpeech} from "./face-v9.mjs";\nimport {attachAraHair}'),
 ("const env=await assembleApartment(T,loader,base+'/environment');scene.add(env.group);",
  "const env=await assembleApartment(T,loader,base+'/environment');scene.add(env.group);\n const tx=new T.TextureLoader();const [skin,amber,hazel]=await Promise.all(['skin-normal.jpg','eyes-amber.png','eyes-hazel.png'].map(n=>tx.loadAsync(base+'/materials-v9/'+n)));"),
 ("}}}});scene.add(root);return {id,root,sample};","}}}});applyAraMaterials(root,T,{skin,eyes:i?amber:hazel});scene.add(root);return {id,root,sample};"),
 ("const channels={...frame.channels,jawOpen:i===0?clamp(speechEnergy*.72):0};applyFace(actors[i].root,{...frame,channels,viseme:null,speechActivity:i===0?speechEnergy:0});",
  "const channels=refineAraSpeech(frame.channels,speechEnergy,i===0);applyFace(actors[i].root,{...frame,channels,viseme:null,speechActivity:i===0?speechEnergy:0});applyAraGaze(actors[i].root,t,phase,i);")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("pilot.drawAt(actual,engine.speechOpenAt(actual)||0,t);",
  "const energy=.2*(engine.speechOpenAt(Math.max(0,actual-.04))||0)+.6*(engine.speechOpenAt(actual)||0)+.2*(engine.speechOpenAt(Math.min(total,actual+.04))||0);pilot.drawAt(actual,energy,t);"),
 ("mode:'ara-pilot-v8'","mode:'ara-pilot-v9'")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[('ARA PILOT V8 · причёски MakeHuman','ARA PILOT V9 · материалы кожи, глаз и причёски MakeHuman')])
s=ui.read_text().replace('ara-pilot-8','ara-pilot-9').replace('golosovaya-ara-v8-','golosovaya-ara-v9-').replace('golosovaya-ara-pilot-v8','golosovaya-ara-pilot-v9')
ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-8','ara-pilot-9'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=8','araPilot=1&v=9'))
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/pilot-runtime.mjs','runtime/studio-bridge.mjs'}
rows=[];seen=set()
for line in manifest.read_text().splitlines():
    h,p=line.split('  payload/',1)
    if p in changed:h=sha((vendor/p).read_bytes());seen.add(p)
    rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V9 hash rows')
for f in [module,*sorted(dest.iterdir())]:rows.append(sha(f.read_bytes())+'  payload/'+f.relative_to(vendor).as_posix())
manifest.write_text('\n'.join(rows)+'\n')
print('PASS V9: three source textures verified; eye and speech refinement installed')
