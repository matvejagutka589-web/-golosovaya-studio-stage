"""V41: use decoded speech envelope and matching SRT cues to retime the same V40 visuals."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V41 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("mode:'ara-pilot-v40-destination'","mode:'ara-pilot-v41-sync'")
])
acting=vendor/'runtime/acting-v25.mjs'
patch(acting,[
 ("const start=span*(m.index+1)/t.length,end=span*(m.index+m[0].length-1)/t.length;","const wordCount=s=>(String(s).match(/[а-яёa-z0-9]+/giu)||[]).length;const first=wordCount(before),last=first+wordCount(m[1]||m[2]||m[3])-1;const a=beat?.audioWords?.[first],b=beat?.audioWords?.[last];const aligned=a&&b&&b.end>a.start;const start=aligned?a.start:span*(m.index+1)/t.length,end=aligned?b.end:span*(m.index+m[0].length-1)/t.length;"),
 ("const duration=span/events.length,index=Math.min(events.length-1,Math.floor(at/duration));","if(beat?.audioWords?.length&&events.length){const starts=events.map(e=>{const i=(text.slice(0,e.at).match(/[а-яёa-z0-9]+/giu)||[]).length;return Math.max(0,(beat.audioWords[i]?.start??0)-.20);});for(let j=events.length-1;j>=0;j--){const start=starts[j],end=j+1<events.length?starts[j+1]:span;if(at>=start&&at<end&&end-start>=.35)return {kind:events[j].kind,local:at-start,span:end-start};}return null;}\n const duration=span/events.length,index=Math.min(events.length-1,Math.floor(at/duration));")
])
director=root/'web/video-editor/ara-director-v14.js'
patch(director,[
 ("return {plan};"," function synchronize(film,envelope,captions){\n const words=s=>[...String(s||'').toLowerCase().replace(/ё/g,'е').matchAll(/[а-яa-z0-9]+/gu)].map(m=>m[0]);\n const weight=w=>Math.max(1,w.length*.40+(w.match(/[аеёиоуыэюяaeiou]/g)||[]).length);\n const duration=film.duration,beats=film.beats,groups=beats.map(b=>words(b.text)),all=groups.flat(),weights=all.map(weight);\n if(!all.length)return film;\n const total=weights.reduce((s,v)=>s+v,0);\n let timing=[],method='text-estimate',pauses=[];\n const cues=Array.isArray(captions)?captions:[];\n if(cues.length){\n  const tokens=cues.flatMap(c=>words(c.text));\n  if(tokens.join(' ')===all.join(' ')&&cues.every((c,i)=>Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.start>=0&&c.end>c.start&&c.end<=duration+.1&&(!i||c.start>=cues[i-1].end-.01))){\n   for(const c of cues){const ws=words(c.text),ww=ws.map(weight),sum=ww.reduce((s,v)=>s+v,0);let t=c.start;for(const w of ww){const e=Math.min(duration,t+(c.end-c.start)*w/sum);timing.push({start:t,end:e});t=e;}}\n   method='srt-cue-interpolated';\n  }\n }\n if(!timing.length&&Array.isArray(envelope)&&envelope.length>=duration*18&&envelope.length<=1300&&envelope.every(Number.isFinite)){\n  const hop=.05,N=Math.min(envelope.length,Math.ceil(duration/hop)),active=[],prefix=[0];\n  for(let i=0;i<N;i++){\n   const e=envelope[i],a=e>.085?1:e>.025?.45:.025;active.push(a);prefix.push(prefix.at(-1)+a);\n  }\n  if(prefix.at(-1)>N*.12){\n   const clock=q=>{const target=prefix.at(-1)*Math.max(0,Math.min(1,q));let lo=0,hi=N;while(lo<hi){const m=(lo+hi)>>1;if(prefix[m+1]<target)lo=m+1;else hi=m;}return Math.min(duration,(lo+Math.max(0,Math.min(1,(target-prefix[lo])/(active[lo]||1))))*hop);};\n   for(let i=0;i<N;){if(envelope[i]>.06){i++;continue;}let j=i+1;while(j<N&&envelope[j]<=.06)j++;if(j-i>=2&&i>0&&j<N)pauses.push({time:(i+j)*hop/2,span:(j-i)*hop});i=j;}\n   let sum=0;timing=weights.map(w=>{const start=clock(sum/total);sum+=w;return {start,end:clock(sum/total)};});method='audio-pause-estimate';\n  }\n }\n if(!timing.length)return {...film,sync:{method:'text-estimate',wordTiming:'unavailable',matchedPauses:0}};\n const minSpan=Math.min(.55,duration/beats.length*.6),bounds=[0];let offset=0,matched=0;\n for(let i=0;i<beats.length-1;i++){\n  offset+=groups[i].length;\n  const est=timing[offset]?.start??beats[i].end;\n  const lo=bounds.at(-1)+minSpan,hi=duration-minSpan*(beats.length-i-1);\n  let t=Math.max(lo,Math.min(hi,est));\n  if(method==='audio-pause-estimate'){\n   const nearest=pauses.filter(p=>p.time>=lo&&p.time<=hi&&Math.abs(p.time-est)<=.8).sort((a,b)=>(Math.abs(a.time-est)-Math.min(.2,a.span)*.5)-(Math.abs(b.time-est)-Math.min(.2,b.span)*.5))[0];\n   if(nearest){t=nearest.time;matched++;}\n  }\n  bounds.push(t);\n }\n bounds.push(duration);offset=0;\n const revised=beats.map((b,i)=>{\n  const start=bounds[i],end=bounds[i+1],old=b.end-b.start;\n  const audioWords=timing.slice(offset,offset+groups[i].length).map(w=>({start:Math.max(0,Math.min(end-start,w.start-start)),end:Math.max(0,Math.min(end-start,w.end-start))}));offset+=groups[i].length;\n  const shots=(b.shots||[]).map(s=>({...s,start:start+(s.start-b.start)/old*(end-start),end:start+(s.end-b.start)/old*(end-start)}));\n  return {...b,start,end,shots,audioWords};\n });\n return {...film,beats:revised,sync:{method,wordTiming:'estimated-within-cue-or-voiced-clock',matchedPauses:matched,detectedPauses:pauses.length}};\n}\n return {plan,synchronize};")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[
 ("storyboard=window.AraDirectorV14.plan(input,duration,{cast:catalog,motion,env},window.MotionDirector);","storyboard=window.AraDirectorV14.synchronize(window.AraDirectorV14.plan(input,duration,{cast:catalog,motion,env},window.MotionDirector),engine.options.voiceEnvelope,hasSrt?engine.options.captions:[]);"),
 ("storyboard.beats.length+' · планы рассчитаны, а не отрендерены.'","storyboard.beats.length+' · синхронизация: '+(storyboard.sync?.method==='srt-cue-interpolated'?'SRT':storyboard.sync?.method==='audio-pause-estimate'?'по паузам (приблизительно)':'по тексту (приблизительно)')"),
 ("try{window.StudioAsset3D.validateAraFilm(film,duration);}","try{film=window.AraDirectorV14.synchronize(film,engine.options.voiceEnvelope,hasSrt?engine.options.captions:[]);window.StudioAsset3D.validateAraFilm(film,duration);}"),
 ("ARA CINE V40 · движение к цели","ARA CINE V41 · синхронизация озвучки"),
 ("url.searchParams.set('v','40');","url.searchParams.set('v','41');")
])
s=ui.read_text().replace('ara-pilot-40','ara-pilot-41').replace('golosovaya-ara-v40-','golosovaya-ara-v41-').replace('ara-v40-qa-','ara-v41-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';s=html.read_text().replace('ara-pilot-40','ara-pilot-41').replace('ara-director-v14.js?v=39','ara-director-v14.js?v=41');html.write_text(s)
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=40','araPilot=1&v=41'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:51,checkpointVersion","version:52,checkpointVersion"),
 ("resume.version!==40","resume.version!==41"),
 ("return {version:40,visualProfile:'v31-recovery',count","return {version:41,visualProfile:'v31-recovery',sync:film.sync??null,count"),
 ("episode:i,environment:b.environment,","episode:i,start:b.start,end:b.end,environment:b.environment,")
])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/studio-bridge.mjs','runtime/acting-v25.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V41 runtime hashes missing')
manifest.write_text('\n'.join(rows)+'\n')
for p in [bridge,acting,director,ui,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import vm from 'node:vm';import {readFile} from 'node:fs/promises';
const ctx={window:{}};vm.runInNewContext(await readFile('web/video-editor/ara-director-v14.js','utf8'),ctx);
const synchronize=ctx.window.AraDirectorV14.synchronize;
function tests(){
 const film={duration:8,beats:[{start:0,end:4,text:'Он кивнул.',shots:[{start:0,end:4}]},{start:4,end:8,text:'Она сказала: «Привет».',shots:[{start:4,end:8}]}]};
 const e=Array.from({length:160},(_,i)=>i>=40&&i<48?0:.8);
 const a=synchronize(film,e,[]),b=synchronize(film,[],[{start:0,end:2,text:'Он кивнул.'},{start:2.2,end:8,text:'Она сказала: «Привет».'}]);
 const fail=x=>{if(!x)throw Error('V41 sync fixture')};
 fail(a.sync.method==='audio-pause-estimate'&&a.beats[0].end<4&&a.beats[1].start===a.beats[0].end);
 fail(b.sync.method==='srt-cue-interpolated'&&b.beats[1].start===2.2&&b.beats[1].audioWords.length===3);
 fail(b.beats[1].audioWords[2].start>0);
 fail(synchronize(film,[],[{start:0,end:8,text:'другой текст'}]).sync.method==='text-estimate');
 fail(synchronize(film,[],[]).beats[0].end===4);
 fail(a.beats.every(x=>x.end>x.start&&x.audioWords.every(w=>w.start>=0&&w.end<=x.end-x.start&&w.end>=w.start)));
 fail(JSON.stringify(a)===JSON.stringify(synchronize(a,e,[])));
 return 7;
}
console.log('PASS V41 '+tests()+' timing fixtures; approximate word times, no actual ASR');
'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
