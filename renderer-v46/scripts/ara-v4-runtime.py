"""Apply reviewed pose/lighting fixes after the original pinned archive has passed validation."""
from pathlib import Path
import hashlib
root=Path.cwd()
vendor=root/'vendor/ara-pilot'
runtime=vendor/'runtime'
def patch(path,pairs):
    s=path.read_text()
    for a,b in pairs:
        if s.count(a)!=1:raise SystemExit('V4 anchor mismatch: '+a[:90])
        s=s.replace(a,b,1)
    path.write_text(s)
pose=runtime/'pose-calibration.mjs'
pose.write_bytes((root/'scripts/ara-pose-calibration.mjs').read_bytes())
patch(runtime/'pilot-runtime.mjs',[
 ("import {FacialExpressionEngine}","import {createPoseCalibration} from './pose-calibration.mjs';\nimport {FacialExpressionEngine}"),
 ("const rest=[];const nodes=new Map();","const correct=createPoseCalibration(gltf.scene);\n const rest=[];const nodes=new Map();"),
 ("else evaluate(clip,t);gltf.scene.updateMatrixWorld(true);","else evaluate(clip,t);correct();gltf.scene.updateMatrixWorld(true);"),
 ("mat[prop]=tex;}","mat[prop]=tex;}\n  if(surface.id.startsWith('wall'))mat.color.multiplyScalar(.66);if(mat.normalMap)mat.normalScale.set(.6,.6);"),
 ("o.position.fromArray(spec.position);o.rotation.fromArray(spec.rotation||[0,0,0]);if(spec.scale)o.scale.fromArray(spec.scale);g.add(o);","o.position.fromArray(spec.position);o.rotation.fromArray(spec.rotation||[0,0,0]);if(spec.scale)o.scale.fromArray(spec.scale);const layout={prop_sofa_01:[0,0,-1.75],prop_wooden_bookshelf_worn:[1.15,0,-2.65],prop_potted_plant_01:[-1.15,0,-2.2],prop_armchair_01:[-1.85,0,-1.35]};if(layout[spec.propId])o.position.fromArray(layout[spec.propId]);o.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});g.add(o);"),
 ("...s.environment.instancedProps.flatMap(p=>p.instances.map(i=>add({...i,propId:p.propId})))","...s.environment.instancedProps.filter(p=>p.propId!=='prop_schoolchair_01').flatMap(p=>p.instances.map(i=>add({...i,propId:p.propId})))"),
 ("root.position.set(i?0.50:-0.50,0,.2);root.rotation.y=i?-.12:.12;scene.add(root);return {id,root,sample:actorSampler(gltf)};","const sample=actorSampler(gltf);root.position.set(i?.55:-.55,i?-.025:-.02,.2);root.rotation.y=i?-.12:.12;root.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});scene.add(root);return {id,root,sample};")
])
patch(runtime/'studio-bridge.mjs',[
 ('renderer.toneMappingExposure=1;','renderer.toneMappingExposure=.88;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;'),
 ('scene.environmentIntensity=.65','scene.environmentIntensity=.42'),
 ("'#8c7869',.65","'#8c7869',.38"),
 ("['#fff3df',2.2,[2,4,3]],['#b8d7ff',.7,[-3,2,1]],['#f3d1a4',1.1,[0,3,-2]]","['#fff3df',1.65,[-2,4,3]],['#b8d7ff',.38,[3,2,1]],['#f3d1a4',.4,[0,3,-2]]"),
 ('l.position.fromArray(pos);scene.add(l);','l.position.fromArray(pos);if(intensity>1){l.castShadow=true;l.shadow.mapSize.set(1024,1024);Object.assign(l.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.1,far:12});l.shadow.normalBias=.025;l.shadow.bias=-.0002;l.shadow.camera.updateProjectionMatrix();}scene.add(l);'),
 ('camera.position.set(0,1.30,3.9-.20*t/6);camera.lookAt(0,1.08,0);','if(t<2.65){camera.fov=46;camera.position.set(0,1.45,4.65-.08*t);camera.lookAt(0,.92,.2);}else if(t<4.4){camera.fov=39;camera.position.set(-.7,1.42,2.75);camera.lookAt(-.55,1.24,.2);}else{camera.fov=39;camera.position.set(.7,1.45,2.75);camera.lookAt(.55,1.27,.2);}camera.updateProjectionMatrix();'),
 ("mode:'ara-pilot-v1'","mode:'ara-pilot-v4'")
])
# The original ZIP and its 57 hashes were already verified by install.py.
# Only the two reviewed modified runtime files receive new hashes; binary rows are unchanged.
manifest=vendor/'PAYLOAD-SHA256.txt'
changed={'runtime/pilot-runtime.mjs','runtime/studio-bridge.mjs'}
rows=[];seen=set()
for line in manifest.read_text().splitlines():
    h,p=line.split('  payload/',1)
    if p in changed:
        h=hashlib.sha256((vendor/p).read_bytes()).hexdigest()
        seen.add(p)
    rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V4 hash rows missing')
rows.append(hashlib.sha256(pose.read_bytes()).hexdigest()+'  payload/runtime/pose-calibration.mjs')
manifest.write_text('\n'.join(rows)+'\n')
print('Ara V4 pose, scene, camera, lighting patch applied; original binary hashes preserved')
