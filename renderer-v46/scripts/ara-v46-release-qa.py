"""V46 release-candidate QA only. Keep V45 renderer unchanged."""
from pathlib import Path
import subprocess
root=Path.cwd()
if not (root/'vendor/ara-pilot/pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V46 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:56,checkpointVersion","version:57,checkpointVersion"),
 ("resume.version!==45","resume.version!==46"),
 ("return {version:45,visualProfile:","return {version:46,visualProfile:"),
 ("travelMovedFrames:0,visual45:null}","travelMovedFrames:0,visual45:null,speakingFrames:0,activeMouthFrames:0}"),
 ("b.travelMovedFrames=a.travelMovedFrames;","b.travelMovedFrames=a.travelMovedFrames;if(![a.speakingFrames,a.activeMouthFrames].every(v=>Number.isInteger(v)&&v>=0&&v<=n)||a.activeMouthFrames>a.speakingFrames||a.speakingFrames>a.speechCheckedFrames)throw Error('Ara active speech proof invalid');b.speakingFrames=a.speakingFrames;b.activeMouthFrames=a.activeMouthFrames;"),
 ("if(p.speechProof.some(v=>v.violation))b.silentMouthViolationFrames++;","if(p.speechProof.some(v=>v.violation))b.silentMouthViolationFrames++;if(p.speaker!==null){b.speakingFrames++;if(p.speechProof[p.speaker].peak>.025)b.activeMouthFrames++;}")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V45 · финальный визуальный тест","ARA CINE V46 · исправление камеры 2"),("url.searchParams.set('v','45');","url.searchParams.set('v','46');")])
s=ui.read_text().replace('ara-pilot-45','ara-pilot-46-camera2').replace('golosovaya-ara-v45-','golosovaya-ara-v46-').replace('ara-v45-qa-','ara-v46-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-45','ara-pilot-46-camera2'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=45','araPilot=1&v=46'))
for p in [ui,export]:subprocess.run(['node','--check',str(p)],check=True)
subprocess.run(['node','tests/ara-v46-acceptance.mjs'],check=True)

# Same export/checkpoint versions: ordinary camera decisions are unchanged.
test=r'''import {chooseAraCamera as choose} from './vendor/ara-pilot/runtime/camera-v17.mjs';
const actor=(x,z)=>({head:[x,1.65,z],hip:[x,.9,z],foot:[x,0,z],front:[0,0,1]});
const tight={min:[-.8,0,-.8],max:[.8,2.7,.8]},corner=[actor(0,.57),actor(-.35,0)];
let n=0;const ok=(v,l)=>{if(!v)throw Error(l);n++;};
ok(choose(corner,'medium',0,9/16,tight,[],{allowEmpty:true})===null,'ordinary arc has no placement');
const result=choose(corner,'medium',0,9/16,tight,[]);
ok(result.cameraRescue==='expanded-search','rescue used');
ok(result.position.every((v,i)=>v>=tight.min[i]+.16&&v<=tight.max[i]-.16),'inside room');
ok(result.position.every(Number.isFinite)&&result.target.every(Number.isFinite),'finite camera');
ok(JSON.stringify(result)===JSON.stringify(choose(corner,'medium',0,9/16,tight,[])),'deterministic');
const prop={min:[-.2,.6,-.6],max:[.2,2,.15]},obs=choose(corner,'medium',0,9/16,tight,[prop]);
ok(!obs.position.every((v,i)=>v>=prop.min[i]&&v<=prop.max[i]),'outside furniture');
const tiny={min:[0,0,0],max:[.2,.2,.2]};let failed=false;
try{choose(corner,'medium',0,9/16,tiny,[])}catch(e){failed=/no safe camera after expanded search/.test(e.message);}
ok(failed,'truly impossible scene still rejected');
console.log('PASS V46 camera recovery '+n+' synthetic checks; real scene NOT TESTED');
'''
subprocess.run(['node','--input-type=module','-e',test],check=True)

subprocess.run(['node','tests/ara-v46-outdoor-camera.mjs'],check=True)
