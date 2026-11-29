"""V44: action-aware coverage and timed dialogue cuts; preserves camera collision checks and V40 visuals."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V44 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
cine=vendor/'runtime/cine-v22.mjs'
patch(cine,[
 ("import {frameCritique,poseCritique,handAction} from './critic-v29.mjs';","import {frameCritique,poseCritique,handAction} from './critic-v29.mjs';\nimport {speechWindow} from './acting-v25.mjs';\nimport {emotionEvents} from './performance-v43.mjs';"),
 ("export function makeCineShots(span,mode,beat){\n const count=Math.max(1,Math.min(12,Math.ceil(span/2.7)));\n const list=[];\n const travel=/walk|run|jog|sneak/i.test((beat?.motions||[]).join(' '));\n for(let i=0;i<count;i++){\n  let shot=mode==='auto'? (i===0?'wide':i%3===1?'medium':'portrait'):mode;\n  // Even explicit director-wide scenes need readable coverage after the establishing shot.\n  if(count>1&&mode==='wide'&&i>0)shot=i%2?'medium':'portrait';\n  const hands=handAction(beat);if(hands&&shot==='portrait')shot='medium';\n  const focus=beat?.dialogue&&i%3===2&&!hands?1:0;\n  list.push({index:i,start:i*span/count,end:(i+1)*span/count,shot,focus,hands,why:i===0?'establish location and action':travel?'follow active actor':focus?'show listener reaction':'emphasize acting and narration',move:travel?'track':i%2?'push':'hold'});\n }\n return list;\n}\n\n","export function makeCineShots(span,mode,beat){\n if(!Number.isFinite(span)||span<=0)return [];\n const text=String(beat?.text||'').replace(/«[^»]*»|“[^”]*”|\"[^\"]*\"/g,m=>' '.repeat(m.length));\n const travel=/walk|run|jog|sneak|march/i.test((beat?.motions||[]).join(' ')),hands=handAction({...beat,text});\n const raw=speechWindow(beat,span);\n const dialogue=raw&&Number.isFinite(raw.start)&&Number.isFinite(raw.end)&&raw.start>=0&&raw.end>raw.start&&raw.end<=span?raw:null;\n const emotion=emotionEvents({...beat,start:0,end:span});\n const index=Number.isInteger(beat?.index)?beat.index:0,side=index%2===0?1:-1,list=[];\n function push(end,shot,focus,why,move,h=false){\n  const start=list.at(-1)?.end||0;end=Math.min(span,end);\n  if(end-start<.00001)return;\n  list.push({index:list.length,start,end,shot,focus,hands:h,why,move,preferredAngle:side*(shot==='wide'?.28:shot==='medium'?.45:.55)});\n }\n if(travel){push(span,'wide',0,'follow locomotion','track');return list;}\n if(hands){push(span,'medium',0,'show complete gesture','hold',true);return list;}\n if(raw&&!dialogue){push(span,'medium',0,'speaker coverage fallback','hold');return list;}\n if(dialogue){\n  if(dialogue.start>=1.15&&dialogue.end-dialogue.start>=.65)push(dialogue.start,mode==='wide'?'wide':'medium',0,'prepare dialogue','hold');\n  const reaction=span-dialogue.end>=1.35&&dialogue.end-(list.at(-1)?.end||0)>=.8;\n  push(reaction?dialogue.end:span,'medium',0,'speaker coverage','hold');\n  if(reaction)push(span,'portrait',1,'listener after reply','hold');\n  return list;\n }\n if(emotion.length){const onset=emotion[0].time;if(onset>=1.25&&span-onset>=1.4)push(onset,'medium',0,'prepare reaction','hold');push(span,'portrait',0,'read emotional change','push');return list;}\n if(mode==='wide'||mode==='portrait'||mode==='medium'){push(span,mode,0,'requested coverage','hold');return list;}\n if(index===0&&span>=3.2){push(Math.min(1.8,span*.42),'wide',0,'establish setting','hold');push(span,'medium',0,'follow main actor','push');}\n else if(index===0)push(span,'wide',0,'establish setting','hold');\n else push(span,index%3===2?'portrait':'medium',0,'narrative coverage','hold');\n return list;\n}\n\n"),
 ("-Math.abs(angle)*7-criticCost;","-Math.abs(angle-(shot.preferredAngle||0))*12-criticCost;")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[("mode:'ara-pilot-v43-acting'","mode:'ara-pilot-v44-direction'")])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V43 · актёрская игра","ARA CINE V44 · режиссура и монтаж"),("url.searchParams.set('v','43');","url.searchParams.set('v','44');")])
s=ui.read_text().replace('ara-pilot-43','ara-pilot-44').replace('golosovaya-ara-v43-','golosovaya-ara-v44-').replace('ara-v43-qa-','ara-v44-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-43','ara-pilot-44'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=43','araPilot=1&v=44'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[("version:54,checkpointVersion","version:55,checkpointVersion"),("resume.version!==43","resume.version!==44"),("return {version:43,visualProfile:'v31-recovery',sync:","return {version:44,visualProfile:'v31-recovery',sync:")])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/studio-bridge.mjs','runtime/cine-v22.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V44 runtime hash rows missing')
manifest.write_text('\n'.join(rows)+'\n')
for p in [cine,bridge,ui,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import {makeCineShots,selectCineCandidate} from './vendor/ara-pilot/runtime/cine-v22.mjs';
import {chooseAraCamera} from './vendor/ara-pilot/runtime/camera-v17.mjs';
import {speechWindow} from './vendor/ara-pilot/runtime/acting-v25.mjs';
function checks(){
 let n=0;const ok=(x,l)=>{if(!x)throw Error(l);n++;};
 const base={index:1,text:'Мужчина идёт.',motions:['walk','idle']};
 const walk=makeCineShots(6,'wide',base);ok(walk.length===1&&walk[0].shot==='wide'&&walk[0].move==='track','travel coverage');
 const point=makeCineShots(4,'portrait',{...base,text:'Мужчина указал на дверь.',motions:['idle','idle']});ok(point.length===1&&point[0].shot==='medium'&&point[0].hands,'gesture coverage');
 const talk={...base,text:'Мужчина сказал: «Да, конечно».',motions:['idle','idle'],audioWords:[{start:0,end:.3},{start:.4,end:.8},{start:1.6,end:2},{start:2.2,end:3.1}]};
 const d=makeCineShots(5,'auto',talk),q=speechWindow(talk,5);
 ok(d.some(s=>s.focus===0&&s.start<=q.start&&s.end>=q.end),'whole quotation');
 ok(d.at(-1).focus===1&&d.at(-1).start>=q.end,'listener after quote');
 ok(makeCineShots(3.2,'auto',talk).every(s=>s.focus===0),'no short reaction');
 const fear=makeCineShots(5,'auto',{...base,motions:['idle','idle'],text:'Женщина испугалась, затем улыбнулась.'});
 ok(fear.at(-1).shot==='portrait','emotion portrait');
 const neg=makeCineShots(3,'auto',{...base,motions:['idle','idle'],text:'Мужчина сказал: «Я указал на дверь».'});ok(neg.every(s=>!s.hands),'quoted hand action');
 for(const duration of [.2,.7,1.5,2.7,4,6,15])for(const mode of ['auto','wide','portrait','medium'])for(const b of [base,talk,{...base,motions:['idle','idle'],text:'Женщина испугалась.'},{...base,motions:['idle','idle'],text:'Мужчина стоит.'}]){
  const s=makeCineShots(duration,mode,b);ok(s.length>0&&s.length<=3&&s[0].start===0&&s.at(-1).end===duration&&s.every((v,i)=>v.end>v.start&&(!i||v.start===s[i-1].end)),'continuous shots '+duration+' '+mode);
 }
 const people=[{head:[-.45,1.65,0],hip:[-.45,.9,0],foot:[-.45,0,0],front:[0,0,1],crown:[-.45,1.79,0],chin:[-.45,1.53,0],hands:[[-.7,1.2,0],[-.1,1.2,0]],chest:[-.45,1.3,0]},{head:[.45,1.65,0],hip:[.45,.9,0],foot:[.45,0,0],front:[0,0,1],crown:[.45,1.79,0],chin:[.45,1.53,0],hands:[[.2,1.2,0],[.7,1.2,0]],chest:[.45,1.3,0]}];
 for(const shot of [...walk,...point,...d,...fear]){
  const selected=selectCineCandidate(chooseAraCamera,[people,people,people,people,people],shot,9/16,null,[]);
  ok(selected&&selected.passed===5,'five pose camera search');
 }
 return n;
}
console.log('PASS V44 '+checks()+' shot and camera assertions; real render NOT TESTED');
'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
