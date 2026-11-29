"""V31: audit actual mouth morphs, validate export checkpoint counters; no new rendering effects."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V31 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/speech-proof-v31.mjs'
module.write_text(r'''export function inspectSpeech(actors,speaker){
 return actors.map((a,index)=>{
  let channels=0,peak=0,invalid=0;
  a.root.traverse(o=>{
   if(!o.morphTargetDictionary||!o.morphTargetInfluences)return;
   for(const [name,i] of Object.entries(o.morphTargetDictionary)){
    if(name!=='jawOpen'&&!name.startsWith('viseme_'))continue;
    channels++;const v=o.morphTargetInfluences[i];
    if(!Number.isFinite(v)||v<0||v>1)invalid++;else peak=Math.max(peak,v);
   }
  });
  const silent=index!==speaker;
  return {actor:a.id,channels,peak,invalid,silent,violation:silent&&peak>.025};
 });
}
''')
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {createPhysicalV30} from './physical-v30.mjs';","import {createPhysicalV30} from './physical-v30.mjs';\nimport {inspectSpeech} from './speech-proof-v31.mjs';"),
 ("physical,critic,post,triangles:post.triangles};","speechProof:inspectSpeech(pilot.actors,voice.speaker),physical,critic,post,triangles:post.triangles};"),
 ("mode:'ara-pilot-v30-physical'","mode:'ara-pilot-v31-qa'")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V30 · физика движений и взгляд","ARA CINE V31 · контроль качества"),("url.searchParams.set('v','30');","url.searchParams.set('v','31');")])
s=ui.read_text().replace('ara-pilot-30','ara-pilot-31').replace('golosovaya-ara-v30-','golosovaya-ara-v31-').replace('ara-v30-qa-','ara-v31-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-30','ara-pilot-31'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=30','araPilot=1&v=31'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:42,checkpointVersion","version:43,checkpointVersion"),
 ("function createAraAudit(film,count,fps,resume=null){",r'''function validateSpeechProof(p,cast,speaker){
 return Array.isArray(p)&&p.length===cast.length&&(speaker===null||Number.isInteger(speaker)&&speaker>=0&&speaker<cast.length)&&p.every((v,i)=>v.actor===cast[i]&&Number.isInteger(v.channels)&&v.channels>=0&&Number.isInteger(v.invalid)&&v.invalid>=0&&v.invalid<=v.channels&&Number.isFinite(v.peak)&&v.peak>=0&&v.peak<=1&&v.silent===(i!==speaker)&&v.violation===(v.silent&&v.peak>.025));
}
function createAraAudit(film,count,fps,resume=null){'''),
 ("pointMissingFrames:0}","pointMissingFrames:0,speechCheckedFrames:0,silentMouthViolationFrames:0,speechUnavailableFrames:0}"),
 ("resume.version!==30","resume.version!==31"),
 ("a.gazeFrames,a.pointMissingFrames","a.gazeFrames,a.pointMissingFrames,a.speechCheckedFrames,a.silentMouthViolationFrames,a.speechUnavailableFrames"),
 ("'gazeFrames','pointMissingFrames']","'gazeFrames','pointMissingFrames','speechCheckedFrames','silentMouthViolationFrames','speechUnavailableFrames']"),
 ("b.frames=n;b.cameraWarnings","if(a.postFrames+a.postFallbackFrames!==n||a.criticWarningFrames>a.criticFrames||a.poseWarningFrames>a.criticFrames||a.pixelWarningSamples>a.pixelSamples||a.contactWarningFrames>a.physicalFrames||a.gazeFrames>a.physicalFrames||a.pointMissingFrames>a.physicalFrames||a.speechCheckedFrames+a.speechUnavailableFrames!==n||a.silentMouthViolationFrames>a.speechCheckedFrames)throw Error('Ara audit inconsistent checkpoint counters');\n   b.frames=n;b.cameraWarnings"),
 ("b.frames++;checked++;","b.frames++;checked++;if(validateSpeechProof(p.speechProof,b.cast,p.speaker)&&p.speechProof.every(v=>v.channels>0&&v.invalid===0)){b.speechCheckedFrames++;if(p.speechProof.some(v=>v.violation))b.silentMouthViolationFrames++;}else b.speechUnavailableFrames++;"),
 ("return {version:30,count,fps,checked,complete:","return {version:31,count,fps,checked,complete:")
])
manifest=vendor/'PAYLOAD-SHA256.txt';rows=[];seen=False
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p=='runtime/studio-bridge.mjs':h=hashlib.sha256(bridge.read_bytes()).hexdigest();seen=True
 rows.append(h+'  payload/'+p)
if not seen:raise SystemExit('Cine V31 bridge hash missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/speech-proof-v31.mjs')
manifest.write_text('\n'.join(rows)+'\n')
for p in [module,bridge,export]:subprocess.run(['node','--check',str(p)],check=True)
print('PASS V31 source syntax; physical Android NOT TESTED')
