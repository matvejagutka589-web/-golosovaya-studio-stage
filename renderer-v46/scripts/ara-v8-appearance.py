"""Optional verified appearance assets. Existing V7 is preserved until the exact archive is uploaded."""
from pathlib import Path
import hashlib,json,zipfile,struct
root=Path.cwd()
archive=root/'ara-v8-appearance.zip'
if not archive.exists():
    print('Ara V8 appearance package absent: retaining verified V7')
    raise SystemExit(0)
sha=lambda b:hashlib.sha256(b).hexdigest()
if sha(archive.read_bytes())!='f5fe48a40e8b382f638c7e67b6476b24f9039ddd75763f61bb7ec39d92206c78':
    raise SystemExit('Ara V8 archive SHA-256 mismatch')
vendor=root/'vendor/ara-pilot'
dest=vendor/'pilot/appearance'
expected={f'{actor}-lod{lod}-hair.glb' for actor in ['athletic-man','businesswoman'] for lod in [0,1]}
with zipfile.ZipFile(archive) as z:
    names=z.namelist()
    if len(names)!=6 or set(names)!=expected|{'manifest.json','CC0-1.0.txt'}:raise SystemExit('Unexpected appearance archive paths')
    m=json.loads(z.read('manifest.json'))
    if m['version']!=1 or len(m['assets'])!=4 or {a['path'] for a in m['assets']}!=expected:raise SystemExit('Invalid appearance manifest')
    for a in m['assets']:
        b=z.read(a['path']);target=vendor/'pilot'/f"{a['actor']}-lod{a['lod']}.glb"
        if a['license']!='CC0-1.0' or sha(b)!=a['sha256'] or len(b)!=a['size'] or sha(target.read_bytes())!=a['targetSHA256']:raise SystemExit('Appearance asset/target mismatch')
        if struct.unpack_from('<3I',b)!=(0x46546c67,2,len(b)):raise SystemExit('Invalid appearance GLB')
    dest.mkdir()
    for n in names:(dest/n).write_bytes(z.read(n))
runtime=vendor/'runtime/pilot-runtime.mjs'
module=vendor/'runtime/appearance.mjs'
module.write_bytes((root/'scripts/ara-v8-appearance.mjs').read_bytes())
def patch(path,pairs):
    s=path.read_text()
    for a,b in pairs:
        if s.count(a)!=1:raise SystemExit('V8 anchor mismatch: '+a[:100])
        s=s.replace(a,b,1)
    path.write_text(s)
patch(runtime,[
 ('import {createPoseCalibration}','import {attachAraHair} from "./appearance.mjs";\nimport {createPoseCalibration}'),
 ('const sample=actorSampler(gltf);root.position.set','const sample=actorSampler(gltf);const hair=await loader.loadAsync(base+"/"+ "appearance/"+id+"-lod"+lod+"-hair.glb");attachAraHair(root,hair.scene);root.position.set')
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[("mode:'ara-pilot-v7'","mode:'ara-pilot-v8'")])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[('ARA PILOT V7 · озвучка из Голосовой','ARA PILOT V8 · причёски MakeHuman · озвучка из Голосовой')])
s=ui.read_text().replace('ara-pilot-7','ara-pilot-8').replace('golosovaya-ara-v7-','golosovaya-ara-v8-').replace('golosovaya-ara-pilot-v7','golosovaya-ara-pilot-v8')
ui.write_text(s)
html=root/'web/video-editor/index.html'
html.write_text(html.read_text().replace('ara-pilot-7','ara-pilot-8'))
parent=root/'web/video-workspace.js'
parent.write_text(parent.read_text().replace('araPilot=1&v=7','araPilot=1&v=8'))
manifest=vendor/'PAYLOAD-SHA256.txt'
changed={'runtime/pilot-runtime.mjs','runtime/studio-bridge.mjs'}
rows=[];seen=set()
for line in manifest.read_text().splitlines():
    h,p=line.split('  payload/',1)
    if p in changed:h=sha((vendor/p).read_bytes());seen.add(p)
    rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V8 missing hash rows')
for f in [module,*sorted(dest.iterdir())]:
    rows.append(sha(f.read_bytes())+'  payload/'+f.relative_to(vendor).as_posix())
manifest.write_text('\n'.join(rows)+'\n')
print('PASS V8: four validated MakeHuman hair GLBs, exact target binding, original narration/export unchanged')
