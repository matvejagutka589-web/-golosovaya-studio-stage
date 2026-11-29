"""V42: import validated actual word timestamps; retain V41 approximate fallback. Preview only."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V42 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[("mode:'ara-pilot-v41-sync'","mode:'ara-pilot-v42-word-timing'")])
director=root/'web/video-editor/ara-director-v14.js'
patch(director,[
 ("function synchronize(film,envelope,captions){","function estimateSynchronization(film,envelope,captions){"),
 ("return {plan,synchronize};","function wordTokens(s){return String(s||'').toLowerCase().replace(/ё/g,'е').match(/[а-яa-z0-9]+/gu)||[];}\nfunction importWordCues(input){\n const data=JSON.parse(input),rows=Array.isArray(data)?data:data?.words;\n if(!Array.isArray(rows)||!rows.length||rows.length>1000)throw Error('JSON: ожидается массив words (до 1000 слов).');\n let end=0;\n return rows.map((w,i)=>{\n  const text=w?.word??w?.text;\n  if(typeof text!=='string'||text.length>100||wordTokens(text).length!==1||!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<end-.001||w.start<0||w.end<=w.start||w.end>60.1)throw Error('JSON: неверный таймкод слова '+(i+1));\n  end=w.end;return {start:w.start,end:w.end,text,wordTiming:true};\n });\n}\nfunction synchronize(film,envelope,captions){\n const cues=Array.isArray(captions)?captions:[],explicit=cues.some(c=>c.wordTiming===true),single=cues.length>0&&cues.every(c=>wordTokens(c.text).length===1);\n if(!explicit&&!single)return estimateSynchronization(film,envelope,captions);\n const groups=film.beats.map(b=>wordTokens(b.text)),all=groups.flat(),expected=wordTokens(film.text);\n const reject=reason=>{\n  if(explicit)throw Error('Таймкоды слов не применены: '+reason);\n  const out=estimateSynchronization(film,envelope,captions);return {...out,sync:{...out.sync,wordImportRejected:reason}};\n };\n if(!single||!all.length||all.join(' ')!==expected.join(' ')||cues.map(c=>wordTokens(c.text)[0]).join(' ')!==all.join(' '))return reject('текст не совпадает со сценарием');\n const duration=film.duration;\n if(!cues.every((c,i)=>Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.start>=0&&c.end>c.start&&c.end<=duration+.001&&(!i||c.start>=cues[i-1].end-.001)))return reject('границы времени неверны');\n let offset=0;\n const bounds=[0];\n for(let i=0;i<groups.length-1;i++){offset+=groups[i].length;bounds.push(cues[offset].start);}\n bounds.push(duration);\n if(bounds.some((t,i)=>i&&t-bounds[i-1]<.15))return reject('эпизод короче 150 мс');\n offset=0;\n const beats=film.beats.map((b,i)=>{\n  const start=bounds[i],end=bounds[i+1],span=b.end-b.start;\n  const audioWords=cues.slice(offset,offset+groups[i].length).map(w=>({start:Math.max(0,w.start-start),end:Math.min(end-start,w.end-start)}));offset+=groups[i].length;\n  const shots=(b.shots||[]).map(s=>({...s,start:start+(s.start-b.start)/span*(end-start),end:start+(s.end-b.start)/span*(end-start)}));\n  return {...b,start,end,shots,audioWords};\n });\n return {...film,beats,sync:{method:'imported-word-timestamps',wordTiming:'provided-not-acoustically-verified',words:cues.length,matchedPauses:0}};\n}\n return {plan,synchronize,importWordCues};")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[
 ("return c.slice(0,100);","return c.slice(0,1000);"),
 ("trim().slice(0,84);if(s!==null","trim().slice(0,500);if(s!==null"),
 ("const lines=readSrt(await f.text());if(!lines.length)","let lines;try{const raw=await f.text();lines=/\\.json$/i.test(f.name)?window.AraDirectorV14.importWordCues(raw):readSrt(raw);}catch(e){setStatus(String(e.message||e));return;}if(!lines.length)"),
 ("voiceFile=file;setDuration(","if(araDedicated){hasSrt=false;engine.setOptions({captions:[]});$('srt').value='';}voiceFile=file;setDuration("),
 ("text:String(c.text||'').slice(0,500)}","text:String(c.text||'').slice(0,500),wordTiming:c.wordTiming===true}"),
 ("storyboard.sync?.method==='srt-cue-interpolated'?'SRT'","storyboard.sync?.method==='imported-word-timestamps'?'таймкоды слов':storyboard.sync?.method==='srt-cue-interpolated'?'SRT'"),
 ("ARA CINE V41 · синхронизация озвучки","ARA CINE V42 · таймкоды слов"),
 ("url.searchParams.set('v','41');","url.searchParams.set('v','42');")
])
s=ui.read_text().replace('ara-pilot-41','ara-pilot-42').replace('golosovaya-ara-v41-','golosovaya-ara-v42-').replace('ara-v41-qa-','ara-v42-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html'
patch(html,[("Загрузить точные субтитры · SRT","Таймкоды · SRT / JSON слов"),('accept=".srt,text/plain"','accept=".srt,.json,text/plain,application/json"')])
s=html.read_text().replace('ara-pilot-41','ara-pilot-42').replace('ara-director-v14.js?v=41','ara-director-v14.js?v=42');html.write_text(s)
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=41','araPilot=1&v=42'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[("version:52,checkpointVersion","version:53,checkpointVersion"),("resume.version!==41","resume.version!==42"),("return {version:41,visualProfile:'v31-recovery',sync:","return {version:42,visualProfile:'v31-recovery',sync:")])
manifest=vendor/'PAYLOAD-SHA256.txt';rows=[];seen=False
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p=='runtime/studio-bridge.mjs':h=hashlib.sha256(bridge.read_bytes()).hexdigest();seen=True
 rows.append(h+'  payload/'+p)
if not seen:raise SystemExit('V42 bridge hash missing')
manifest.write_text('\n'.join(rows)+'\n')
for p in [bridge,director,ui,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import vm from 'node:vm';import {readFile} from 'node:fs/promises';
const ctx={window:{}};vm.runInNewContext(await readFile('web/video-editor/ara-director-v14.js','utf8'),ctx);
const {synchronize,importWordCues}=ctx.window.AraDirectorV14;
function tests(){
 let n=0;const ok=x=>{if(!x)throw Error('V42 fixture '+n);n++;};
 const film={text:'Он кивнул. Она сказала: «Да».',duration:8,beats:[{text:'Он кивнул.',start:0,end:4,shots:[{start:0,end:4}]},{text:'Она сказала: «Да».',start:4,end:8,shots:[{start:4,end:8}]}]};
 const words=['Он','кивнул','Она','сказала','Да'].map((word,i)=>({word,start:[.1,.5,1.7,2.4,3.8][i],end:[.3,1.2,2,3,4.5][i]}));
 const cues=importWordCues(JSON.stringify({words})),p=synchronize(film,[],cues);
 ok(p.sync.method==='imported-word-timestamps');ok(p.beats[0].end===1.7&&p.beats[1].start===1.7);ok(Math.abs(p.beats[1].audioWords[2].start-2.1)<1e-9);ok(Math.abs(p.beats[1].audioWords[2].end-2.8)<1e-9);
 ok(p.beats[0].shots[0].end===1.7);ok(JSON.stringify(p)===JSON.stringify(synchronize(p,[],cues)));
 ok(synchronize(film,[],cues.map(({wordTiming,...c})=>c)).sync.method==='imported-word-timestamps');
 for(const rows of [words.slice(1),words.map((w,i)=>i===2?{...w,word:'Он'}:w),words.map((w,i)=>i===1?{...w,start:.2}:w),words.map((w,i)=>i===4?{...w,end:9}:w)]){
  let failed=false;try{synchronize(film,[],importWordCues(JSON.stringify({words:rows})));}catch{failed=true;}ok(failed);
 }
 ok(synchronize(film,[],[{start:0,end:8,text:film.text}]).sync.method==='srt-cue-interpolated');
 return n;
}
console.log('PASS V42 '+tests()+' imported word-timestamp fixtures; no ASR claim');
'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
