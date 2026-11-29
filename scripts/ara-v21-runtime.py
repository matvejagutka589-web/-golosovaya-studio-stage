"""Preview QA: restore Ara correctly and retain per-episode rendering evidence."""
from pathlib import Path
import hashlib
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V21 anchor mismatch: '+a[:120])
  s=s.replace(a,b,1)
 path.write_text(s)
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[
 ("ARA PILOT V20 · материалы и освещение · многосценовый фильм","ARA PILOT V21 · контроль экспорта · многосценовый фильм"),
 ("url.searchParams.set('v','20');","url.searchParams.set('v','21');"),
 ("if(job.state.chunks.length<job.state.count&&job.options.characterStyle==='asset3d'){","if(job.state.chunks.length<job.state.count&&job.options.plan?.araPilot===true){if(!(await ensureAra()))throw Error('Ara: не удалось восстановить 3D-движок');}else if(job.state.chunks.length<job.state.count&&job.options.characterStyle==='asset3d'){"),
 ("a.download='golosovaya-ara-v20-'","a.download=(exportEngine.options.plan?.araFilm?'golosovaya-ara-v21-film-':'golosovaya-ara-v21-')"),
 ("if(result.quality){$('qaReport').style.display='block';","""if(result.metrics?.araAudit){
   const audit=result.metrics.araAudit;const json=new Blob([JSON.stringify(audit,null,2)],{type:'application/json'});
   const reportLink=document.createElement('a');reportLink.href=URL.createObjectURL(json);reportLink.download='ara-v21-qa-'+Date.now()+'.json';reportLink.textContent='Скачать отчёт сцен (JSON)';reportLink.addEventListener('click',()=>setTimeout(()=>URL.revokeObjectURL(reportLink.href),60000),{once:true});$('result').append(reportLink);
   $('qaReport').style.display='block';$('qaReport').textContent+='\\nAra: '+audit.checked+'/'+audit.count+' кадров, '+audit.episodes.filter(e=>e.frames>0).length+' эпизодов; замечания камеры: '+audit.episodes.reduce((n,e)=>n+e.cameraWarnings,0)+'.';
  }
  if(result.quality){$('qaReport').style.display='block';""")
])
s=ui.read_text().replace('ara-pilot-20','ara-pilot-21').replace('golosovaya-ara-v20-','golosovaya-ara-v21-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-20','ara-pilot-21'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=20','araPilot=1&v=21'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("function exportWorld(options){",(root/'scripts/ara-v21-audit.js').read_text()+"\nfunction exportWorld(options){"),
 ("const spec={...exportSpec(duration,width,fps,diagnostic),fps}, {height,count,bitrate}=spec,startFrame=resume?validateResume(resume,spec):0;","""const spec={...exportSpec(duration,width,fps,diagnostic),fps}, {height,count,bitrate}=spec,startFrame=resume?validateResume(resume,spec):0;
 const auditFilm=engine.options?.plan?.araFilm||null;
 if(auditFilm&&resume&&(!resume.araAudit||resume.araAudit.checked!==startFrame))throw Error('Ara: контрольная точка не содержит доказательств эпизодов');
 const araAudit=auditFilm?createAraAudit(auditFilm,count,fps,resume?.araAudit||null):null;"""),
 ("onProgress(count,count);return result;}","if(araAudit)result.metrics.araAudit=araAudit.snapshot();onProgress(count,count);return result;}"),
 ("throw Error('Ara film frame time/episode mismatch');","throw Error('Ara film frame time/episode mismatch');if(araAudit)araAudit.record(i,engine._araPilotProof);"),
 ("chunks,quality:qualityReport()};validateResume(state,spec);","chunks,quality:qualityReport(),...(araAudit?{araAudit:araAudit.snapshot()}:{})};validateResume(state,spec);"),
 ("metrics:{...metrics,wallMs:","metrics:{...metrics,...(araAudit?{araAudit:araAudit.snapshot()}:{}),wallMs:"),
 ("version:34,checkpointVersion","version:35,checkpointVersion")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[("mode:'ara-pilot-v20'","mode:'ara-pilot-v21'")])
manifest=vendor/'PAYLOAD-SHA256.txt';rows=[];seen=False
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p=='runtime/studio-bridge.mjs':h=hashlib.sha256(bridge.read_bytes()).hexdigest();seen=True
 rows.append(h+'  payload/'+p)
if not seen:raise SystemExit('V21 bridge hash missing')
manifest.write_text('\n'.join(rows)+'\n')
print('PASS V21: Ara-specific recovery, separate film filename, per-episode frame proof report')
