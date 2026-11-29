"""V43: sequential actor-specific emotional performance, preserving V40 visuals and V42 timing."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V43 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/performance-v43.mjs'
module.write_text(r'''export function emotionEvents(beat){
 const text=String(beat?.text||''),narration=text.replace(/«[^»]*»|“[^”]*”|"[^"]*"/g,m=>' '.repeat(m.length));
 const rules=[['surprise',/удивил(?:ся|ась|ись)|изумил(?:ся|ась|ись)|пораж[её]н[аы]?/giu],['fear',/испугал(?:ся|ась|ись)|перепугал(?:ся|ась|ись)|вздрогнул[аи]?/giu],['happy',/улыбнул(?:ся|ась|ись)|улыба(?:ется|ются)|обрадовал(?:ся|ась|ись)|рассмеял(?:ся|ась|ись)/giu],['sad',/расстроил(?:ся|ась|ись)|загрустил[аи]?|заплакал[аи]?/giu],['angry',/разозлил(?:ся|ась|ись)|рассердил(?:ся|ась|ись)/giu],['neutral',/успокоил(?:ся|ась|ись)|перестал[аи]?\s+улыбаться/giu]];
 const span=beat.end-beat.start;
 if(!(span>0))return [];
 const words=s=>s.match(/[а-яёa-z0-9]+/giu)||[];
 const gender=/^(?:затем\s+|потом\s+|вдруг\s+|после этого\s+)?(?:женщина|девушка|она|мужчина|парень|он)\b/iu;
 // Only primary-actor events; skip a later explicit change of subject.
 const subject=/(?:^|[^а-яё])(женщина|девушка|она|мужчина|парень|он)(?=$|[^а-яё])/giu;
 const subjects=[...narration.matchAll(subject)].map(m=>({at:m.index+m[0].length-m[1].length,female:/^(женщина|девушка|она)$/i.test(m[1])}));
 const first=subjects[0];
 return rules.flatMap(([kind,rx])=>[...narration.matchAll(rx)].flatMap(m=>{
  const prefix=narration.slice(0,m.index);
  if(/(?:^|[^а-яё])(?:не|едва не|чуть не|хотел[аи]?|хочет|решил[аи]?)\s+(?:[а-яё]+\s+){0,1}$/iu.test(prefix))return [];
  const actor=subjects.filter(s=>s.at<m.index).at(-1);
  if(first&&actor&&actor.female!==first.female)return [];
  const i=words(text.slice(0,m.index)).length,when=beat.audioWords?.[i]?.start;
  return [{kind,time:Math.max(0,Math.min(span-.001,Number.isFinite(when)?when:span*m.index/Math.max(1,text.length)))}];
 })).sort((a,b)=>a.time-b.time).slice(0,8);
}
export function emotionState(film,beat,at,id){
 const out={neutral:1},smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 if(!beat||!id)return out;
 const absolute=beat.start+Math.max(0,at),list=film?.beats||[beat];
 let begin=beat.index??list.indexOf(beat);if(begin<0||list[begin]!==beat)begin=list.indexOf(beat);
 if(begin<0)return out;
 let start=begin;
 while(start>0&&list[start-1].environment===beat.environment&&list[start-1].cast?.includes(id))start--;
 const events=[];
 for(let i=start;i<=begin;i++){
  const b=list[i];if(b.cast?.[0]!==id)continue;
  for(const e of emotionEvents(b))if(b.start+e.time<=absolute)events.push({...e,time:b.start+e.time});
 }
 // An event changes state smoothly, and decays only after a readable hold.
 let state={neutral:1},last=null;
 function sample(t){
  if(!last)return state;
  const age=t-last.time,rise=last.kind==='surprise'||last.kind==='fear'?.25:.42;
  const w=smooth(age/rise),hold=last.kind==='surprise'?1.25:2.2,release=smooth((age-hold)/1.6);
  const next={};for(const k of ['neutral','surprise','fear','happy','sad','angry'])next[k]=((state[k]||0)*(1-w)+(k===last.kind?w:0))*(1-release)+(k==='neutral'?release:0);
  return next;
 }
 for(const e of events){state=sample(e.time);last=e;}
 return sample(absolute);
}
export function blendFace(channels,base,speech,index,weights){
 // Blend original V31 face profiles; never interpolate the jaw/viseme channels.
 const keys=['browInnerUp','browOuterUpLeft','browOuterUpRight','browDownLeft','browDownRight','eyeWideLeft','eyeWideRight','eyeSquintLeft','eyeSquintRight','noseSneerLeft','noseSneerRight','mouthSmile','mouthSmileLeft','mouthSmileRight','mouthFrown','mouthFrownLeft','mouthFrownRight'];
 const result={};let total=0;
 for(const kind of ['neutral','surprise','fear','happy','sad','angry']){
  const w=Math.max(0,Math.min(1,Number(weights?.[kind])||0));if(!w)continue;
  // Primary profile for both identities; facial speech attenuation only for actual speaker.
  const c=channels(base,index===0?speech:{...speech,active:false},kind,0);
  for(const k of keys)result[k]=(result[k]||0)+(c[k]||0)*w;
  total+=w;
 }
 if(total<=0)return channels(base,speech,'neutral',index);
 const out=channels(base,speech,'neutral',index);
 for(const k of keys)out[k]=Math.max(0,Math.min(1,(result[k]||0)/total));
 return out;
}
''')
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {configureContinuity} from './continuity-v37.mjs';","import {configureContinuity} from './continuity-v37.mjs';\nimport {emotionState} from './performance-v43.mjs';"),
 ("span,{speech:v.speech,emotion});procedural=performGesture","span,{speech:v.speech,emotion,weights:pilot.actors.map(a=>emotionState(film,beat,at,a.id))});procedural=performGesture"),
 ("mode:'ara-pilot-v42-word-timing'","mode:'ara-pilot-v43-acting'")
])
face=vendor/'runtime/face-v19.mjs'
patch(face,[
 ("import {expressiveChannels} from './emotion-v33.mjs';","import {expressiveChannels} from './emotion-v33.mjs';\nimport {blendFace} from './performance-v43.mjs';"),
 ("export function applyAraActing(root,frame,speech,emotion,index,t=undefined,span=undefined){","export function applyAraActing(root,frame,speech,emotion,index,t=undefined,span=undefined,weights=null){"),
 ("const c=araFaceChannels(frame.channels,speech,emotion,index);if(Number.isFinite(t)&&Number.isFinite(span))","const c=weights?blendFace(araFaceChannels,frame.channels,speech,index,weights):araFaceChannels(frame.channels,speech,emotion,index);if(!weights&&Number.isFinite(t)&&Number.isFinite(span))")
])
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[("applyAraActing(actors[i].root,frame,acting.speech,i===0?acting.emotion:'neutral',i);","applyAraActing(actors[i].root,frame,acting.speech,i===0?acting.emotion:'neutral',i,undefined,undefined,acting.weights?.[i]);")])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V42 · таймкоды слов","ARA CINE V43 · актёрская игра"),("url.searchParams.set('v','42');","url.searchParams.set('v','43');")])
s=ui.read_text().replace('ara-pilot-42','ara-pilot-43').replace('golosovaya-ara-v42-','golosovaya-ara-v43-').replace('ara-v42-qa-','ara-v43-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-42','ara-pilot-43'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=42','araPilot=1&v=43'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[("version:53,checkpointVersion","version:54,checkpointVersion"),("resume.version!==42","resume.version!==43"),("return {version:42,visualProfile:'v31-recovery',sync:","return {version:43,visualProfile:'v31-recovery',sync:")])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/studio-bridge.mjs','runtime/face-v19.mjs','runtime/pilot-runtime.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V43 runtime hash rows missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/performance-v43.mjs')
manifest.write_text('\n'.join(rows)+'\n')
for p in [module,bridge,face,runtime,ui,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import {emotionEvents,emotionState,blendFace} from './vendor/ara-pilot/runtime/performance-v43.mjs';
import {araFaceChannels} from './vendor/ara-pilot/runtime/face-v19.mjs';
function tests(){
 let n=0;const ok=(v,l)=>{if(!v)throw Error(l);n++;};
 const b={index:0,start:0,end:4,cast:['a','b'],environment:'room',text:'Женщина испугалась, но затем улыбнулась.',audioWords:[{start:0},{start:.3},{start:.8},{start:1.1},{start:2}]};
 const c={index:1,start:4,end:6,cast:['b','a'],environment:'room',text:'Мужчина сказал: «Да».'};
 const film={beats:[b,c]};
 const es=emotionEvents(b);ok(es.length===2&&es[0].kind==='fear'&&es[1].kind==='happy'&&es[1].time===2,'ordered emotion cues');
 ok((emotionState(film,b,.9,'a').fear||0)>.9,'fear');ok((emotionState(film,b,2.7,'a').happy||0)>.9,'smile');ok(emotionState(film,b,.9,'b').neutral===1,'silent partner not assigned emotion');
 ok((emotionState(film,c,.1,'a').happy||0)>.8,'identity survives role reversal');
 ok(emotionState({beats:[b,{...c,environment:'street'}]},{...c,environment:'street'},.2,'a').neutral===1,'new environment reset');
 ok(emotionEvents({...b,text:'Она сказала: «Я испугалась».'}).length===0,'quoted emotion ignored');
 ok(emotionEvents({...b,text:'Женщина не испугалась.'}).length===0,'negation');
 ok(emotionEvents({...b,text:'Женщина испугалась, а мужчина улыбнулся.'}).length===1,'different subject');
 const zero={active:false,jaw:0,press:0,pucker:0,stretch:0,weights:{}};
 const out=blendFace(araFaceChannels,{},zero,1,{happy:1});ok(out.jawOpen===0&&out.mouthSmile>.3,'silent expressive listener');
 const speech={...zero,active:true,jaw:.4,press:.1};const s=blendFace(araFaceChannels,{},speech,0,{fear:.4,happy:.6});ok(s.jawOpen===.4&&s.mouthPress===.1,'preserve speech');
 for(let i=0;i<=120;i++){const t=emotionState(film,b,i/30,'a');ok(Object.values(t).every(v=>v>=0&&v<=1)&&Math.abs(Object.values(t).reduce((a,b)=>a+b,0)-1)<1e-8,'normalized weights');}
 return n;
}
console.log('PASS V43 '+tests()+' expression assertions; rendered acting NOT TESTED');
'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
