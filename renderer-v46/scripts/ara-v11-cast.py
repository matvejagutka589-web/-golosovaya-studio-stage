"""Preview-only pinned mobile cast intake."""
from pathlib import Path
import hashlib,json,zipfile,struct,re
root=Path.cwd()
hashes=[
 '34b8eee4cf87ef45c3575c83cf35665cdb2f09cfde6aaf0fd4c7847efef72acf',
 '108bf4cd4b970c0f4d612162a114478c7ea60363c08f503949540c4672632181',
 'd2a7f6fd18f6b336969b34e7a18a533737b49ede6d0565f55bf4053b70f01d7e',
 '8edda9cf6149f4dcb17a0c6032e6966416bd52ecb015d1c4f4881e4a82242a8e',
 'b184330d121341c064d490ff53803fef5113d8412b9f758c1719053222e581a6',
 '3aacc2b86a17b334f6b3fd67c215cc76301832b6005f41a5420f61bd7d7ff74f']
packs=[root/f'ara-v11-cast-{i:02}.zip' for i in range(1,7)]
if not all(p.exists() for p in packs):
 print('Ara V11: complete six-pack set not present; retain V10');raise SystemExit(0)
if not (root/'ara-v9-materials.zip').exists() or not (root/'ara-v8-appearance.zip').exists():raise SystemExit('Ara V11 requires V8 and V9 packages')
sha=lambda b:hashlib.sha256(b).hexdigest()
vendor=root/'vendor/ara-pilot';dest=vendor/'pilot/cast';dest.mkdir()
entries=[];new=[];ids={'athletic-man','businesswoman'}
lic={'LICENSE-CC0-1.0-MAKEHUMAN.txt','LICENSE-MIT-ARA3D.txt','LICENSES-SUMMARY.md'}
for idx,(p,h) in enumerate(zip(packs,hashes),1):
 if sha(p.read_bytes())!=h:raise SystemExit('V11 pack SHA mismatch: '+p.name)
 with zipfile.ZipFile(p) as z:
  m=json.loads(z.read('manifest.json'));rs=m['assets']
  if m['version']!=1 or m['pack']!=idx or len(rs)!=(11 if idx<6 else 8):raise SystemExit('V11 pack manifest')
  expected={a['path'] for a in rs}|lic|{'manifest.json'}
  if set(z.namelist())!=expected or len(z.namelist())!=len(expected):raise SystemExit('V11 unexpected archive paths')
  for a in rs:
   id=a['id'];n=a['path']
   if not re.fullmatch(r'[a-z0-9-]+',id) or id in ids or n!=id+'-lod1.glb' or a['lod']!=1:raise SystemExit('V11 invalid cast record')
   b=z.read(n)
   if sha(b)!=a['sha256'] or len(b)!=a['bytes'] or struct.unpack_from('<3I',b)!=(0x46546c67,2,len(b)):raise SystemExit('V11 asset integrity: '+n)
   if [c['name'] for c in a['clips']]!=['Idle','Talk','Walk','Nod'] or any(c['mappedBones']!=52 for c in a['clips']):raise SystemExit('V11 clip integrity')
   f=dest/n;f.write_bytes(b);new.append(f);ids.add(id);entries.append(a)
  f=dest/f'pack-{idx:02}.json';f.write_bytes(z.read('manifest.json'));new.append(f)
  if idx==1:
   for n in sorted(lic):
    f=dest/n;f.write_bytes(z.read(n));new.append(f)
if len(entries)!=63 or len(ids)!=65:raise SystemExit('V11 incomplete catalog')
catalog=dest/'catalog.json'
catalog.write_text(json.dumps({'version':11,'characters':[{'id':'athletic-man','name':'Athletic man','path':'../athletic-man-lod1.glb'},{'id':'businesswoman','name':'Businesswoman','path':'../businesswoman-lod1.glb'},*entries]},ensure_ascii=False))
new.append(catalog)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V11 anchor mismatch: '+a[:110])
  s=s.replace(a,b,1)
 path.write_text(s)
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[
 ("base='/integrated-pilot',lod=1}","base='/integrated-pilot',lod=1,cast=['athletic-man','businesswoman']}"),
 ("Promise.all(['athletic-man','businesswoman'].map(async(id,i)=>{const gltf=await loader.loadAsync("+chr(96)+chr(36)+"{base}/"+chr(36)+"{id}-lod"+chr(36)+"{lod}.glb"+chr(96)+");",
  "Promise.all(cast.map(async(id,i)=>{const original=['athletic-man','businesswoman'].includes(id);const gltf=await loader.loadAsync(base+'/'+(original?'':'cast/')+id+'-lod'+lod+'.glb');"),
 ('const hair=await loader.loadAsync(base+"/"+ "appearance/"+id+"-lod"+lod+"-hair.glb");attachAraHair(root,hair.scene);','if(original){const hair=await loader.loadAsync(base+"/appearance/"+id+"-lod"+lod+"-hair.glb");attachAraHair(root,hair.scene);}'),
 ("applyAraMaterials(root,T,{skin,eyes:i?amber:hazel});","if(original)applyAraMaterials(root,T,{skin,eyes:id==='businesswoman'?amber:hazel});")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("const pilot=await createPilot({T,loader:new GLTFLoader(),scene,base:'/integrated-pilot',lod:1});",
  "const catalogResponse=await fetch('/integrated-pilot/cast/catalog.json');if(!catalogResponse.ok)throw Error('Ara cast catalog unavailable');const catalog=await catalogResponse.json();const allowed=new Set(catalog.characters.map(a=>a.id));const query=new URLSearchParams(location.search);const cast=[query.get('actor1')||'athletic-man',query.get('actor2')||'businesswoman'];if(cast.some(id=>!allowed.has(id)))throw Error('Unknown Ara cast');const pilot=await createPilot({T,loader:new GLTFLoader(),scene,base:'/integrated-pilot',lod:1,cast});"),
 ("pilot.actors.map(a=>a.id).join(',')!=='athletic-man,businesswoman'","pilot.actors.map(a=>a.id).join(',')!==cast.join(',')"),
 ("mode:'ara-pilot-v10'","mode:'ara-pilot-v11'"),
 ("camera.updateProjectionMatrix();\n renderer.render(scene,camera);",
  """if(pilot.actors.map(a=>a.id).join(',')!=='athletic-man,businesswoman'){
  const heads=pilot.actors.map(a=>a.root.getObjectByName('Head').getWorldPosition(new T.Vector3()));
  if(t<2.65){const h=Math.max(...heads.map(p=>p.y));camera.position.y+=Math.max(0,h-1.58)*.35;camera.lookAt(0,Math.max(.7,h*.57),.2);}
  else{const k=t<4.4?0:1,p=heads[k];camera.position.y=p.y+.04;camera.lookAt(p.x,p.y-.15,p.z);}
 }
 camera.updateProjectionMatrix();
 renderer.render(scene,camera);""")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[
 ("const ARA_SCRIPT=", """const araCastQuery=new URLSearchParams(location.search);
const araCast=[araCastQuery.get('actor1')||'athletic-man',araCastQuery.get('actor2')||'businesswoman'];
const ARA_SCRIPT="""),
 ("plan.araPilot=araDedicated;","plan.araPilot=araDedicated;if(araDedicated)plan.araCast=araCast.slice();"),
 ("ARA PILOT V10 · кисти, плавная пластика и постановка сцены","ARA PILOT V11 · 65 персонажей · выбираются двое на сцену"),
 ("selector.parentElement.append(info);","""selector.parentElement.append(info);
 const castPanel=document.createElement('div');castPanel.textContent='Загрузка каталога персонажей…';selector.parentElement.append(castPanel);
 fetch('/integrated-pilot/cast/catalog.json').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(catalog=>{
  castPanel.replaceChildren();
  const picks=araCast.map((id,i)=>{const label=document.createElement('label');label.textContent=i?'Собеседник':'Говорящий персонаж';const select=document.createElement('select');select.setAttribute('aria-label',label.textContent);for(const a of catalog.characters){const opt=document.createElement('option');opt.value=a.id;opt.textContent=a.name;select.append(opt);}select.value=id;label.append(select);castPanel.append(label);return select;});
  const button=document.createElement('button');button.type='button';button.textContent='Загрузить выбранных героев';button.onclick=()=>{if(recording||offlineBusy)return;if(voiceFile&&!confirm('При смене героев страница перезагрузится. Озвучку потребуется загрузить повторно. Продолжить?'))return;const url=new URL(location.href);url.searchParams.set('actor1',picks[0].value);url.searchParams.set('actor2',picks[1].value);location.href=url.toString();};castPanel.append(button);
 }).catch(e=>{castPanel.textContent='Ara: каталог не загрузился: '+String(e.message||e);});"""),
 ("indexedDB.open(araDedicated?'golosovaya-ara-pilot-v10':'golosovaya-motion-project-v1',1)","indexedDB.open(araDedicated?'golosovaya-ara-pilot-v11-'+araCast.join('_'):'golosovaya-motion-project-v1',1)")
])
s=ui.read_text().replace('ara-pilot-10','ara-pilot-11').replace('golosovaya-ara-v10-','golosovaya-ara-v11-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-10','ara-pilot-11'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=10','araPilot=1&v=11'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[("p.actors?.join(',')!=='athletic-man,businesswoman'","p.actors?.join(',')!==(engine.options.plan.araCast||['athletic-man','businesswoman']).join(',')")])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/pilot-runtime.mjs','runtime/studio-bridge.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=sha((vendor/p).read_bytes());seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V11 runtime hash rows')
for f in new:rows.append(sha(f.read_bytes())+'  payload/'+f.relative_to(vendor).as_posix())
manifest.write_text('\n'.join(rows)+'\n')
print('PASS V11: 65 cast entries, 63 new mobile GLBs; select two only; all supplied hashes checked')
