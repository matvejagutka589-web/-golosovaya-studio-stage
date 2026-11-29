"""V39 recovery: restore V31 visual baseline; keep measured pointing, speech gate, planar continuity."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V39 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {improveGarmentClearance} from './garment-v34.mjs';\nimport {improveHumanSurface} from './surface-v35.mjs';\nimport {applyCineLight} from './light-v36.mjs';\n",""),
 ("const look=improveAraLook(T,r,scene,pilot);look.humanSurface=improveHumanSurface(T,pilot);look.cineLight=applyCineLight(T,r,scene,pilot,look);const garment=pilot.actors.map(a=>({actor:a.id,...improveGarmentClearance(T,a.root)}));","const look=improveAraLook(T,r,scene,pilot);const garment=null;"),
 ("mode:'ara-pilot-v37-continuity'","mode:'ara-pilot-v39-recovery'")
])
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[("applyAraActing(actors[i].root,frame,acting.speech,i===0?acting.emotion:'neutral',i,t,span);","applyAraActing(actors[i].root,frame,acting.speech,i===0?acting.emotion:'neutral',i);")])
cine=vendor/'runtime/cine-v22.mjs'
patch(cine,[
 ("import {interaction} from './continuity-v37.mjs';\n",""),
 ("if(i===0&&interaction(beat)&&!hands&&!travel&&(mode==='auto'||mode==='medium'))shot='wide';","")
])
physical=vendor/'runtime/physical-v30.mjs'
patch(physical,[("  if(beat?.dialogue||/собесед|(?:сказал[аи]?|ответил[аи]?|спросил[аи]?)\\s+(?:ему|ей)|друг\\s+друг[ауе]/i.test(text)){proof[1].gaze=yawHead(T,actors[1].root,worldPoint(T,actors[0].root,'Head'),fade*.5);}\n","")])
director=root/'web/video-editor/ara-director-v14.js'
patch(director,[
 (" function plan(text,duration,catalogs,director){"," function protectSpeech(text){\n const escapes=[':', '?','!','.', '…','—','–',';'];\n const code=c=>String.fromCharCode(0xe100+escapes.indexOf(c));\n let masked=String(text).replace(/[:]\\s*(?=[«“\"])/g,m=>m.replace(':',code(':')));\n masked=masked.replace(/«[^»]+»|“[^”]+”|\"[^\"]+\"/g,(q,offset,source)=>{\n  const protectedQuote=q.replace(/[:?!.…—–;]/g,code);\n  const next=source.slice(offset+q.length);\n  return protectedQuote+(/[?!…][»”\"]$/.test(q)&&/^\\s+[А-ЯЁA-Z]/.test(next)?'.':'');\n });\n return {masked,restore:s=>String(s).replace(/[\\uE100-\\uE107]/g,c=>escapes[c.charCodeAt(0)-0xe100])};\n}\n function explicitMovement(text){\n const s=String(text||'').replace(/«[^»]+»|“[^”]+”|\"[^\"]+\"/g,' ').toLowerCase();\n const rx=/(?:^|[^а-яё])((?:сделал[аи]?|делает)\\s+(?:(?:несколько|два|три|четыре|пять|один|пару|медленных|быстрых)\\s+){0,3}шаг[аов]*|шагнул[аи]?|направил(?:ся|ась|ись)|подош[её]л|подошла|подошли|пош[её]л|пошла|пошли|ш[её]л|шла|шли|ид[её]т|идут|идти|приблизил(?:ся|ась|ись)|отош[её]л|отошла|отступил[аи]?|побежал[аи]?|бежал[аи]?|убежал[аи]?)(?![а-яё])/giu;\n for(const m of s.matchAll(rx)){\n  const at=m.index+m[0].length-m[1].length,before=s.slice(Math.max(0,at-45),at);\n  if(/(?:^|[^а-яё])(?:не|хотел[аи]?|хочет|решил[аи]?|собирал(?:ся|ась|ись)|нужно|надо|должен|должна|может)\\s+(?:[а-яё]+\\s+){0,2}$/iu.test(before))continue;\n  if(m[1]==='идти')continue;\n  return /беж/.test(m[1])?'run':'walk';\n }\n return null;\n}\n function plan(text,duration,catalogs,director){"),
 ("const source=director.create(text,duration,{graphic:true,storyboard:'balanced'});","const protectedText=protectSpeech(text);const source=director.create(protectedText.masked,duration,{graphic:true,storyboard:'balanced'});"),
 ("text:s.semantic?.beatText||s.text,source:s","text:protectedText.restore(s.semantic?.beatText||s.text),source:s"),
 ("const roleHits=roleRules.map(([rx,id],priority)=>{const m=rx.exec(t);","const actionText=t.replace(/«[^»]+»|“[^”]+”|\"[^\"]+\"/g,' ');const roleHits=roleRules.map(([rx,id],priority)=>{const m=rx.exec(actionText);"),
 ("const pose=sem.pose||s.pose||'idle',dialogue=sem.dialogue||null;let motion=actionClips[pose];","const fallbackPose=sem.pose||s.pose||'idle';const pose=explicitMovement(t)||(['walk','run'].includes(fallbackPose)?'idle':fallbackPose),dialogue=sem.dialogue||null;let motion=actionClips[pose];")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V37 · непрерывность сцен","ARA CINE V39 · восстановление V31"),("url.searchParams.set('v','37');","url.searchParams.set('v','39');")])
s=ui.read_text().replace('ara-pilot-37','ara-pilot-39').replace('golosovaya-ara-v37-','golosovaya-ara-v39-').replace('ara-v37-qa-','ara-v39-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-37','ara-pilot-39').replace('ara-director-v14.js?v=25','ara-director-v14.js?v=39'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=37','araPilot=1&v=39'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:49,checkpointVersion","version:50,checkpointVersion"),
 ("resume.version!==37","resume.version!==39"),
 ("return {version:37,count,fps,checked,complete:","return {version:39,visualProfile:'v31-recovery',count,fps,checked,complete:")
])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/studio-bridge.mjs','runtime/pilot-runtime.mjs','runtime/cine-v22.mjs','runtime/physical-v30.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V39 runtime hash rows missing')
manifest.write_text('\n'.join(rows)+'\n')
for p in [bridge,runtime,cine,physical,director,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import assert from 'node:assert/strict';
import vm from 'node:vm';import {readFile} from 'node:fs/promises';
const ctx={window:{MotionEngine:{characterCount:32}}};
for(const p of ['web/video-editor/motion-director.js','web/video-editor/ara-director-v14.js'])vm.runInNewContext(await readFile(p,'utf8'),ctx);
const base='vendor/ara-pilot/pilot/',json=async p=>JSON.parse(await readFile(base+p,'utf8'));
const catalogs={cast:await json('cast/catalog.json'),motion:await json('motion-v12/catalog.json'),env:await json('environments-v13/catalog.json')};
const script="Мужчина задумался, стоя посреди квартиры. Затем мужчина кивнул и указал пальцем на дверь. Женщина удивилась. Мужчина сделал несколько шагов вперёд. Женщина посмотрела на него и спросила: «Ты уверен, что нам нужно туда идти?» Мужчина ответил: «Да, я должен узнать правду». Женщина испугалась, но спустя несколько секунд улыбнулась. Мужчина посмотрел на неё и направился к двери.";
const p=ctx.window.AraDirectorV14.plan(script,20.9,catalogs,ctx.window.MotionDirector);
const walk=p.beats.filter(b=>b.motions[0]==='quaternius_ual1_walk_loop');
assert.equal(walk.length,2);assert.ok(walk.every(b=>b.cast[0]==='athletic-man'&&b.camera==='wide'));
assert.ok(p.beats.some(b=>b.cast[0]==='businesswoman'&&/спросила:\s*«Ты уверен/.test(b.text)));
assert.ok(p.beats.some(b=>b.cast[0]==='athletic-man'&&/ответил:\s*«Да/.test(b.text)));
const negative=ctx.window.AraDirectorV14.plan('Мужчина задумался. Женщина спросила: «Ты пошёл?» Мужчина не пошёл.',12,catalogs,ctx.window.MotionDirector);
assert.ok(negative.beats.every(b=>!b.motions.some(m=>m==='quaternius_ual1_walk_loop')));
console.log('PASS V39 actual director and catalogs: two walk beats and correctly attributed quotations; no render claim');
'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
