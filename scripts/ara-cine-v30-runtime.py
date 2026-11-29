"""V30: bounded foot-height correction, smooth travel turns and target-aware acting."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V30 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/physical-v30.mjs'
module.write_text(r'''// V30: bounded, stateless pose corrections. No full-body physics, no foot-lock claim.
export function supportOffset(reference,current,moving=false){
 if(!Number.isFinite(reference)||!Number.isFinite(current))return 0;
 const delta=reference-current;
 if(Math.abs(delta)<.008)return 0;
 // Preserve deliberate small foot lifts; never move the root by more than 8 cm.
 return Math.max(moving?-.045:-.08,Math.min(.08,delta));
}
export function angleDelta(a,b){return Math.atan2(Math.sin(b-a),Math.cos(b-a));}
export function turnToward(a,b,weight=1,limit=.45){return a+Math.max(-limit,Math.min(limit,angleDelta(a,b)*Math.max(0,Math.min(1,weight))));}
export function turnForTravel(rest,goal,weight){
 const u=Math.max(0,Math.min(1,weight));return rest+angleDelta(rest,goal)*u*u*(3-2*u);
}
export function contactAllowed(motion,text){
 return !/run|jog|jump|hop|dance|crouch|sit|kneel|fall|lie|roll|swim|climb|sneak|bow/i.test(String(motion||''))&&!/подпрыг|прыгнул|прыгнула|упал|упала|присел|присела|(?:^|[^а-яё])(?:сел[а]?|л[её]г(?:ла)?)(?=$|[^а-яё])|поклони|танцев/i.test(String(text||''));
}
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
function worldPoint(T,root,name){return root.getObjectByName(name)?.getWorldPosition(new T.Vector3())||null;}
function footHeight(T,root){
 const points=['LeftFoot','RightFoot','LeftToeBase','RightToeBase'].map(n=>worldPoint(T,root,n)).filter(Boolean);
 return points.length===4?Math.min(...points.map(p=>p.y)):NaN;
}
function yawHead(T,root,target,w){
 const head=root.getObjectByName('Head'),a=worldPoint(T,root,'LeftEye'),b=worldPoint(T,root,'RightEye');
 if(!head?.isBone||!a||!b||!target)return null;
 const p=head.getWorldPosition(new T.Vector3()),front=a.add(b).multiplyScalar(.5).sub(p),to=target.clone().sub(p);
 if(Math.hypot(front.x,front.z)<.005||Math.hypot(to.x,to.z)<.05)return null;
 const before=Math.atan2(front.x,front.z),goal=Math.atan2(to.x,to.z),delta=angleDelta(before,turnToward(before,goal,w,.48));
 const parent=head.parent.getWorldQuaternion(new T.Quaternion()),q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),delta);
 head.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent)).normalize();root.updateMatrixWorld(true);
 return {yaw:delta,targetError:Math.abs(angleDelta(before+delta,goal))};
}
function aimBone(T,root,name,childName,target,weight,limit){
 const bone=root.getObjectByName(name),child=worldPoint(T,root,childName);
 if(!bone?.isBone||!child)return false;
 const p=bone.getWorldPosition(new T.Vector3()),from=child.sub(p),to=target.clone().sub(p);
 if(from.lengthSq()<1e-8||to.lengthSq()<1e-8)return false;
 const q=new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize()),angle=q.angleTo(new T.Quaternion());
 const delta=new T.Quaternion().slerp(q,Math.max(0,Math.min(weight,limit/Math.max(angle,1e-6))));
 const parent=bone.parent.getWorldQuaternion(new T.Quaternion());
 bone.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent)).normalize();root.updateMatrixWorld(true);
 return true;
}
export function createPhysicalV30(T,pilot){
 const actors=pilot.actors;
 // Sample the existing calibrated idle pose once. The normal pose sampler and travel.apply
 // reset the skeleton and root before every subsequent correction, including camera probes.
 const references=actors.map(a=>{a.sample('Idle',0);a.root.updateMatrixWorld(true);return footHeight(T,a.root);});
 const doorObjects=[];
 pilot.env.group.traverse(o=>{if(/(?:^|[_ .-])door(?:$|[_ .-])|двер/i.test(o.name||'')&&o.visible)doorObjects.push(o);});
 const doorTargets=doorObjects.map(o=>{const box=new T.Box3().setFromObject(o);if(box.isEmpty())return null;return box.getCenter(new T.Vector3());}).filter(p=>p&&[p.x,p.y,p.z].every(Number.isFinite));
 return {apply(beat,at,span,gesture){
  const text=String(beat?.text||''),fade=smooth(at/.22)*smooth((span-at)/.22),proof=[];
  for(let i=0;i<actors.length;i++){
   const a=actors[i],root=a.root,motion=beat?.motions?.[i]||'auto';root.updateMatrixWorld(true);
   const measured=footHeight(T,root),valid=contactAllowed(motion,i===0?text:'')&&Number.isFinite(measured)&&Number.isFinite(references[i]);
   const correction=valid?supportOffset(references[i],measured,/walk|march/i.test(motion)):0;
   root.position.y+=correction;root.updateMatrixWorld(true);
   proof.push({actor:a.id,contact:valid?'bone-height':'skipped',correction,residual:valid?references[i]-footHeight(T,root):null,gaze:null,point:null});
  }
  const partner=worldPoint(T,actors[1].root,'Head');
  if(/посмотрел[аи]?\s+на\s+(?:него|не[её]|мужчину|женщину|собеседника)|взглянул[аи]?\s+на\s+(?:него|не[её]|мужчину|женщину)|сказал[аи]?\s+(?:ему|ей)/i.test(text)){
   proof[0].gaze=yawHead(T,actors[0].root,partner,fade*.8);
  }
  if(gesture?.kind==='point'&&gesture.applied&&/двер/i.test(text)){
   const root=actors[0].root,hand=worldPoint(T,root,'RightHand');
   const target=hand&&doorTargets.slice().sort((a,b)=>a.distanceToSquared(hand)-b.distanceToSquared(hand))[0];
   if(!target)proof[0].point={status:'target-missing'};
   else{
    const w=Math.min(.8,gesture.weight||0);
    const arm=aimBone(T,root,'RightArm','RightForeArm',target,w,.48);
    const fore=aimBone(T,root,'RightForeArm','RightHand',target,w,.55);
    const finger=worldPoint(T,root,'RightHandIndex3'),base=worldPoint(T,root,'RightHandIndex1');
    const error=finger&&base?finger.clone().sub(base).angleTo(target.clone().sub(base)):null;
    proof[0].point={status:arm&&fore?'aim-adjusted':'rig-missing',fingerError:Number.isFinite(error)?error:null};
    proof[0].gaze=yawHead(T,root,target,w*.65);
   }
  }
  return proof;
 }};
}
''')
travel=vendor/'runtime/travel-v18.mjs'
patch(travel,[
 ("import baked from './recast-v24-routes.mjs';","import {turnForTravel} from './physical-v30.mjs';\nimport baked from './recast-v24-routes.mjs';"),
 ("root.rotation.y=Math.atan2(dir[0],dir[1])+bindOffset;","root.rotation.y=turnForTravel(rest.yaw,Math.atan2(dir[0],dir[1])+bindOffset,Math.min(1,p.distance/.28));")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {inspectFrame} from './critic-v29.mjs';","import {inspectFrame} from './critic-v29.mjs';\nimport {createPhysicalV30} from './physical-v30.mjs';"),
 ("post:createCinePost(T,r),motions:","post:createCinePost(T,r),physical:createPhysicalV30(T,pilot),motions:"),
 ("const actor=pilot.actors[0];let procedural=null;","const actor=pilot.actors[0];let procedural=null,physical=null;"),
 ("procedural=performGesture(T,actor,beat,at,span);","procedural=performGesture(T,actor,beat,at,span);physical=w.physical.apply(beat||{motions},at,span,procedural);"),
 ("critic,post,triangles:post.triangles};","physical,critic,post,triangles:post.triangles};"),
 ("mode:'ara-pilot-v29-critic'","mode:'ara-pilot-v30-physical'")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V29 · автоматический контроль кадра","ARA CINE V30 · физика движений и взгляд"),("url.searchParams.set('v','29');","url.searchParams.set('v','30');")])
s=ui.read_text().replace('ara-pilot-29','ara-pilot-30').replace('golosovaya-ara-v29-','golosovaya-ara-v30-').replace('ara-v29-qa-','ara-v30-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-29','ara-pilot-30'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=29','araPilot=1&v=30'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:41,checkpointVersion","version:42,checkpointVersion"),
 ("pixelWarningSamples:0}","pixelWarningSamples:0,physicalFrames:0,contactWarningFrames:0,gazeFrames:0,pointMissingFrames:0}"),
 ("resume.version!==29","resume.version!==30"),
 ("a.pixelSamples,a.pixelWarningSamples","a.pixelSamples,a.pixelWarningSamples,a.physicalFrames,a.contactWarningFrames,a.gazeFrames,a.pointMissingFrames"),
 ("'pixelSamples','pixelWarningSamples']","'pixelSamples','pixelWarningSamples','physicalFrames','contactWarningFrames','gazeFrames','pointMissingFrames']"),
 ("if(p.critic){","if(Array.isArray(p.physical)){b.physicalFrames++;if(p.physical.some(v=>v.contact==='bone-height'&&Math.abs(v.residual)>.035))b.contactWarningFrames++;if(p.physical.some(v=>v.gaze))b.gazeFrames++;if(p.physical.some(v=>v.point?.status==='target-missing'))b.pointMissingFrames++;}if(p.critic){"),
 ("return {version:29,count,fps,checked,complete:","return {version:30,count,fps,checked,complete:")
])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/studio-bridge.mjs','runtime/travel-v18.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('Cine V30 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/physical-v30.mjs')
manifest.write_text('\n'.join(rows)+'\n')
for p in [module,bridge,travel,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import {supportOffset,angleDelta,turnToward,turnForTravel,contactAllowed} from './vendor/ara-pilot/runtime/physical-v30.mjs';
function check(){
 const near=(a,b)=>Math.abs(a-b)<1e-8;
 const rows=[near(supportOffset(.05,-.02),.07),near(supportOffset(.05,.25,true),-.045),near(supportOffset(.05,-.25),.08),supportOffset(.05,.054)===0,supportOffset(NaN,.1)===0,near(angleDelta(Math.PI-.1,-Math.PI+.1),.2),near(turnToward(0,2,1),.45),near(turnForTravel(.2,1.5,0),.2),near(turnForTravel(.2,1.5,1),1.5),contactAllowed('quaternius_ual1_walk_loop','Он идёт'),!contactAllowed('cmu_run','Он бежит'),!contactAllowed('idle','Она подпрыгнула'),!contactAllowed('idle','Он сел.'),contactAllowed('idle','Коллега посмотрел на него.')];
 if(rows.some(x=>!x))throw Error('V30 logic test failed at '+rows.findIndex(x=>!x));return rows.length;
}
console.log('PASS V30 '+check()+' math/eligibility tests; no actual rig or GPU validation');'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
print('PASS V30 installer; actual character contact and Android NOT TESTED')
