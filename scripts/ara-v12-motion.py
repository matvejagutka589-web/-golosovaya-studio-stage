"""Pinned rotation-only motion library. V11 preserved if absent."""
from pathlib import Path
import hashlib,json,zipfile,re,struct,math
root=Path.cwd();archive=root/'ara-v12-motion.zip'
if not archive.exists():print('Ara V12 archive absent: retain V11');raise SystemExit(0)
vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/cast/catalog.json').exists():raise SystemExit('V12 requires V11 cast')
sha=lambda b:hashlib.sha256(b).hexdigest()
if sha(archive.read_bytes())!='991687a9df4c764f572475b0297ad264d95cba09e0a010b72d18984e639fe787':raise SystemExit('V12 archive SHA mismatch')
dest=vendor/'pilot/motion-v12';dest.mkdir()
licenses={'CMU_MOCAP_LICENSE_README.txt','KAYKIT_CC0_LICENSE.txt','QUATERNIUS_UAL1_CC0_LICENSE.txt','QUATERNIUS_UAL2_CC0_LICENSE.txt'}
with zipfile.ZipFile(archive) as z:
 c=json.loads(z.read('catalog.json'));rows=c['clips']
 if c['version']!=12 or len(rows)!=113 or len({a['id'] for a in rows})!=113:raise SystemExit('V12 catalog mismatch')
 expected={a['path'] for a in rows}|licenses|{'catalog.json'}
 if set(z.namelist())!=expected or len(z.namelist())!=len(expected):raise SystemExit('V12 archive paths')
 for a in rows:
  if not re.fullmatch(r'[a-z0-9_]+',a['id']) or a['path']!=a['id']+'.bin':raise SystemExit('V12 motion path')
  b=z.read(a['path'])
  if sha(b)!=a['sha256'] or len(b)!=a['size'] or len(b)!=a['frames']*len(a['bones'])*16:raise SystemExit('V12 motion integrity')
  for q in struct.iter_unpack('<4f',b):
   if not all(map(math.isfinite,q)) or abs(sum(x*x for x in q)-1)>.001:raise SystemExit('V12 quaternion integrity')
 for n in expected:(dest/n).write_bytes(z.read(n))
module=vendor/'runtime/motion-v12.mjs';module.write_bytes((root/'scripts/ara-v12-retarget.mjs').read_bytes())
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V12 anchor mismatch: '+a[:120])
  s=s.replace(a,b,1)
 path.write_text(s)
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[
 ('import {createHandRefinement','import {retargetAraMotion,loadAraMotionCatalog} from "./motion-v12.mjs";\nimport {createHandRefinement'),
 ("cast=['athletic-man','businesswoman']}","cast=['athletic-man','businesswoman'],motions=['auto','auto']}"),
 ("const actors=await Promise.all(cast.map","const motionData=await loadAraMotionCatalog(base,motions);\n const actors=await Promise.all(cast.map"),
 ("const root=gltf.scene;const sample=actorSampler(gltf);","const root=gltf.scene;if(motionData[i])gltf.animations.push(retargetAraMotion(T,root,motionData[i].meta,motionData[i].buffer,'Selected'));const sample=actorSampler(gltf);"),
 ("clips.set(c.name,{duration:c.duration,tracks});","clips.set(c.name,{duration:c.duration,tracks,loop:c.userData?.loop});"),
 ("const phase=clip==='Nod'?","const phase=clip==='Nod'||c.loop===false?"),
 ("actors[0].hands(t,speechEnergy);actors[1].hands(t,0);","for(let i=0;i<2;i++)if(motionData[i])actors[i].sample('Selected',t,{from:'Idle',time:t,weight:Math.min(1,t/.25)});actors[0].hands(t,speechEnergy);actors[1].hands(t,0);")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("const pilot=await createPilot({T,loader:new GLTFLoader(),scene,base:'/integrated-pilot',lod:1,cast});","const motions=[query.get('motion1')||'auto',query.get('motion2')||'auto'];const pilot=await createPilot({T,loader:new GLTFLoader(),scene,base:'/integrated-pilot',lod:1,cast,motions});"),
 ("state={renderer,scene,camera,pilot,rendererName:","state={renderer,scene,camera,pilot,motions,rendererName:"),
 ("mode:'ara-pilot-v11'","mode:'ara-pilot-v12'"),
 ("const {renderer,scene,camera,pilot}=araPilotWorld();","const {renderer,scene,camera,pilot,motions}=araPilotWorld();"),
 ("actors:pilot.actors.map(a=>a.id),time:t,triangles:","actors:pilot.actors.map(a=>a.id),motions:motions.slice(),time:t,triangles:")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[
 ("const araCast=[araCastQuery.get('actor1')||'athletic-man',araCastQuery.get('actor2')||'businesswoman'];","const araCast=[araCastQuery.get('actor1')||'athletic-man',araCastQuery.get('actor2')||'businesswoman'];const araMotions=[araCastQuery.get('motion1')||'auto',araCastQuery.get('motion2')||'auto'];"),
 ("if(araDedicated)plan.araCast=araCast.slice();","if(araDedicated){plan.araCast=araCast.slice();plan.araMotions=araMotions.slice();}"),
 ("ARA PILOT V11 · 65 персонажей · выбираются двое на сцену","ARA PILOT V12 · 65 персонажей · 113 движений · тест поз на месте"),
 ("const button=document.createElement('button');button.type='button';button.textContent='Загрузить выбранных героев';","""const motionPanel=document.createElement('div');motionPanel.textContent='Загрузка движений…';castPanel.append(motionPanel);
  const motionPicks=[];
  fetch('/integrated-pilot/motion-v12/catalog.json').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(c=>{
   motionPanel.replaceChildren();
   for(let i=0;i<2;i++){const label=document.createElement('label');label.textContent=i?'Движение собеседника':'Движение героя';const select=document.createElement('select');select.setAttribute('aria-label',label.textContent);const auto=document.createElement('option');auto.value='auto';auto.textContent='Авто: разговор / ожидание';select.append(auto);const groups=new Map();for(const a of c.clips){if(!groups.has(a.category)){const g=document.createElement('optgroup');g.label=a.category;select.append(g);groups.set(a.category,g);}const opt=document.createElement('option');opt.value=a.id;opt.textContent=a.id.replace(/^quaternius_ual[12]_|^kaykit_cc0_|^cmu_\\d+_\\d+_/,'').replaceAll('_',' ')+' · '+a.source;groups.get(a.category).append(opt);}select.value=araMotions[i];label.append(select);motionPanel.append(label);motionPicks.push(select);}
  }).catch(e=>{motionPanel.textContent='Ara: каталог движений не загрузился: '+String(e.message||e);});
  const button=document.createElement('button');button.type='button';button.textContent='Загрузить героев и движения';"""),
 ("url.searchParams.set('actor2',picks[1].value);location.href=url.toString();","url.searchParams.set('actor2',picks[1].value);if(motionPicks.length===2){url.searchParams.set('motion1',motionPicks[0].value);url.searchParams.set('motion2',motionPicks[1].value);}location.href=url.toString();"),
 ("'golosovaya-ara-pilot-v11-'+araCast.join('_')","'golosovaya-ara-pilot-v12-'+araCast.join('_')+'-'+araMotions.join('_')")
])
s=ui.read_text().replace('ara-pilot-11','ara-pilot-12').replace('golosovaya-ara-v11-','golosovaya-ara-v12-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-11','ara-pilot-12'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=11','araPilot=1&v=12'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[("||!Number.isFinite(p.time)||!(p.triangles>0)","||p.motions?.join(',')!==(engine.options.plan.araMotions||['auto','auto']).join(',')||!Number.isFinite(p.time)||!(p.triangles>0)")])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/pilot-runtime.mjs','runtime/studio-bridge.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=sha((vendor/p).read_bytes());seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V12 runtime hash rows')
for f in [module,*sorted(dest.iterdir())]:rows.append(sha(f.read_bytes())+'  payload/'+f.relative_to(vendor).as_posix())
manifest.write_text('\n'.join(rows)+'\n')
print('PASS V12 113 checked motion entries; rotation-only selective playback')
