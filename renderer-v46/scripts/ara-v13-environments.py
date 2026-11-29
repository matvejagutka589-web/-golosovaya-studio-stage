"""Optional pinned Poly Haven environment packs; preserve V12 when incomplete."""
from pathlib import Path,PurePosixPath
import hashlib,json,zipfile,struct
root=Path.cwd();vendor=root/'vendor/ara-pilot'
packs=[root/f'ara-v13-environments-{i:02}.zip' for i in range(1,4)]
hashes=['e588801d6fabf64b4680e19dbfc0072c94cd6cbc31cd720bdd0a7962bf41e31c','35b3b0e823ff08c4bc71b124588e7976add0849c19b7688e7d7003aaf1ffcb0b','40e26a115360d8006d2fdc5da506490d7e4c6d8a6a7610908d56e993d7fb6ec7']
if not all(p.exists() for p in packs):print('Ara V13: incomplete packs; retain V12');raise SystemExit(0)
if not (vendor/'pilot/motion-v12/catalog.json').exists():raise SystemExit('V13 requires V12')
sha=lambda b:hashlib.sha256(b).hexdigest()
dest=vendor/'pilot/environments-v13';dest.mkdir()
added=[]
for idx,(p,h) in enumerate(zip(packs,hashes),1):
 if sha(p.read_bytes())!=h:raise SystemExit('V13 ZIP SHA '+p.name)
 with zipfile.ZipFile(p) as z:
  m=json.loads(z.read('pack-sha256.json'))
  if len(m)!=[213,5,5][idx-1] or set(z.namelist())!=set(m)|{'pack-sha256.json'} or len(z.namelist())!=len(m)+1:raise SystemExit('V13 pack manifest')
  for n,h in m.items():
   q=PurePosixPath(n)
   if q.is_absolute() or '..' in q.parts or '\\' in n:raise SystemExit('V13 unsafe path')
   d=z.read(n)
   if sha(d)!=h:raise SystemExit('V13 asset hash '+n)
   if n.endswith('.glb') and struct.unpack_from('<3I',d)!=(0x46546c67,2,len(d)):raise SystemExit('V13 GLB integrity')
   f=dest/n
   if f.exists():raise SystemExit('V13 duplicate path')
   f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(d);added.append(f)
  f=dest/f'pack-{idx:02}-sha256.json';f.write_bytes(z.read('pack-sha256.json'));added.append(f)
c=json.loads((dest/'catalog.json').read_text())
if c['version']!=13 or [len(c[k]) for k in ['environments','props','materials','hdris','lighting']]!=[15,42,15,10,7]:raise SystemExit('V13 catalog counts')
module=vendor/'runtime/environment-v13.mjs';module.write_bytes((root/'scripts/ara-v13-scene.mjs').read_bytes())
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V13 anchor mismatch: '+a[:120])
  s=s.replace(a,b,1)
 path.write_text(s)
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[
 ('import {retargetAraMotion','import {loadAraEnvironment} from "./environment-v13.mjs";\nimport {retargetAraMotion'),
 ("motions=['auto','auto']}","motions=['auto','auto'],environmentId='env_apartment'}"),
 ("const env=await assembleApartment(T,loader,base+'/environment');scene.add(env.group);","const env=await loadAraEnvironment(T,loader,base+'/environments-v13',environmentId);scene.add(env.group);"),
 ("root.position.set(i?.55:-.55,i?-.025:-.02,.2);root.rotation.y=i?-.12:.12;","const slot=env.manifest.characterSlots[i];root.position.fromArray(slot.position);root.rotation.y=slot.facingYawRad;")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {RoomEnvironment}","import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';\nimport {applyAraEnvironmentLighting,frameAraEnvironment} from './environment-v13.mjs';\nimport {RoomEnvironment}"),
 ("pm=new T.PMREMGenerator(renderer);room=new RoomEnvironment();const environment=pm.fromScene(room,.04);scene.environment=environment.texture;scene.environmentIntensity=.42;room.dispose();room=null;pm.dispose();pm=null;","// V13 uses only the selected environment HDRI."),
 ("const pilot=await createPilot({T,loader:new GLTFLoader(),scene,base:'/integrated-pilot',lod:1,cast,motions});","const environmentId=query.get('environment')||'env_apartment';const pilot=await createPilot({T,loader:new GLTFLoader(),scene,base:'/integrated-pilot',lod:1,cast,motions,environmentId});const hdr=await new RGBELoader().loadAsync(pilot.env.hdrPath);applyAraEnvironmentLighting(T,renderer,scene,pilot.env,hdr);"),
 ("state={renderer,scene,camera,pilot,motions,rendererName:","state={renderer,scene,camera,pilot,motions,environmentId,rendererName:"),
 ("mode:'ara-pilot-v12'","mode:'ara-pilot-v13'"),
 ("const {renderer,scene,camera,pilot,motions}=araPilotWorld();","const {renderer,scene,camera,pilot,motions,environmentId}=araPilotWorld();"),
 ("motions:motions.slice(),time:t,triangles:","motions:motions.slice(),environmentId,time:t,triangles:")
])
# Replace old three-light setup and legacy fixed apartment camera by bounded markers.
s=bridge.read_text()
a=s.index("   scene.add(new T.HemisphereLight(");b=s.index("   if(pilot.actors.map",a);s=s[:a]+s[b:]
a=s.index(" if(t<2.65){camera.fov=");b=s.index(" renderer.render(scene,camera);",a);s=s[:a]+" frameAraEnvironment(T,camera,pilot.actors,t);\n"+s[b:]
bridge.write_text(s)
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[
 ("const araMotions=[araCastQuery.get('motion1')||'auto',araCastQuery.get('motion2')||'auto'];","const araMotions=[araCastQuery.get('motion1')||'auto',araCastQuery.get('motion2')||'auto'];const araEnvironment=araCastQuery.get('environment')||'env_apartment';"),
 ("plan.araMotions=araMotions.slice();","plan.araMotions=araMotions.slice();plan.araEnvironment=araEnvironment;"),
 ("ARA PILOT V12 · 65 персонажей · 113 движений · тест поз на месте","ARA PILOT V13 · 65 персонажей · 113 движений · 15 локаций"),
 ("const motionPicks=[];","""const motionPicks=[];
  const environmentLabel=document.createElement('label');environmentLabel.textContent='Локация';const environmentPick=document.createElement('select');environmentPick.disabled=true;environmentLabel.append(environmentPick);castPanel.append(environmentLabel);
  fetch('/integrated-pilot/environments-v13/catalog.json').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(c=>{for(const e of c.environments){const opt=document.createElement('option');opt.value=e.id;opt.textContent=e.ruName;environmentPick.append(opt);}environmentPick.value=araEnvironment;environmentPick.disabled=false;}).catch(e=>{environmentLabel.append(document.createTextNode('Ошибка: '+String(e.message||e)));});"""),
 ("button.textContent='Загрузить героев и движения';","button.textContent='Загрузить героев, движения и локацию';"),
 ("location.href=url.toString();};castPanel.append(button);","if(!environmentPick.disabled)url.searchParams.set('environment',environmentPick.value);location.href=url.toString();};castPanel.append(button);"),
 ("'golosovaya-ara-pilot-v12-'+araCast.join('_')+'-'+araMotions.join('_')","'golosovaya-ara-pilot-v13-'+araCast.join('_')+'-'+araMotions.join('_')+'-'+araEnvironment")
])
s=ui.read_text().replace('ara-pilot-12','ara-pilot-13').replace('golosovaya-ara-v12-','golosovaya-ara-v13-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-12','ara-pilot-13'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=12','araPilot=1&v=13'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[("||!Number.isFinite(p.time)||!(p.triangles>0)","||p.environmentId!==(engine.options.plan.araEnvironment||'env_apartment')||!Number.isFinite(p.time)||!(p.triangles>0)")])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/pilot-runtime.mjs','runtime/studio-bridge.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=sha((vendor/p).read_bytes());seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V13 runtime hashes')
for f in [module,*added]:rows.append(sha(f.read_bytes())+'  payload/'+f.relative_to(vendor).as_posix())
manifest.write_text('\n'.join(rows)+'\n')
print('PASS V13: all three packs validated; 15 scenes and selected environment renderer')
