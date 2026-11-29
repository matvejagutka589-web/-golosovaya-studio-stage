"""V25 preview-only acting: narration is not dialogue; sequential gestures, explicit reactions."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V25 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/acting-v25.mjs'
module.write_text(r'''import {buildAraVisemeTimeline,sampleAraVisemes} from './face-v19.mjs';
import {gestureKind,applyProceduralGesture} from './gesture-v23.mjs';
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
// Conservative direct speech: require an explicit reporting verb and one quotation.
// Narrator descriptions, indirect speech, and ambiguous/multiple quotations stay silent.
export function speechWindow(beat,span){
 const t=String(beat?.text||''),matches=[...t.matchAll(/«([^»]+)»|“([^”]+)”|"([^"]+)"/g)];
 if(matches.length!==1||!(span>0))return null;
 const m=matches[0],before=t.slice(0,m.index),after=t.slice(m.index+m[0].length);
 const verb=/(?:сказал[аи]?|спросил[аи]?|ответил[аи]?|прошептал[аи]?|произн[её]с(?:ла|ли)?|крикнул[аи]?|воскликнул[аи]?|заявил[аи]?)/i;
 if(!verb.test(before)&&!verb.test(after))return null;
 // Require the quote to be adjacent to a reporting clause. Do not animate titles or indirect speech.
 const lead=/(?:сказал[аи]?|спросил[аи]?|ответил[аи]?|прошептал[аи]?|произн[её]с(?:ла|ли)?|крикнул[аи]?|воскликнул[аи]?|заявил[аи]?)(?:\s+[а-яё-]+){0,2}\s*:\s*$/i;
 const tail=/^\s*[,!?]?\s*[—–-]?\s*(?:сказал[аи]?|спросил[аи]?|ответил[аи]?|прошептал[аи]?|произн[её]с(?:ла|ли)?|крикнул[аи]?|воскликнул[аи]?|заявил[аи]?)/i;
 if(!lead.test(before)&&!tail.test(after))return null;
 if(/(?:сказал[аи]?|спросил[аи]?|ответил[аи]?)\s*,?\s+(?:что|чтобы)(?:\s|$)/i.test(before))return null;
 const start=span*(m.index+1)/t.length,end=span*(m.index+m[0].length-1)/t.length;
 return {start,end,text:m[1]||m[2]||m[3],speaker:0};
}
export function actingVoice(beat,at,span,e){
 const w=speechWindow(beat,span);
 const speech=w&&at>=w.start&&at<w.end?sampleAraVisemes(buildAraVisemeTimeline([w],span),at,e):sampleAraVisemes([],0,0);
 return {speech,energy:speech.active?e:0,speaker:speech.active?0:null};
}
export function explicitEmotion(beat){
 const t=String(beat?.text||'');
 if(/удив|изумл|пораж[её]н|ошеломл/i.test(t))return 'surprise';
 if(/испуг|страх|ужас/i.test(t))return 'fear';
 if(/улыб|радост|счастл|рассме/i.test(t))return 'happy';
 if(/расстро|груст|заплак|печал/i.test(t))return 'sad';
 if(/разозл|сердит|гнев|злост/i.test(t))return 'angry';
 return 'neutral';
}
const rules=[['nod',/кивнул[аи]?|кивает/gi],['point',/указал[аи]?|указывает|показал[аи]?\s+(?:пальцем|на\s)/gi],['think',/задумал[а-яё]*|обдумывал[аи]?/gi],['shake',/покачал[аи]?\s+голов/gi],['shrug',/пожал[аи]?\s+плеч/gi],['wave',/помахал[аи]?|махнул[аи]?\s+рук/gi]];
export function gestureAt(beat,at,span){
 if(!(span>0)||at<0||at>=span||/walk|run|jog|jump|crouch|sit|kneel|dance|sneak|fall|climb/i.test((beat?.motions||[]).join(' ')))return null;
 const text=String(beat?.text||''),events=rules.flatMap(([kind,rx])=>[...text.matchAll(rx)].map(m=>({kind,at:m.index}))).sort((a,b)=>a.at-b.at).slice(0,4);
 if(!events.length){const kind=gestureKind(beat);if(kind)events.push({kind,at:0});}
 if(!events.length)return null;
 const duration=span/events.length,index=Math.min(events.length-1,Math.floor(at/duration));
 return {kind:events[index].kind,local:at-index*duration,span:duration};
}
function aim(T,b,from,to,amount){
 if(!b||from.lengthSq()<1e-9||to.lengthSq()<1e-9)return;
 const parent=b.parent.getWorldQuaternion(new T.Quaternion()),delta=new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize());
 const rotation=new T.Quaternion().slerp(delta,clamp(amount));
 b.quaternion.premultiply(parent.clone().invert().multiply(rotation).multiply(parent)).normalize();b.updateWorldMatrix(false,true);
}
function shapePoint(T,root,weight){
 const bone=n=>root.getObjectByName('RightHand'+n),hand=bone('');
 if(!hand?.isBone)return false;
 const p=b=>b.getWorldPosition(new T.Vector3()),mid=bone('Middle1'),index=bone('Index1'),pinky=bone('Pinky1'),mid2=bone('Middle2');
 if(![mid,index,pinky,mid2].every(b=>b?.isBone))return false;
 const forward=p(mid).sub(p(hand)).normalize(),across=p(index).sub(p(pinky)).normalize(),normal=forward.clone().cross(across).normalize();
 if(p(mid2).sub(p(mid)).dot(normal)<0)normal.negate();
 if(normal.lengthSq()<.1)return false;
 for(const digit of ['Index','Middle','Ring','Pinky'])for(const j of [1,2]){
  const b=bone(digit+j),child=bone(digit+(j+1));if(!b?.isBone||!child?.isBone)continue;
  const desired=digit==='Index'?forward.clone():forward.clone().multiplyScalar(j===1?.65:.15).addScaledVector(normal,j===1?.75:1);
  aim(T,b,p(child).sub(p(b)),desired,weight);
 }
 return true;
}
export function performGesture(T,actor,beat,at,span){
 const event=gestureAt(beat,at,span);if(!event)return null;
 const {kind,local,span:len}=event,u=local/len,w=smooth(u/.22)*smooth((1-u)/.23);
 if(w<.001)return null;
 if(kind==='think'){
  // Avoid the folded CMU thinker clip; restrained head inclination on Idle.
  const h=actor.root.getObjectByName('Head');if(!h?.isBone)return {kind,applied:false};
  const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.13*w);
  h.quaternion.multiply(q).normalize();actor.root.updateMatrixWorld(true);
  return {kind,applied:true,weight:w};
 }
 const out=applyProceduralGesture(T,actor.root,kind,local,Math.max(.65,len));
 if(kind==='point'&&out?.applied)out.fingerPose=shapePoint(T,actor.root,w);
 return out;
}
''')
director=root/'web/video-editor/ara-director-v14.js'
patch(director,[
 ("think:'cmu_74_12_pose_thinker'","think:'quaternius_ual1_idle_loop'"),
 ("const partnerMotion=dialogue||['gesture','explain','argue','whisper'].includes(pose)?'auto':'quaternius_ual1_idle_loop';","const partnerMotion='quaternius_ual1_idle_loop';")
])
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[
 ("if(acting)applyAraActing(actors[i].root,frame,acting.speech,acting.emotion,i);","if(acting)applyAraActing(actors[i].root,frame,acting.speech,i===0?acting.emotion:'neutral',i);")
])
face=vendor/'runtime/face-v19.mjs'
patch(face,[
 ("surprise:{browInnerUp:.38,browOuterUpLeft:.30,browOuterUpRight:.30,eyeWideLeft:.36,eyeWideRight:.36}","surprise:{browInnerUp:.76,browOuterUpLeft:.70,browOuterUpRight:.70,eyeWideLeft:.68,eyeWideRight:.68}"),
 ("for(const k of ['mouthSmile','mouthFrown'])c[k]=(c[k]||0)*(speech.active&&index===0?.55:1);","for(const k of ['mouthSmile','mouthFrown'])c[k]=(c[k]||0)*(speech.active&&index===0?.55:1);if(!speech.active||index!==0){for(const k of ['mouthSmile','mouthSmileLeft','mouthSmileRight','mouthFrown','mouthFrownLeft','mouthFrownRight'])if(!['happy','sad','fear'].includes(emotion))c[k]=0;}")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {gestureKind,applyProceduralGesture} from './gesture-v23.mjs';","import {actingVoice,explicitEmotion,performGesture} from './acting-v25.mjs';"),
 ("const emotion=beat?.emotion||semanticScene?.emotion||'neutral',speech=sampleAraVisemes(timeline,actual,energy);","const emotion=explicitEmotion(beat),voice=actingVoice(beat,local,span,energy),speech=voice.speech;"),
 ("const kind=gestureKind(beat),actor=pilot.actors[0];let procedural=null;","const actor=pilot.actors[0];let procedural=null;"),
 ("pilot.drawAt(at,e,Math.max(0,Math.min(6,at/span*6)),span,{speech:sampleAraVisemes(timeline,global,e),emotion});procedural=kind?applyProceduralGesture(T,actor.root,kind,at,span):null;","const v=actingVoice(beat,at,span,e);pilot.drawAt(at,v.energy,Math.max(0,Math.min(6,at/span*6)),span,{speech:v.speech,emotion});procedural=performGesture(T,actor,beat,at,span);"),
 ("mode:'ara-pilot-v24-cine'","mode:'ara-pilot-v25-acting'"),
 ("facialMode:'text-timed-audio-gated'","facialMode:'explicit-dialogue-only',speaker:voice.speaker")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V24 · навигация персонажей","ARA CINE V25 · актёрская игра и прямая речь"),("url.searchParams.set('v','24');","url.searchParams.set('v','25');")])
s=ui.read_text().replace('ara-pilot-24','ara-pilot-25').replace('golosovaya-ara-v24-','golosovaya-ara-v25-').replace('ara-v24-qa-','ara-v25-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-24','ara-pilot-25').replace('ara-director-v14.js?v=19','ara-director-v14.js?v=25'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=24','araPilot=1&v=25'))
export=root/'web/video-editor/motion-offline-export.js';patch(export,[("version:38,checkpointVersion","version:39,checkpointVersion")])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/pilot-runtime.mjs','runtime/face-v19.mjs','runtime/studio-bridge.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('Cine V25 runtime hashes missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/acting-v25.mjs')
manifest.write_text('\n'.join(rows)+'\n')
# Exercise the actual built module and dependency graph, not a duplicate implementation.
test=r'''import assert from 'node:assert/strict';
import {speechWindow,actingVoice,explicitEmotion,gestureAt} from './vendor/ara-pilot/runtime/acting-v25.mjs';
const b=text=>({text,motions:['quaternius_ual1_idle_loop','auto']});
for(const text of ['Мужчина задумался.','Женщина удивлённо посмотрела на него.','Он сказал, что уйдёт.','Он увидел вывеску «Вход».'])for(let i=0;i<60;i++){
 const v=actingVoice(b(text),i/30,2,.85);assert.equal(v.energy,0);assert.equal(v.speech.jaw,0);assert.deepEqual(v.speech.weights,{});}
assert.equal(speechWindow(b('Он сказал, что увидел вывеску «Вход». '),3),null);
const d=b('Мужчина сказал: «Привет!»');const w=speechWindow(d,3);assert.ok(w);assert.equal(actingVoice(d,0,3,.8).energy,0);assert.ok(actingVoice(d,(w.start+w.end)/2,3,.8).speech.active);
const g=b('Затем он кивнул и указал рукой на дверь.');
assert.equal(gestureAt(g,.3,2).kind,'nod');assert.equal(gestureAt(g,1.3,2).kind,'point');
assert.equal(gestureAt({...g,motions:['quaternius_ual1_walk_loop','auto']},1.3,2),null);
assert.equal(explicitEmotion(b('Женщина удивлённо посмотрела на него.')),'surprise');
console.log('PASS V25 narration gate, explicit quotation, ordered gestures and surprise (logical only)');'''
subprocess.run(['node','--check',str(module)],check=True)
subprocess.run(['node','--check',str(bridge)],check=True)
subprocess.run(['node','--input-type=module','-e',test],check=True)
print('PASS V25 installer; GPU and physical Android NOT TESTED')
