"""V36: fixed cinematic key/fill/rim balance, no extra light or render pass."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V36 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/light-v36.mjs'
module.write_text(r'''// Fixed scene-local cinematic lighting; reuse the three existing lights and shadow map.
export function lightingPlan(base,indoor){
 const cap=(x,l,h)=>Math.max(l,Math.min(h,Number.isFinite(x)?x:l));
 const key=cap(base.key*(indoor?1.15:1.05),.65,1.75);
 return {key,fill:cap(key*(indoor?.28:.23),.16,.43),rim:cap(Math.max(base.rim,key*(indoor?.32:.23)),.17,.52),environment:cap(base.environment*(indoor?.78:.90),.14,.53),hemisphere:cap(base.hemisphere*(indoor?.65:.85),.09,.34),exposure:cap(base.exposure*(indoor?1.05:1.02),.68,1.05)};
}
export function lightDirection(front,authored){
 const norm=(x,z)=>{const n=Math.hypot(x,z);return Number.isFinite(n)&&n>.001?[x/n,z/n]:null;};
 const f=norm(front[0],front[1]),a=norm(authored[0],authored[1]);
 if(!f)return a||[0,1];
 const side=[f[1],-f[0]],s=a&&a[0]*side[0]+a[1]*side[1]<0?-1:1;
 return norm(f[0]*.69+side[0]*s*.72,f[1]*.69+side[1]*s*.72);
}
export function applyCineLight(T,r,scene,pilot,look){
 const env=pilot.env,indoor=!!env.manifest.indoor;
 const lights=scene.children.filter(o=>o.isDirectionalLight),hemi=scene.children.find(o=>o.isHemisphereLight);
 if(lights.length!==3||!hemi)return {status:'skipped',reason:'unexpected light rig'};
 const [key,rim,fill]=lights,base=look.lighting,plan=lightingPlan(base,indoor);
 const slots=env.manifest.characterSlots.slice(0,pilot.actors.length),center=new T.Vector3();
 for(const slot of slots)center.add(new T.Vector3().fromArray(slot.position));
 center.multiplyScalar(1/Math.max(1,slots.length));center.y+=1.15;
 // Derive face forward from slot yaw; avoid a camera-mounted light or changing lighting across shots.
 const front=slots.reduce((v,s)=>[v[0]+Math.sin(s.facingYawRad),v[1]+Math.cos(s.facingYawRad)],[0,0]);
 const old=key.position.clone().sub(key.target.position),d=lightDirection(front,[old.x,old.z]);
 if(indoor){
  key.position.copy(center).add(new T.Vector3(d[0]*3.5,3.4,d[1]*3.5));
  // Fill from the opposite side, backlight from behind the key, stable for all shots.
  const side=[d[1],-d[0]],f=Math.hypot(...front)>.001?front.map(v=>v/Math.hypot(...front)):[0,1];
  const sign=side[0]*f[0]+side[1]*f[1]>0?1:-1;
  fill.position.copy(center).add(new T.Vector3(side[0]*sign*3.0,1.7,side[1]*sign*3.0));
  rim.position.copy(center).add(new T.Vector3(-d[0]*2.9,2.8,-d[1]*2.9));
  for(const l of lights){l.target.position.copy(center);l.target.updateMatrixWorld(true);l.updateMatrixWorld(true);}
  // Keep a single 1024 shadow map and enough coverage for movement.
  if(key.castShadow){key.shadow.normalBias=.010;key.shadow.bias=-.00016;key.shadow.camera.updateProjectionMatrix();}
 }
 key.intensity=plan.key;rim.intensity=plan.rim;fill.intensity=plan.fill;hemi.intensity=plan.hemisphere;
 scene.environmentIntensity=plan.environment;r.toneMappingExposure=plan.exposure;
 return {status:'active',indoor,mode:indoor?'fixed-side-key':'authored-outdoor-direction',...plan,shadowMap:key.castShadow?key.shadow.mapSize.toArray():null,lightCount:lights.length,additionalPasses:0};
}
''')
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {improveHumanSurface} from './surface-v35.mjs';","import {improveHumanSurface} from './surface-v35.mjs';\nimport {applyCineLight} from './light-v36.mjs';"),
 ("look.humanSurface=improveHumanSurface(T,pilot);","look.humanSurface=improveHumanSurface(T,pilot);look.cineLight=applyCineLight(T,r,scene,pilot,look);"),
 ("mode:'ara-pilot-v35-surface'","mode:'ara-pilot-v36-light'")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V35 · кожа и волосы","ARA CINE V36 · кинематографический свет"),("url.searchParams.set('v','35');","url.searchParams.set('v','36');")])
s=ui.read_text().replace('ara-pilot-35','ara-pilot-36').replace('golosovaya-ara-v35-','golosovaya-ara-v36-').replace('ara-v35-qa-','ara-v36-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-35','ara-pilot-36'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=35','araPilot=1&v=36'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:47,checkpointVersion","version:48,checkpointVersion"),
 ("resume.version!==35","resume.version!==36"),
 ("return {version:35,count,fps,checked,complete:","return {version:36,count,fps,checked,complete:"),
 ("humanSurface:null}","humanSurface:null,cineLight:null}"),
 ("b.humanSurface=a.humanSurface??null;","b.humanSurface=a.humanSurface??null;b.cineLight=a.cineLight??null;"),
 ("if(b.humanSurface===null&&p.look?.humanSurface)b.humanSurface=p.look.humanSurface;","if(b.humanSurface===null&&p.look?.humanSurface)b.humanSurface=p.look.humanSurface;if(b.cineLight===null&&p.look?.cineLight)b.cineLight=p.look.cineLight;")
])
manifest=vendor/'PAYLOAD-SHA256.txt';rows=[];seen=False
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p=='runtime/studio-bridge.mjs':h=hashlib.sha256(bridge.read_bytes()).hexdigest();seen=True
 rows.append(h+'  payload/'+p)
if not seen:raise SystemExit('Cine V36 bridge hash missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/light-v36.mjs')
manifest.write_text('\n'.join(rows)+'\n')
for p in [module,bridge,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import {lightingPlan,lightDirection} from './vendor/ara-pilot/runtime/light-v36.mjs';
function checks(){
 let n=0;const ok=v=>{if(!v)throw Error('V36 check '+n);n++;};
 for(const indoor of [true,false])for(const k of [.1,.8,1.65,3,NaN]){
 const p=lightingPlan({key:k,fill:.4,rim:.2,environment:.45,hemisphere:.3,exposure:.9},indoor);
 ok(Object.values(p).every(Number.isFinite));ok(p.key>=.65&&p.key<=1.75);ok(p.fill/p.key>=.15&&p.fill/p.key<=.32);ok(p.rim<=.52&&p.environment<=.53&&p.hemisphere<=.34);ok(p.exposure>=.68&&p.exposure<=1.05);}
 for(const f of [[0,1],[1,0],[-1,0],[0,-1],[.4,.6]])for(const a of [[1,0],[-1,0],[0,0]]){
 const d=lightDirection(f,a);ok(Math.abs(Math.hypot(...d)-1)<1e-9);ok((d[0]*f[0]+d[1]*f[1])/Math.hypot(...f)>.65);}
 ok(JSON.stringify(lightDirection([0,0],[0,0]))==='[0,1]');
 return n;
}
console.log('PASS V36 '+checks()+' deterministic lighting assertions; GPU NOT TESTED');
'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
