"""V29: geometry-aware shot selection and sparse actual-pixel critic; preview only."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V29 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/critic-v29.mjs'
module.write_text(r'''// Geometry + sparse actual-pixel checks; not a trained vision model.
export function frameCritique(subjects,camera,aspect,hands=false){
 const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),norm=a=>{const n=Math.hypot(...a);return n>1e-8?a.map(x=>x/n):[0,0,0]},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const f=norm(sub(camera.target,camera.position)),right=norm(cross(f,[0,1,0])),up=cross(right,f),tan=Math.tan(camera.fov*Math.PI/360);
 const project=p=>{if(!p)return null;const v=sub(p,camera.position),z=dot(v,f);return z>.05?{x:dot(v,right)/(z*tan*aspect),y:dot(v,up)/(z*tan),z}:null;};
 const warnings=new Set();let penalty=0;
 const add=(name,cost)=>{warnings.add(name);penalty+=cost;};
 const outside=(p,limit)=>!p||Math.abs(p.x)>limit||Math.abs(p.y)>limit;
 for(const a of camera.shot==='wide'?subjects:[subjects[camera.focus??0]].filter(Boolean)){
  const h=project(a.head),crown=project(a.crown),chin=project(a.chin);
  if(outside(h,.83)||(a.crown&&outside(crown,.96))||(a.chin&&outside(chin,.96)))add('face-cropped',150);
  if(h&&crown&&Math.hypot(h.x-crown.x,h.y-crown.y)<.025)add('face-small',25);
  if(hands&&a===subjects[0]&&(a.hands||[]).some(p=>outside(project(p),.92)))add('gesture-cropped',135);
  for(const other of subjects.filter(s=>s!==a)){
   const o=project(other.head),t=project(other.chest||other.hip);
   if(h&&o&&o.z<h.z-.1&&Math.hypot((o.x-h.x)*aspect,o.y-h.y)<.15/o.z)add('face-overlap',180);
   if(h&&o&&t&&o.z<h.z-.1&&t.z<h.z-.1){
    const x=h.x*aspect,y=h.y,ax=o.x*aspect,ay=o.y,dx=t.x*aspect-ax,dy=t.y-ay;
    const u=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/Math.max(1e-8,dx*dx+dy*dy)));
    if(Math.hypot(x-ax-u*dx,y-ay-u*dy)<.18/Math.min(o.z,t.z))add('body-overlap',130);
   }
  }
 }
 return {warnings:[...warnings],penalty};
}
export function poseCritique(subjects,beat){
 if(/walk|run|jog|crouch|sit|kneel|bow|dance|fall|sneak|lie|roll/i.test((beat?.motions||[]).join(' '))||/наклони|поклони|упал|сел|села|присел|присела|лег|лёг|легла/i.test(beat?.text||''))return [];
 return subjects.flatMap((a,i)=>{if(!a.hip||!a.head)return [];const d=a.head.map((v,k)=>v-a.hip[k]),len=Math.hypot(...d);return len>.05&&d[1]/len<.72?['folded-standing-pose:'+i]:[];});
}
export function pixelCritique(rgba){
 let n=0,dark=0,bright=0,sum=0,sq=0;
 for(let i=0;i+3<rgba.length;i+=4){const l=(.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2])/255;n++;sum+=l;sq+=l*l;if(l<.07)dark++;if(l>.96)bright++;}
 if(!n)return {status:'unavailable',warnings:[]};
 const mean=sum/n,contrast=Math.sqrt(Math.max(0,sq/n-mean*mean)),warnings=[];
 if(dark/n>.72)warnings.push('mostly-dark');if(bright/n>.72)warnings.push('mostly-white');if(contrast<.025)warnings.push('near-uniform');
 return {status:'sampled',mean,contrast,darkFraction:dark/n,brightFraction:bright/n,warnings};
}
let tiny=null,ctx=null;
export function inspectFrame(canvas){
 try{if(!tiny){tiny=document.createElement('canvas');tiny.width=48;tiny.height=84;ctx=tiny.getContext('2d',{willReadFrequently:true});}ctx.drawImage(canvas,0,0,48,84);return pixelCritique(ctx.getImageData(0,0,48,84).data);}
 catch(e){return {status:'unavailable',warnings:[],reason:String(e.message||e).slice(0,120)};}
}
export function handAction(beat){return /указал|указывает|показал|показывает|помахал|махнул|пожал[аи]?\s+плеч|поднял[аи]?\s+(?:рук|ладон)/i.test(beat?.text||'');}
''')
camera=vendor/'runtime/camera-v17.mjs'
patch(camera,[
 ("return {head:head.toArray(),front:front.normalize().toArray(),hip:p('Hips').toArray(),foot:p('LeftFoot').add(p('RightFoot')).multiplyScalar(.5).toArray()};","return {head:head.toArray(),front:front.normalize().toArray(),hip:p('Hips').toArray(),foot:p('LeftFoot').add(p('RightFoot')).multiplyScalar(.5).toArray(),crown:head.clone().add(new T.Vector3(0,.14,0)).toArray(),chin:head.clone().add(new T.Vector3(0,-.12,0)).toArray(),chest:p('Spine2').toArray(),hands:[p('LeftHand').toArray(),p('RightHand').toArray()]};")
])
cine=vendor/'runtime/cine-v22.mjs'
patch(cine,[
 ("export function makeCineShots(span,mode,beat){","import {frameCritique,poseCritique,handAction} from './critic-v29.mjs';\nexport function makeCineShots(span,mode,beat){"),
 ("const focus=beat?.dialogue&&i%3===2?1:0;","const hands=handAction(beat);if(hands&&shot==='portrait')shot='medium';\n  const focus=beat?.dialogue&&i%3===2&&!hands?1:0;"),
 ("shot,focus,why:","shot,focus,hands,why:"),
 ("const fixed={...opts,angle,fov:mid.fov,distance:mid.distance};","for(const distance of shot.hands?[mid.distance,mid.distance*1.18,mid.distance*1.35]:[mid.distance]){\n   const fixed={...opts,angle,fov:mid.fov,distance};"),
 ("let passed=0,worst=0,face=0,extent=0,missing=0;","let passed=0,worst=0,face=0,extent=0,missing=0,criticCost=0;"),
 ("passed+=Number(p.accepted);face+=p.face;extent+=Math.abs(p.extent-.72);","passed+=Number(p.accepted);face+=p.face;extent+=Math.abs(p.extent-.72);criticCost+=frameCritique(subjects,p,aspect,shot.hands).penalty;"),
 ("-Math.abs(angle)*7;","-Math.abs(angle)*7-criticCost;"),
 ("reason:shot.why};}\n  }","reason:shot.why,criticCost};}\n   }\n  }"),
 ("if(closer?.accepted)result=closer;","if(closer?.accepted&&frameCritique(subjects,closer,camera.aspect,shot.hands).penalty<=frameCritique(subjects,result,camera.aspect,shot.hands).penalty)result=closer;"),
 ("return {...result,cine:{","const critic={...frameCritique(subjects,result,camera.aspect,shot.hands),poseWarnings:poseCritique(subjects,beat),selectionPenalty:selected?.criticCost??null};\n return {...result,critic,cine:{")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {createCinePost} from './post-v26.mjs';","import {createCinePost} from './post-v26.mjs';\nimport {inspectFrame} from './critic-v29.mjs';"),
 ("c.drawImage(r.domElement,0,0,width,height);","c.drawImage(r.domElement,0,0,width,height);\n const sampleKey=(beat?.index??-1)+':'+Math.floor(local);let pixels=null;\n if(engine.options.offlineExport&&w.criticSampleKey!==sampleKey){w.criticSampleKey=sampleKey;pixels=inspectFrame(engine.canvas);}\n const critic={...shot.critic,pixels};"),
 ("post,triangles:post.triangles};","critic,post,triangles:post.triangles};"),
 ("mode:'ara-pilot-v26-cine-post'","mode:'ara-pilot-v29-critic'")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V26 · кинематографическая постобработка","ARA CINE V29 · автоматический контроль кадра"),("url.searchParams.set('v','26');","url.searchParams.set('v','29');")])
s=ui.read_text().replace('ara-pilot-26','ara-pilot-29').replace('golosovaya-ara-v26-','golosovaya-ara-v29-').replace('ara-v26-qa-','ara-v29-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-26','ara-pilot-29'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=26','araPilot=1&v=29'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:40,checkpointVersion","version:41,checkpointVersion"),
 ("postFallbackFrames:0}","postFallbackFrames:0,criticFrames:0,criticWarningFrames:0,poseWarningFrames:0,pixelSamples:0,pixelWarningSamples:0}"),
 ("resume.version!==26","resume.version!==29"),
 ("a.postFrames,a.postFallbackFrames","a.postFrames,a.postFallbackFrames,a.criticFrames,a.criticWarningFrames,a.poseWarningFrames,a.pixelSamples,a.pixelWarningSamples"),
 ("b.postFallbackFrames=a.postFallbackFrames;","b.postFallbackFrames=a.postFallbackFrames;for(const k of ['criticFrames','criticWarningFrames','poseWarningFrames','pixelSamples','pixelWarningSamples'])b[k]=a[k];"),
 ("else b.postFallbackFrames++;","else b.postFallbackFrames++;if(p.critic){b.criticFrames++;if(p.critic.warnings?.length)b.criticWarningFrames++;if(p.critic.poseWarnings?.length)b.poseWarningFrames++;if(p.critic.pixels?.status==='sampled'){b.pixelSamples++;if(p.critic.pixels.warnings?.length)b.pixelWarningSamples++;}}"),
 ("return {version:26,count,fps,checked,complete:","return {version:29,count,fps,checked,complete:")
])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/studio-bridge.mjs','runtime/camera-v17.mjs','runtime/cine-v22.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('Cine V29 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/critic-v29.mjs')
manifest.write_text('\n'.join(rows)+'\n')
for p in [module,camera,cine,bridge,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import {frameCritique,poseCritique,pixelCritique} from './vendor/ara-pilot/runtime/critic-v29.mjs';
function runTests(){
 const cam={position:[0,1.3,3],target:[0,1.3,0],fov:45,shot:'medium',focus:0},p={head:[0,1.6,0],crown:[0,1.74,0],chin:[0,1.48,0],hip:[0,.9,0],hands:[[.3,1.2,0]]};
 const checks=[
 [frameCritique([p],cam,9/16,true).warnings.length===0,'normal'],
 [frameCritique([{...p,head:[3,1.6,0]}],cam,9/16).warnings.includes('face-cropped'),'face crop'],
 [frameCritique([{...p,hands:[[3,1.2,0]]}],cam,9/16,true).warnings.includes('gesture-cropped'),'gesture crop'],
 [frameCritique([p,{head:[0,1.5,1],hip:[0,.9,1]}],cam,9/16).warnings.includes('face-overlap'),'overlap'],
 [poseCritique([{head:[.8,1,0],hip:[0,.9,0]}],{motions:['idle']}).length===1,'folded pose'],
 [poseCritique([{head:[.8,1,0],hip:[0,.9,0]}],{motions:['crouch']}).length===0,'intentional crouch'],
 [pixelCritique(new Uint8Array(64).fill(0)).warnings.includes('mostly-dark'),'dark'],
 [pixelCritique(new Uint8Array(64).fill(255)).warnings.includes('mostly-white'),'white'],
 [pixelCritique(new Uint8Array(64).fill(127)).warnings.includes('near-uniform'),'uniform']
 ];for(const [ok,name] of checks)if(!ok)throw Error('Critic test: '+name);
 return checks.length;
}
console.log('PASS V29 '+runTests()+' synthetic critic tests (not GPU or artistic acceptance)');'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
print('PASS V29 installer; actual image and Android NOT TESTED')
