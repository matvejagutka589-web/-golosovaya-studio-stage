"""V42.2: honor per-word timing in articulation. No graphics or provider changes."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V42.2 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
acting=vendor/'runtime/acting-v25.mjs'
patch(acting,[
 ("export function actingVoice(beat,at,span,e){","function timedQuoteCues(beat,w,span){\n const text=String(beat?.text||''),matches=[...text.matchAll(/«([^»]+)»|“([^”]+)”|\"([^\"]+)\"/g)];\n const tokens=s=>String(s).match(/[а-яёa-z0-9]+/giu)||[];\n if(!w||matches.length!==1||!Array.isArray(beat?.audioWords))return null;\n const m=matches[0],words=tokens(w.text),first=tokens(text.slice(0,m.index)).length;\n const times=beat.audioWords.slice(first,first+words.length);\n if(!words.length||times.length!==words.length||!times.every((x,i)=>Number.isFinite(x?.start)&&Number.isFinite(x?.end)&&x.start>=0&&x.end>x.start&&x.end<=span+.0001&&(!i||x.start>=times[i-1].end-.001)))return null;\n return words.map((text,i)=>({text,start:times[i].start,end:times[i].end}));\n}\nexport function actingVoice(beat,at,span,e){"),
 ("const speech=w&&at>=w.start&&at<w.end?sampleAraVisemes(buildAraVisemeTimeline([w],span),at,e):sampleAraVisemes([],0,0);","const cues=timedQuoteCues(beat,w,span);\n const active=!!w&&(cues?cues.some(c=>at>=c.start&&at<c.end):at>=w.start&&at<w.end);\n const speech=active?sampleAraVisemes(buildAraVisemeTimeline(cues||[w],span),at,e):sampleAraVisemes([],0,0);")
])
# Never promote time-altered or mastered audio to provider-word accuracy just because lengths match.
studio=root/'web/studio.js'
patch(studio,[
 ("if(raw.timing&&audio.rate===raw.rate&&audio.samples.length===raw.samples.length){audio={...audio,timing:raw.timing};}","if(raw.timing&&audio.rate===raw.rate&&audio.samples.length===raw.samples.length){const timing=audio===raw?raw.timing:collectTrackTiming(active,raw.rate,fragmentGap,true);audio={...audio,timing};}")
])
# Optional phrase-only collection for processed audio.
timing=root/'web/video-editor/word-timing.mjs'
patch(timing,[
 ("export function collectTrackTiming(take,rate,gap){","export function collectTrackTiming(take,rate,gap,phraseOnly=false){"),
 ("let offset=0,allWords=[],allPhrases=[],wordOK=true,phraseOK=true;","let offset=0,allWords=[],allPhrases=[],wordOK=!phraseOnly,phraseOK=true;")
])
manifest=vendor/'PAYLOAD-SHA256.txt';rows=[];seen=False
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p=='runtime/acting-v25.mjs':h=hashlib.sha256(acting.read_bytes()).hexdigest();seen=True
 rows.append(h+'  payload/'+p)
if not seen:raise SystemExit('V42.2 acting hash missing')
manifest.write_text('\n'.join(rows)+'\n')
for p in [acting,studio,timing]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import {actingVoice,speechWindow,timedQuoteCues} from './vendor/ara-pilot/runtime/acting-v25.mjs';
function checks(){
 let n=0;const ok=(v,label)=>{if(!v)throw Error(label);n++;};
 const b={text:'Мужчина сказал: «Мама, папа».',audioWords:[{start:0,end:.5},{start:.6,end:1},{start:1.4,end:1.8},{start:2.3,end:3.2}]};
 ok(actingVoice(b,.8,4,1).speaker===null,'narration');
 ok(actingVoice(b,1.5,4,1).speaker===0,'first quoted word');
 ok(actingVoice(b,2.0,4,1).speaker===null,'pause between words');
 ok(actingVoice(b,2.5,4,1).speaker===0,'second word');
 ok(actingVoice(b,3.3,4,1).speaker===null,'post quote');
 ok(actingVoice(b,2.5,4,0).speaker===null,'silent audio');
 ok(actingVoice({...b,text:'Мужчина подумал.'},1.5,4,1).speaker===null,'no quote');
 ok(actingVoice({...b,audioWords:undefined},2.5,4,1).speaker===0,'old fallback');
 const c=timedQuoteCues(b,speechWindow(b,4),4);
 ok(c.length===2&&c[0].text==='Мама'&&c[1].start===2.3,'exact boundaries');
 ok(timedQuoteCues({...b,audioWords:[...b.audioWords.slice(0,3),{start:1.6,end:2.1}]},speechWindow(b,4),4)===null,'invalid overlap');
 return n;
}
console.log('PASS V42.2 '+checks()+' timed quote checks');
'''
# Expose the pure helper to the build test without changing its behavior.
s=acting.read_text();acting.write_text(s.replace('function timedQuoteCues(','export function timedQuoteCues(',1))
# Rehash after helper export.
manifest.write_text(manifest.read_text().replace(next(l.split('  ',1)[0] for l in manifest.read_text().splitlines() if l.endswith('  payload/runtime/acting-v25.mjs')),hashlib.sha256(acting.read_bytes()).hexdigest(),1))
subprocess.run(['node','--input-type=module','-e',test],check=True)
