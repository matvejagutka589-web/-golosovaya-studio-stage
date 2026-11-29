"""V35: preserve original textures and alpha, improve skin/hair roughness; preview only."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V35 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/surface-v35.mjs'
module.write_text(r'''// V35: conservative PBR material refinement, shared tiny roughness textures; no new geometry.
import {araMaterialKind} from './look-v20.mjs';
export function roughnessPixels(size,kind){
 const out=new Uint8Array(size*size*4);
 const hash=(x,y)=>{let n=Math.imul(x+31,374761393)^Math.imul(y+73,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size*2*Math.PI,v=y/size*2*Math.PI;
  const grain=hash(x,y)-.5,macro=Math.sin(u*3+Math.cos(v*2))*Math.cos(v*3);
  const level=kind==='hair'?.88+.045*macro+.055*grain:.91+.045*macro+.04*grain;
  const i=(y*size+x)*4,b=Math.round(255*Math.max(.75,Math.min(1,level)));out[i]=out[i+1]=out[i+2]=b;out[i+3]=255;
 }
 return out;
}
export function tuneSurface(m,kind,detail,hasUV){
 if(!m?.isMeshStandardMaterial||!['skin','hair'].includes(kind))return false;
 m.metalness=0;
 if(kind==='hair'){
  m.roughness=Math.max(.83,Math.min(.97,Number.isFinite(m.roughness)?m.roughness:.87));
  m.envMapIntensity=.20;
  if(m.isMeshPhysicalMaterial){m.clearcoat=0;m.sheen=0;m.transmission=0;m.specularIntensity=.58;}
 }else{
  m.roughness=.86;m.envMapIntensity=.34;
  if(m.normalMap&&m.normalScale){m.normalScale.x=Math.max(-.24,Math.min(.24,m.normalScale.x));m.normalScale.y=Math.max(-.24,Math.min(.24,m.normalScale.y));}
  if(m.isMeshPhysicalMaterial){m.clearcoat=0;m.specularIntensity=.78;}
 }
 if(hasUV&&!m.roughnessMap&&detail)m.roughnessMap=detail;
 m.needsUpdate=true;return true;
}
function texture(T,kind){
 const t=new T.DataTexture(roughnessPixels(64,kind),64,64,T.RGBAFormat);
 t.name='v35-'+kind+'-roughness';t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(kind==='skin'?7:4,kind==='skin'?7:4);
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
export function improveHumanSurface(T,pilot){
 const maps={skin:texture(T,'skin'),hair:texture(T,'hair')},used=new Set(),seen=new Set(),report={skin:0,hair:0,authoredRoughness:0,generatedRoughness:0,textureBytes:0};
 for(const actor of pilot.actors)actor.root.traverse(o=>{
  if(!o.isMesh)return;
  let tagged=false;
  for(let p=o;p&&p!==actor.root;p=p.parent){if(p.visible===false)return;if(p.userData?.araHairV35===true)tagged=true;}
  for(const m of Array.isArray(o.material)?o.material:[o.material]){
   if(!m||seen.has(m))continue;
   const kind=tagged?'hair':araMaterialKind(m.name);
   if(!maps[kind])continue;
   const authored=!!m.roughnessMap;
   if(tuneSurface(m,kind,maps[kind],!!o.geometry?.attributes?.uv)){
    seen.add(m);report[kind]++;
    if(authored)report.authoredRoughness++;
    else if(m.roughnessMap===maps[kind]){used.add(maps[kind]);report.generatedRoughness++;}
   }
  }
 });
 for(const t of Object.values(maps))if(!used.has(t))t.dispose();
 report.textureBytes=used.size*64*64*4;return report;
}
''')
appearance=vendor/'runtime/appearance.mjs'
patch(appearance,[("head.add(hair);","hair.userData.araHairV35=true;head.add(hair);")])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {improveGarmentClearance} from './garment-v34.mjs';","import {improveGarmentClearance} from './garment-v34.mjs';\nimport {improveHumanSurface} from './surface-v35.mjs';"),
 ("const look=improveAraLook(T,r,scene,pilot);","const look=improveAraLook(T,r,scene,pilot);look.humanSurface=improveHumanSurface(T,pilot);"),
 ("mode:'ara-pilot-v34-garment'","mode:'ara-pilot-v35-surface'")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V34 · коррекция одежды","ARA CINE V35 · кожа и волосы"),("url.searchParams.set('v','34');","url.searchParams.set('v','35');")])
s=ui.read_text().replace('ara-pilot-34','ara-pilot-35').replace('golosovaya-ara-v34-','golosovaya-ara-v35-').replace('ara-v34-qa-','ara-v35-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-34','ara-pilot-35'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=34','araPilot=1&v=35'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:46,checkpointVersion","version:47,checkpointVersion"),
 ("resume.version!==34","resume.version!==35"),
 ("return {version:34,count,fps,checked,complete:","return {version:35,count,fps,checked,complete:"),
 ("garment:null}","garment:null,humanSurface:null}"),
 ("b.garment=a.garment??null;","b.garment=a.garment??null;b.humanSurface=a.humanSurface??null;"),
 ("if(b.garment===null&&Array.isArray(p.garment))b.garment=p.garment;","if(b.garment===null&&Array.isArray(p.garment))b.garment=p.garment;if(b.humanSurface===null&&p.look?.humanSurface)b.humanSurface=p.look.humanSurface;")
])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/studio-bridge.mjs','runtime/appearance.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('Cine V35 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/surface-v35.mjs')
manifest.write_text('\n'.join(rows)+'\n')
for p in [module,appearance,bridge,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import {roughnessPixels,tuneSurface} from './vendor/ara-pilot/runtime/surface-v35.mjs';
function checks(){
 let n=0;const ok=x=>{if(!x)throw Error('V35 test '+n);n++;};
 for(const kind of ['skin','hair']){
  const p=roughnessPixels(64,kind),q=roughnessPixels(64,kind);ok(p.length===16384);ok(p.every((x,i)=>x===q[i]));ok(p.every((x,i)=>i%4===3?x===255:x>=191));ok(new Set(p.filter((_,i)=>i%4===0)).size>10);
  const map={},normalMap={},alphaMap={},m={isMeshStandardMaterial:true,isMeshPhysicalMaterial:true,roughness:.4,metalness:1,map,normalMap,alphaMap,normalScale:{x:.9,y:-.9},alphaTest:.4,transparent:true,depthWrite:false,opacity:.6};
  ok(tuneSurface(m,kind,{},true));ok(m.map===map&&m.normalMap===normalMap&&m.alphaMap===alphaMap);ok(m.alphaTest===.4&&m.transparent&&m.opacity===.6&&!m.depthWrite);ok(m.metalness===0&&m.roughness>=.83&&m.envMapIntensity<=.34);ok(!!m.roughnessMap);
  const authored={};m.roughnessMap=authored;tuneSurface(m,kind,{},true);ok(m.roughnessMap===authored);
  const noUV={isMeshStandardMaterial:true,roughness:.5};tuneSurface(noUV,kind,{},false);ok(!noUV.roughnessMap);
 }
 ok(!tuneSurface({isMeshStandardMaterial:true},'cloth',{},true));
 return n;
}
console.log('PASS V35 '+checks()+' deterministic material checks; GPU NOT TESTED');
'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
