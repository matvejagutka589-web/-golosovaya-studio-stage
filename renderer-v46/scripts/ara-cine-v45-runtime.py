"""V45: optional, bounded final visual candidate; baseline remains the default until visual acceptance."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V45 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/visual-v45.mjs'
module.write_text(r'''import {araMaterialKind} from './look-v20.mjs';
export function visualPlan(base,indoor){
 const b=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
 if(!['exposure','environment','hemisphere','key','rim','fill'].every(k=>Number.isFinite(base?.[k])&&base[k]>=0))return null;
 return {...base,exposure:b(base.exposure*(indoor?1.025:1),.66,1.04),environment:b(base.environment*(indoor?1.04:1),.18,.60),hemisphere:b(base.hemisphere*(indoor?1.08:1),.12,.43),fill:b(base.fill*(indoor?1.18:1.04),.20,.49)};
}
export function refineMaterial(m,kind){
 if(!m?.isMeshStandardMaterial||!['skin','hair','eye','cloth'].includes(kind)||!Number.isFinite(m.roughness)||!Number.isFinite(m.envMapIntensity))return false;
 const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
 if(kind==='skin'){m.roughness=clamp(m.roughness-.025,.78,.92);if(m.normalMap&&m.normalScale&&Number.isFinite(m.normalScale.x)&&Number.isFinite(m.normalScale.y)){m.normalScale.x*=.85;m.normalScale.y*=.85;}}
 else if(kind==='hair'){m.roughness=clamp(m.roughness+.035,.72,1);m.envMapIntensity*=.90;}
 else if(kind==='eye'){m.roughness=clamp(m.roughness-.02,.18,.35);}
 else {m.roughness=clamp(m.roughness+.025,.76,1);}
 return true;
}
export function applyVisual45(r,scene,pilot,look,enabled){
 const report={profile:enabled?'v45-candidate':'v40-baseline',status:enabled?'skipped':'baseline',skin:0,hair:0,eye:0,cloth:0,additionalLights:0,additionalTextures:0,additionalPasses:0};
 if(!enabled)return report;
 const indoor=!!pilot.env.manifest.indoor,plan=visualPlan(look.lighting,indoor);
 const lights=scene.children.filter(o=>o.isDirectionalLight),hemi=scene.children.find(o=>o.isHemisphereLight);
 if(!plan||lights.length!==3||!hemi)return {...report,reason:'unexpected light rig'};
 const seen=new Set();
 for(const actor of pilot.actors)actor.root.traverse(o=>{
  if(!o.isMesh)return;
  let hair=false;for(let p=o;p;p=p.parent){if(p.visible===false)return;if(p.userData?.araHairV35===true)hair=true;if(p===actor.root)break;}
  for(const m of Array.isArray(o.material)?o.material:[o.material]){
   if(!m||seen.has(m))continue;const kind=hair?'hair':araMaterialKind(m.name);
   if(refineMaterial(m,kind)){seen.add(m);report[kind]++;}
  }
 });
 // Preserve the authored key/rim positions, shadow map, all geometry and textures.
 r.toneMappingExposure=plan.exposure;scene.environmentIntensity=plan.environment;
 hemi.intensity=plan.hemisphere;lights[2].intensity=plan.fill;
 return {...report,status:'active',lighting:plan};
}
''')
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {improveAraLook} from './look-v20.mjs';","import {improveAraLook} from './look-v20.mjs';\nimport {applyVisual45} from './visual-v45.mjs';"),
 ("const look=improveAraLook(T,r,scene,pilot);const garment=null;","const look=improveAraLook(T,r,scene,pilot);look.visual45=applyVisual45(r,scene,pilot,look,new URLSearchParams(location.search).get('look45')==='1');const garment=null;"),
 ("mode:'ara-pilot-v44-direction'","mode:'ara-pilot-v45-visual-comparison'")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V44 · режиссура и монтаж","ARA CINE V45 · финальный визуальный тест"),("url.searchParams.set('v','44');","url.searchParams.set('v','45');")])
s=ui.read_text().replace('ara-pilot-44','ara-pilot-45').replace('golosovaya-ara-v44-','golosovaya-ara-v45-').replace('ara-v44-qa-','ara-v45-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-44','ara-pilot-45'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=44','araPilot=1&v=45'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:55,checkpointVersion","version:56,checkpointVersion"),
 ("resume.version!==44","resume.version!==45"),
 ("return {version:44,visualProfile:'v31-recovery',sync:","return {version:45,visualProfile:rows.find(b=>b.visual45)?.visual45?.profile??'unverified',sync:"),
 ("destination:null,travelMovedFrames:0}","destination:null,travelMovedFrames:0,visual45:null}"),
 ("b.travelMovedFrames=a.travelMovedFrames;","b.travelMovedFrames=a.travelMovedFrames;b.visual45=a.visual45??null;if(n>0&&!['v45-candidate','v40-baseline'].includes(b.visual45?.profile))throw Error('Ara visual profile missing');"),
 ("b.frames++;checked++;","const profile=p.look?.visual45;if(!profile||!['v45-candidate','v40-baseline'].includes(profile.profile))throw Error('Ara visual profile missing');const prior=rows.find(e=>e.visual45)?.visual45;if(prior&&prior.profile!==profile.profile)throw Error('Ara visual profile changed; restart export');if(b.visual45===null)b.visual45=profile;b.frames++;checked++;")
])
manifest=vendor/'PAYLOAD-SHA256.txt';rows=[];seen=False
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p=='runtime/studio-bridge.mjs':h=hashlib.sha256(bridge.read_bytes()).hexdigest();seen=True
 rows.append(h+'  payload/'+p)
if not seen:raise SystemExit('V45 runtime hash row missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/visual-v45.mjs')
manifest.write_text('\n'.join(rows)+'\n')
for p in [module,bridge,ui,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import {visualPlan,refineMaterial,applyVisual45} from './vendor/ara-pilot/runtime/visual-v45.mjs';
function checks(){
 let n=0;const ok=(x,l)=>{if(!x)throw Error(l);n++;};
 const base={exposure:.88,environment:.45,hemisphere:.3,key:1.4,rim:.3,fill:.4};
 for(const indoor of [true,false]){const p=visualPlan(base,indoor);ok(p.key===base.key&&p.rim===base.rim,'preserve key and rim');ok(p.fill>=base.fill&&p.fill<=.49,'bounded fill');ok(p.exposure/base.exposure<=1.03,'bounded exposure');}
 ok(visualPlan({...base,key:NaN},true)===null,'invalid light');
 const map={},normalMap={},alphaMap={},skin={isMeshStandardMaterial:true,name:'Skin',roughness:.88,envMapIntensity:.38,normalScale:{x:.28,y:.28},map,normalMap,alphaMap,transparent:false};
 const hair={isMeshStandardMaterial:true,name:'Hair',roughness:.76,envMapIntensity:.32,map,alphaMap,transparent:true,alphaTest:.4,depthWrite:false};
 const metal={isMeshStandardMaterial:true,name:'Gold button',roughness:.4,envMapIntensity:1};
 const mesh=m=>({isMesh:true,material:m,visible:true});
 const objects=[mesh(skin),mesh(hair),mesh(metal)],root={traverse(fn){objects.forEach(fn);}};
 const light=()=>({isDirectionalLight:true,intensity:1,position:{x:1,y:2,z:3}});
 const scene={children:[light(),light(),light(),{isHemisphereLight:true,intensity:.3}],environmentIntensity:.45},r={toneMappingExposure:.88},pilot={env:{manifest:{indoor:true}},actors:[{root}]},look={lighting:base};
 const before=JSON.stringify({objects,scene,r});
 const off=applyVisual45(r,scene,pilot,look,false);ok(off.status==='baseline'&&JSON.stringify({objects,scene,r})===before,'disabled no mutation');
 const report=applyVisual45(r,scene,pilot,look,true);ok(report.status==='active'&&report.skin===1&&report.hair===1&&report.cloth===0,'material classification');
 ok(skin.map===map&&skin.normalMap===normalMap&&skin.alphaMap===alphaMap,'skin textures intact');
 ok(hair.map===map&&hair.alphaMap===alphaMap&&hair.alphaTest===.4&&hair.transparent===true&&hair.depthWrite===false,'hair alpha intact');
 ok(metal.roughness===.4&&metal.envMapIntensity===1,'metal untouched');
 ok(scene.children[0].intensity===1&&scene.children[1].intensity===1&&scene.children.every(o=>!o.isDirectionalLight||o.position.x===1),'original directions');
 ok(report.additionalLights===0&&report.additionalTextures===0&&report.additionalPasses===0,'no extra passes');
 ok(applyVisual45(r,{children:[]},pilot,look,true).status==='skipped','unexpected rig fallback');
 return n;
}
console.log('PASS V45 '+checks()+' visual profile assertions; real images NOT TESTED');
'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
