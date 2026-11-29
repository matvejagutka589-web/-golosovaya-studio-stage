"""V32: real door geometry and target-aware index pointing, preview only."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V32 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/objects-v32.mjs'
module.write_text(r'''// V32: explicit, scene-local architectural door and measured pointing alignment.
export function doorPlacement(walls,props,slots){
 const candidates=[];
 for(const w of walls){
  if(!w.min.concat(w.max).every(Number.isFinite))continue;
  const s=w.max.map((v,i)=>v-w.min[i]),axis=s[0]<s[2]?0:2,along=axis===0?2:0;
  if(s[axis]>.35||s[along]<1.25||s[1]<2.05)continue;
  const mid=w.min.map((v,i)=>(v+w.max[i])/2),center=slots.reduce((a,p)=>a.map((v,i)=>v+p[i]/slots.length),[0,0,0]),sign=Math.sign(center[axis]-mid[axis])||1;
  for(const u of [.2,.35,.5,.65,.8]){
   const p=mid.slice();p[along]=w.min[along]+.55+u*(s[along]-1.1);p[axis]=(sign>0?w.max[axis]:w.min[axis])+sign*.035;p[1]=w.min[1]+1.025;
   const box={min:p.slice(),max:p.slice()};box.min[along]-=.52;box.max[along]+=.52;box.min[1]-=1.02;box.max[1]+=1.02;
   box.min[axis]-=sign<0?.65:.05;box.max[axis]+=sign>0?.65:.05;
   if(props.some(b=>box.min.every((v,i)=>v<b.max[i]&&box.max[i]>b.min[i])))continue;
   const distance=Math.hypot(p[0]-center[0],p[2]-center[2]);
   if(distance<1.05)continue;
   candidates.push({position:p,axis,sign,wall:w.name,score:distance});
  }
 }
 return candidates.sort((a,b)=>a.score-b.score||a.wall.localeCompare(b.wall)||a.position[0]-b.position[0]||a.position[2]-b.position[2])[0]||null;
}
export function pointStatus(error,weight){
 if(!Number.isFinite(error)||!Number.isFinite(weight))return 'rig-missing';
 return weight<.55?'transition':error<=Math.PI/9?'aligned':'misaligned';
}
const doorName=n=>/(?:^|[_ .-])door(?:$|[_ .-])|двер/i.test(n||'');
export function ensureApartmentDoor(T,env){
 if(env.environmentId!=='env_apartment')return null;
 let existing=null;env.group.traverse(o=>{if(doorName(o.name)&&o.visible)existing=o;});if(existing)return existing;
 const box=o=>{const b=new T.Box3().setFromObject(o);return {name:o.name,min:b.min.toArray(),max:b.max.toArray()};};
 env.group.updateMatrixWorld(true);
 const walls=env.group.children.filter(o=>/^wall[_-]/i.test(o.name)).map(box),props=env.group.children.filter(o=>o.name.startsWith('prop_')).map(box);
 const slots=env.manifest.characterSlots.map(s=>s.position);
 const placement=doorPlacement(walls,props,slots);if(!placement)return null;
 const group=new T.Group();group.name='architecture_door_v32';group.position.fromArray(placement.position);group.rotation.y=placement.axis===0?placement.sign*Math.PI/2:placement.sign>0?0:Math.PI;
 const wood=new T.MeshStandardMaterial({color:0x66503c,roughness:.74}),trim=new T.MeshStandardMaterial({color:0x49392c,roughness:.82}),metal=new T.MeshStandardMaterial({color:0x9e9583,metalness:.72,roughness:.3});
 const piece=(name,material,size,pos)=>{const m=new T.Mesh(new T.BoxGeometry(...size),material);m.name=name;m.position.fromArray(pos);m.castShadow=true;m.receiveShadow=true;group.add(m);};
 piece('leaf',wood,[.89,1.99,.045],[0,0,0]);piece('left_jamb',trim,[.055,2.05,.08],[-.475,0,.025]);piece('right_jamb',trim,[.055,2.05,.08],[.475,0,.025]);piece('lintel',trim,[1.005,.06,.08],[0,1.015,.025]);
 piece('upper_panel',trim,[.64,.66,.012],[0,.47,.028]);piece('lower_panel',trim,[.64,.66,.012],[0,-.44,.028]);piece('handle',metal,[.12,.027,.06],[.32,-.08,.06]);
 env.group.add(group);env.group.updateMatrixWorld(true);return group;
}
function point(T,root,name){return root.getObjectByName(name)?.getWorldPosition(new T.Vector3())||null;}
function rotate(T,root,name,from,to,weight,maxAngle){
 const bone=root.getObjectByName(name);
 if(!bone?.isBone||!from||!to||from.lengthSq()<1e-8||to.lengthSq()<1e-8)return false;
 const q=new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize()),angle=q.angleTo(new T.Quaternion());
 const d=new T.Quaternion().slerp(q,Math.max(0,Math.min(weight,maxAngle/Math.max(angle,1e-6))));
 const parent=bone.parent.getWorldQuaternion(new T.Quaternion());bone.quaternion.premultiply(parent.clone().invert().multiply(d).multiply(parent)).normalize();root.updateMatrixWorld(true);return true;
}
export function aimPointV32(T,root,target,weight){
 const p=n=>point(T,root,n),segment=(a,b)=>{const x=p(a),y=p(b);return x&&y?y.sub(x):null;};
 const shoulder=p('RightArm');if(!shoulder||!target)return {status:'rig-missing',fingerError:null};
 const w=Math.max(0,Math.min(1,weight/.82)),dir=target.clone().sub(shoulder);
 if(dir.lengthSq()<.04)return {status:'rig-missing',fingerError:null};
 dir.normalize();
 const upper=rotate(T,root,'RightArm',segment('RightArm','RightForeArm'),dir.clone(),w,1.15);
 const elbow=p('RightForeArm');
 const fore=elbow&&rotate(T,root,'RightForeArm',segment('RightForeArm','RightHand'),target.clone().sub(elbow),w,1.2);
 const hand=p('RightHand'),index=p('RightHandIndex1');
 const wrist=hand&&index&&rotate(T,root,'RightHand',segment('RightHandIndex1','RightHandIndex3'),target.clone().sub(index),w,.85);
 // Extend only the index finger; retain the V25 curl on the remaining fingers.
 for(const j of [1,2]){const name='RightHandIndex'+j,base=p(name);if(base)rotate(T,root,name,segment(name,'RightHandIndex'+(j+1)),target.clone().sub(base),w,.9);}
 const base=p('RightHandIndex1'),tip=p('RightHandIndex3'),error=base&&tip?tip.clone().sub(base).angleTo(target.clone().sub(base)):null;
 return {status:upper&&fore&&wrist?pointStatus(error,weight):'rig-missing',fingerError:Number.isFinite(error)?error:null,weight};
}
''')
physical=vendor/'runtime/physical-v30.mjs'
patch(physical,[
 ("export function supportOffset","import {aimPointV32} from './objects-v32.mjs';\nexport function supportOffset"),
 ("const w=Math.min(.8,gesture.weight||0);\n    const arm=aimBone(T,root,'RightArm','RightForeArm',target,w,.48);\n    const fore=aimBone(T,root,'RightForeArm','RightHand',target,w,.55);\n    const finger=worldPoint(T,root,'RightHandIndex3'),base=worldPoint(T,root,'RightHandIndex1');\n    const error=finger&&base?finger.clone().sub(base).angleTo(target.clone().sub(base)):null;\n    proof[0].point={status:arm&&fore?'aim-adjusted':'rig-missing',fingerError:Number.isFinite(error)?error:null};","const w=Math.min(.86,gesture.weight||0);\n    proof[0].point=aimPointV32(T,root,target,w);")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {inspectSpeech} from './speech-proof-v31.mjs';","import {inspectSpeech} from './speech-proof-v31.mjs';\nimport {ensureApartmentDoor} from './objects-v32.mjs';"),
 ("physical:createPhysicalV30(T,pilot),motions:","physical:(ensureApartmentDoor(T,pilot.env),createPhysicalV30(T,pilot)),motions:"),
 ("mode:'ara-pilot-v31-qa'","mode:'ara-pilot-v32-objects'")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V31 · контроль качества","ARA CINE V32 · точность действий с предметами"),("url.searchParams.set('v','31');","url.searchParams.set('v','32');")])
s=ui.read_text().replace('ara-pilot-31','ara-pilot-32').replace('golosovaya-ara-v31-','golosovaya-ara-v32-').replace('ara-v31-qa-','ara-v32-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-31','ara-pilot-32'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=31','araPilot=1&v=32'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:43,checkpointVersion","version:44,checkpointVersion"),
 ("speechUnavailableFrames:0}","speechUnavailableFrames:0,pointAlignedFrames:0,pointMisalignedFrames:0,pointTransitionFrames:0,pointRigMissingFrames:0}"),
 ("resume.version!==31","resume.version!==32"),
 ("a.silentMouthViolationFrames,a.speechUnavailableFrames","a.silentMouthViolationFrames,a.speechUnavailableFrames,a.pointAlignedFrames,a.pointMisalignedFrames,a.pointTransitionFrames,a.pointRigMissingFrames"),
 ("'silentMouthViolationFrames','speechUnavailableFrames']","'silentMouthViolationFrames','speechUnavailableFrames','pointAlignedFrames','pointMisalignedFrames','pointTransitionFrames','pointRigMissingFrames']"),
 ("if(p.physical.some(v=>v.point?.status==='target-missing'))b.pointMissingFrames++;","if(p.physical.some(v=>v.point?.status==='target-missing'))b.pointMissingFrames++;for(const [status,key] of [['aligned','pointAlignedFrames'],['misaligned','pointMisalignedFrames'],['transition','pointTransitionFrames'],['rig-missing','pointRigMissingFrames']])if(p.physical.some(v=>v.point?.status===status))b[key]++;"),
 ("return {version:31,count,fps,checked,complete:","return {version:32,count,fps,checked,complete:")
])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/studio-bridge.mjs','runtime/physical-v30.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('Cine V32 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/objects-v32.mjs')
manifest.write_text('\n'.join(rows)+'\n')
for p in [module,physical,bridge,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import assert from 'node:assert/strict';import {doorPlacement,pointStatus} from './vendor/ara-pilot/runtime/objects-v32.mjs';
const wall={name:'wall_back',min:[-3,0,-2],max:[3,2.7,-1.9]};
assert.equal(doorPlacement([wall],[],[[0,0,0]])?.wall,'wall_back');assert.equal(doorPlacement([wall],[{min:[-4,0,-3],max:[4,3,-.9]}],[[0,0,0]]),null);
assert.equal(doorPlacement([{name:'low',min:[-3,0,-2],max:[3,1,-1.9]}],[],[[0,0,0]]),null);assert.equal(doorPlacement([],[],[[0,0,0]]),null);
assert.equal(pointStatus(.1,.8),'aligned');assert.equal(pointStatus(.5,.8),'misaligned');assert.equal(pointStatus(.5,.2),'transition');assert.equal(pointStatus(NaN,.8),'rig-missing');
console.log('PASS V32 eight synthetic placement/angle cases; actual rig and GPU NOT TESTED');'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
