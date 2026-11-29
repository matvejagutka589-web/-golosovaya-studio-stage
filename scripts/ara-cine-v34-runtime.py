"""V34: small garment clearance adjustments without changing skin, rig, or animation."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V34 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/garment-v34.mjs'
module.write_text(r'''// Conservative bind-space garment clearance; not cloth simulation or a guarantee of no clipping.
import {araMaterialKind} from './look-v20.mjs';
export function clearance(gap,tangent,alignment,shared){
 if(![gap,tangent,alignment,shared].every(Number.isFinite)||alignment<.72||shared<.55||tangent>.018||gap<-.018||gap>.004)return 0;
 return Math.min(.012,Math.max(0,.004-gap));
}
export function sharedWeight(a,b){let sum=0;for(const [k,v] of Object.entries(a))sum+=Math.min(v,b[k]||0);return sum;}
const CELL=.025,MAX_VERTICES=180000;
const key=(x,y,z)=>x+','+y+','+z;
function classify(mesh){
 const g=mesh.geometry,p=g.attributes.position,materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
 const flags=new Uint8Array(p.count),index=g.index;
 const flag=m=>{const k=araMaterialKind(m?.name);return k==='skin'?1:k==='cloth'&&m?.transparent!==true&&!m?.alphaMap&&!(m?.alphaTest>0)&&m?.opacity>=.99?2:4;};
 if(materials.length===1){flags.fill(flag(materials[0]));return flags;}
 // Shared boundary vertices remain protected if referenced by other materials.
 flags.fill(0);
 for(const group of g.groups){const f=flag(materials[group.materialIndex]);for(let i=group.start;i<group.start+group.count;i++){const v=index?index.getX(i):i;if(v<p.count)flags[v]|=f;}}
 return flags;
}
function weights(mesh,i){
 const a=mesh.geometry.attributes.skinIndex,b=mesh.geometry.attributes.skinWeight,out={};
 if(!a||!b||!mesh.skeleton)return out;
 const read=(x,j)=>j===0?x.getX(i):j===1?x.getY(i):j===2?x.getZ(i):x.getW(i);
 for(let j=0;j<4;j++){const bone=mesh.skeleton.bones[read(a,j)],w=read(b,j);if(bone&&w>.001)out[bone.name]=(out[bone.name]||0)+w;}
 return out;
}
export function improveGarmentClearance(T,root){
 root.updateMatrixWorld(true);
 const meshes=[];root.traverse(o=>{if(o.isSkinnedMesh&&o.geometry?.attributes?.position&&o.geometry.attributes.normal&&o.geometry.attributes.skinIndex&&o.geometry.attributes.skinWeight)meshes.push(o);});
 const report={status:'skipped',skinVertices:0,clothVertices:0,adjustedVertices:0,adjustedMeshes:0,maxOffset:0};
 if(!meshes.length||meshes.reduce((n,o)=>n+o.geometry.attributes.position.count,0)>MAX_VERTICES){report.reason='mesh budget or unsupported rig';return report;}
 const records=meshes.map(mesh=>({mesh,flags:classify(mesh),normalMatrix:new T.Matrix3().getNormalMatrix(mesh.matrixWorld)}));
 const grid=new Map();
 const sample=(rec,i)=>{const {mesh,normalMatrix}=rec,g=mesh.geometry;return {p:new T.Vector3().fromBufferAttribute(g.attributes.position,i).applyMatrix4(mesh.matrixWorld),n:new T.Vector3().fromBufferAttribute(g.attributes.normal,i).applyMatrix3(normalMatrix).normalize(),w:weights(mesh,i)};};
 for(const rec of records)for(let i=0;i<rec.flags.length;i++)if(rec.flags[i]===1){
  const s=sample(rec,i);if(s.n.lengthSq()<.5)continue;
  const k=key(Math.floor(s.p.x/CELL),Math.floor(s.p.y/CELL),Math.floor(s.p.z/CELL));if(!grid.has(k))grid.set(k,[]);grid.get(k).push(s);report.skinVertices++;
 }
 if(!report.skinVertices){report.reason='no isolated skin vertices';return report;}
 const unused=new Set();
 for(const rec of records){
  const mesh=rec.mesh,g=mesh.geometry;let copy=null;
  const inverse=mesh.matrixWorld.clone().invert();
  // Preserve original normals, UVs, morphs, indices, weights and skeleton.
  for(let i=0;i<rec.flags.length;i++)if(rec.flags[i]===2){
   report.clothVertices++;
   const c=sample(rec,i),x=Math.floor(c.p.x/CELL),y=Math.floor(c.p.y/CELL),z=Math.floor(c.p.z/CELL);let best=null,bestScore=Infinity;
   for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++)for(const s of grid.get(key(x+dx,y+dy,z+dz))||[]){
    const diff=c.p.clone().sub(s.p),gap=diff.dot(s.n),tangent=Math.sqrt(Math.max(0,diff.lengthSq()-gap*gap)),alignment=c.n.dot(s.n),shared=sharedWeight(c.w,s.w);
    if(alignment<.72||shared<.55||tangent>.018||gap<-.018||gap>.022)continue;
    // Choose nearest valid skin surface, including already-safe clearance.
    const score=diff.lengthSq();if(score<bestScore){bestScore=score;best={s,offset:clearance(gap,tangent,alignment,shared)};}
   }
   if(!best||best.offset<.0002)continue;
   if(!copy)copy=g.clone();
   const p=c.p.clone().addScaledVector(best.s.n,best.offset).applyMatrix4(inverse);
   if(![p.x,p.y,p.z].every(Number.isFinite))continue;
   copy.attributes.position.setXYZ(i,p.x,p.y,p.z);report.adjustedVertices++;report.maxOffset=Math.max(report.maxOffset,best.offset);
  }
  if(copy){copy.attributes.position.needsUpdate=true;copy.computeBoundingBox();copy.computeBoundingSphere();mesh.geometry=copy;unused.add(g);report.adjustedMeshes++;}
 }
 for(const g of unused){let used=false;root.traverse(o=>{if(o.geometry===g)used=true;});if(!used)g.dispose();}
 report.status=report.adjustedVertices?'adjusted':'no-adjustment';
 return report;
}
''')
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {ensureApartmentDoor} from './objects-v32.mjs';","import {ensureApartmentDoor} from './objects-v32.mjs';\nimport {improveGarmentClearance} from './garment-v34.mjs';"),
 ("const look=improveAraLook(T,r,scene,pilot);","const look=improveAraLook(T,r,scene,pilot);const garment=pilot.actors.map(a=>({actor:a.id,...improveGarmentClearance(T,a.root)}));"),
 ("look,post:createCinePost(T,r),","look,garment,post:createCinePost(T,r),"),
 ("look:w.look,travel:","look:w.look,garment:w.garment,travel:"),
 ("mode:'ara-pilot-v33-emotion'","mode:'ara-pilot-v34-garment'")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V33 · эмоциональная мимика","ARA CINE V34 · коррекция одежды"),("url.searchParams.set('v','33');","url.searchParams.set('v','34');")])
s=ui.read_text().replace('ara-pilot-33','ara-pilot-34').replace('golosovaya-ara-v33-','golosovaya-ara-v34-').replace('ara-v33-qa-','ara-v34-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-33','ara-pilot-34'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=33','araPilot=1&v=34'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:45,checkpointVersion","version:46,checkpointVersion"),
 ("resume.version!==33","resume.version!==34"),
 ("return {version:33,count,fps,checked,complete:","return {version:34,count,fps,checked,complete:"),
 ("pointRigMissingFrames:0}","pointRigMissingFrames:0,garment:null}"),
 ("b.frames=n;b.cameraWarnings","b.garment=a.garment??null;b.frames=n;b.cameraWarnings"),
 ("b.frames++;checked++;","b.frames++;checked++;if(b.garment===null&&Array.isArray(p.garment))b.garment=p.garment;")
])
manifest=vendor/'PAYLOAD-SHA256.txt';rows=[];seen=False
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p=='runtime/studio-bridge.mjs':h=hashlib.sha256(bridge.read_bytes()).hexdigest();seen=True
 rows.append(h+'  payload/'+p)
if not seen:raise SystemExit('Cine V34 bridge hash missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/garment-v34.mjs')
manifest.write_text('\n'.join(rows)+'\n')
for p in [module,bridge,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import assert from 'node:assert/strict';import {clearance,sharedWeight,improveGarmentClearance} from './vendor/ara-pilot/runtime/garment-v34.mjs';
import * as T from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {readFile} from 'node:fs/promises';
const fixtures=[0,1,2,3,4,5,6,7,8,9];
for(const [a,b] of [[clearance(-.006,.005,.95,.9),.01],[clearance(-.016,.003,.95,.9),.012],[clearance(.003,.005,.95,.9),.001],[clearance(.01,.005,.95,.9),0],[clearance(-.005,.03,.95,.9),0],[clearance(-.005,.005,.2,.9),0],[clearance(-.005,.005,.95,.2),0],[clearance(-.05,.005,.95,.9),0],[clearance(NaN,.005,.95,.9),0],[sharedWeight({a:.8,b:.2},{a:.5,c:.5}),.5]])assert.ok(Math.abs(a-b)<1e-9);
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
for(const id of ['athletic-man','businesswoman']){
 const b=await readFile('vendor/ara-pilot/pilot/'+id+'-lod1.glb'),g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const before=[];g.scene.traverse(o=>{if(o.isSkinnedMesh)before.push({o,position:o.geometry.attributes.position.count,skinIndex:Array.from(o.geometry.attributes.skinIndex.array),skinWeight:Array.from(o.geometry.attributes.skinWeight.array),index:o.geometry.index?Array.from(o.geometry.index.array):null,morphs:Object.keys(o.morphTargetDictionary||{})});});
 const report=improveGarmentClearance(T,g.scene);
 for(const v of before){assert.equal(v.o.geometry.attributes.position.count,v.position);assert.deepEqual(Array.from(v.o.geometry.attributes.skinIndex.array),v.skinIndex);assert.deepEqual(Array.from(v.o.geometry.attributes.skinWeight.array),v.skinWeight);assert.deepEqual(v.o.geometry.index?Array.from(v.o.geometry.index.array):null,v.index);assert.deepEqual(Object.keys(v.o.morphTargetDictionary||{}),v.morphs);assert.ok(Array.from(v.o.geometry.attributes.position.array).every(Number.isFinite));}
 assert.ok(report.maxOffset<=.012);console.log('V34 actual rig',id,JSON.stringify(report));
}
console.log('PASS V34 numerical and geometry invariants; actual cloth clipping reduction and GPU NOT TESTED');
'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
