"""V33: time-shaped, bounded expressions using existing facial rig; preserve speech gate."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V33 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/emotion-v33.mjs'
module.write_text(r'''// V33: stateless emotion timing; no new morph targets or rig geometry.
export function emotionEnvelope(emotion,t,span){
 if(!Number.isFinite(t)||!Number.isFinite(span)||span<=0||t<0||t>span||emotion==='neutral')return 0;
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 const u=t/span,quick=emotion==='surprise'||emotion==='fear';
 const rise=smooth((u-.045)/(quick?.19:.32)),release=smooth((1-u)/.24);
 const settle=1-(quick?.25:.10)*smooth((u-.37)/.36);
 return rise*release*settle;
}
export function expressiveChannels(c,base,speech,emotion,index,t,span){
 const clamp=x=>Math.max(0,Math.min(1,Number(x)||0)),w=emotionEnvelope(emotion,t,span);
 const profiles={
 surprise:{browInnerUp:.57,browOuterUpLeft:.50,browOuterUpRight:.44,eyeWideLeft:.45,eyeWideRight:.42},
 fear:{browInnerUp:.49,browOuterUpLeft:.25,browOuterUpRight:.28,browDownLeft:.15,browDownRight:.13,eyeWideLeft:.40,eyeWideRight:.37,mouthFrown:.16},
 happy:{mouthSmile:.47,mouthSmileLeft:.46,mouthSmileRight:.39,eyeSquintLeft:.22,eyeSquintRight:.19,cheekSquintLeft:.25,cheekSquintRight:.22,browOuterUpLeft:.08,browOuterUpRight:.06},
 sad:{browInnerUp:.43,browOuterUpLeft:.12,browOuterUpRight:.10,mouthFrown:.32,mouthFrownLeft:.30,mouthFrownRight:.26,eyeSquintLeft:.09,eyeSquintRight:.08},
 angry:{browDownLeft:.48,browDownRight:.42,eyeSquintLeft:.24,eyeSquintRight:.22,noseSneerLeft:.17,noseSneerRight:.12,mouthFrown:.14}
 };
 const profile=profiles[emotion]||{};
 const keys=new Set(Object.values(profiles).flatMap(p=>Object.keys(p)));
 for(const k of keys)c[k]=0;
 const asym=.035*Math.sin(t*2.1+index*.8);
 for(const [k,v] of Object.entries(profile)){
  const side=k.endsWith('Left')?1:k.endsWith('Right')?-1:0;
  const speaking=speech.active&&index===0;
  const mouth=k.startsWith('mouth');
  c[k]=clamp((v+side*asym*w)*w*(mouth&&speaking?.55:1));
 }
 for(const side of ['Left','Right']){
  const blink=clamp(base?.['eyeBlink'+side]);
  c['eyeBlink'+side]=blink;
  c['eyeWide'+side]=clamp(c['eyeWide'+side])*(1-blink);
  c['eyeSquint'+side]=clamp(c['eyeSquint'+side])*(1-blink);
 }
 // Preserve voice-only channels; no emotional jaw/visemes on silent actors.
 const speaking=index===0&&speech.active;
 c.jawOpen=speaking?clamp(speech.jaw):0;
 c.mouthPress=speaking?clamp(speech.press):0;
 c.mouthPucker=speaking?clamp(speech.pucker):0;
 c.mouthStretch=speaking?clamp(speech.stretch):0;
 c.mouthUpperUp=0;
 return c;
}
''')
face=vendor/'runtime/face-v19.mjs'
patch(face,[
 ("export function visemeTokens(text){","import {expressiveChannels} from './emotion-v33.mjs';\nexport function visemeTokens(text){"),
 ("export function applyAraActing(root,frame,speech,emotion,index){","export function applyAraActing(root,frame,speech,emotion,index,t=undefined,span=undefined){"),
 ("const c=araFaceChannels(frame.channels,speech,emotion,index),clamp=","const c=araFaceChannels(frame.channels,speech,emotion,index);if(Number.isFinite(t)&&Number.isFinite(span))expressiveChannels(c,frame.channels,speech,emotion,index,t,span);const clamp="),
 ("if(name.startsWith('viseme_'))v=index===0?speech.weights[name.slice(7)]||0:0;","if(name.startsWith('viseme_'))v=index===0&&speech.active?speech.weights[name.slice(7)]||0:0;")
])
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[
 ("if(acting)applyAraActing(actors[i].root,frame,acting.speech,i===0?acting.emotion:'neutral',i);","if(acting)applyAraActing(actors[i].root,frame,acting.speech,i===0?acting.emotion:'neutral',i,t,span);")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[("mode:'ara-pilot-v32-objects'","mode:'ara-pilot-v33-emotion'")])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V32 · точность действий с предметами","ARA CINE V33 · эмоциональная мимика"),("url.searchParams.set('v','32');","url.searchParams.set('v','33');")])
s=ui.read_text().replace('ara-pilot-32','ara-pilot-33').replace('golosovaya-ara-v32-','golosovaya-ara-v33-').replace('ara-v32-qa-','ara-v33-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-32','ara-pilot-33'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=32','araPilot=1&v=33'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[("version:44,checkpointVersion","version:45,checkpointVersion"),("resume.version!==32","resume.version!==33"),("return {version:32,count,fps,checked,complete:","return {version:33,count,fps,checked,complete:")])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/studio-bridge.mjs','runtime/pilot-runtime.mjs','runtime/face-v19.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('Cine V33 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/emotion-v33.mjs')
manifest.write_text('\n'.join(rows)+'\n')
for p in [module,runtime,face,bridge,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import {emotionEnvelope,expressiveChannels} from './vendor/ara-pilot/runtime/emotion-v33.mjs';
function runChecks(){
 const quiet={active:false,jaw:.9,press:.5,pucker:.5,stretch:.5,weights:{aa:.8}},voice={...quiet,active:true};
 let checks=0;
 const ok=x=>{if(!x)throw Error('V33 fixture '+checks);checks++;};
 for(const emotion of ['surprise','fear','happy','sad','angry']){
  const sample=t=>expressiveChannels({}, {},quiet,emotion,0,t,2);
  const a=sample(0),b=sample(.65),z=sample(2);
  ok(Object.values(a).every(v=>v===0));ok(Object.values(b).some(v=>v>.25));ok(Object.values(z).every(v=>v===0));
  ok(b.jawOpen===0&&b.mouthPress===0&&b.mouthPucker===0&&b.mouthStretch===0);
  ok(JSON.stringify(b)===JSON.stringify(sample(.65)));
 }
 const s=expressiveChannels({}, {eyeBlinkLeft:1},quiet,'surprise',0,.6,2);
 ok(s.eyeWideLeft===0&&s.eyeWideRight>0&&s.eyeBlinkLeft===1);
 const h=expressiveChannels({}, {},voice,'happy',0,.6,2);
 ok(h.jawOpen===.9&&h.mouthPress===.5&&h.mouthSmile>0);
 const listener=expressiveChannels({}, {},voice,'neutral',1,.6,2);
 ok(listener.jawOpen===0&&listener.mouthSmile===0);
 for(const emotion of ['neutral','happy','sad','angry','surprise','fear'])for(let i=0;i<=60;i++){
  const a=expressiveChannels({}, {},quiet,emotion,0,i/30,2);
  ok(Object.values(a).every(v=>Number.isFinite(v)&&v>=0&&v<=1));
 }
 return checks;
}
console.log('PASS V33 '+runChecks()+' deterministic expression assertions');
'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
# Validate the actual two pilot GLBs in the build, without pretending to render pixels.
rigtest=r'''import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {applyAraActing} from './vendor/ara-pilot/runtime/face-v19.mjs';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const quiet={active:false,jaw:0,press:0,pucker:0,stretch:0,weights:{}};
for(const id of ['athletic-man','businesswoman']){
 const b=await readFile('vendor/ara-pilot/pilot/'+id+'-lod1.glb');
 const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const samples=[];
 for(const time of [0,.65,2]){
  applyAraActing(g.scene,{channels:{}},quiet,'surprise',0,time,2);
  let upper=0;
  g.scene.traverse(o=>{for(const [k,j] of Object.entries(o.morphTargetDictionary||{})){
   const v=o.morphTargetInfluences[j];assert.ok(Number.isFinite(v)&&v>=0&&v<=1);
   if(k==='jawOpen'||k.startsWith('viseme_'))assert.equal(v,0);
   if(/^(brow|eyeWide)/.test(k))upper=Math.max(upper,v);
  }});
  samples.push(upper);
 }
 assert.equal(samples[0],0);assert.ok(samples[1]>.2);assert.equal(samples[2],0);
}
console.log('PASS V33 two actual rig morph curves; no GPU or visual acceptance');
'''
subprocess.run(['node','--input-type=module','-e',rigtest],check=True)
