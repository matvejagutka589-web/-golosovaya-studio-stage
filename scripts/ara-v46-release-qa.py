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
patch(ui,[("ARA CINE V45 · финальный визуальный тест","ARA CINE V46 · кандидат на запуск"),("url.searchParams.set('v','45');","url.searchParams.set('v','46');")])
s=ui.read_text().replace('ara-pilot-45','ara-pilot-46').replace('golosovaya-ara-v45-','golosovaya-ara-v46-').replace('ara-v45-qa-','ara-v46-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-45','ara-pilot-46'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=45','araPilot=1&v=46'))
for p in [ui,export]:subprocess.run(['node','--check',str(p)],check=True)
subprocess.run(['node','tests/ara-v46-acceptance.mjs'],check=True)
