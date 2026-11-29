"""Preview-only sequential scene renderer; existing voice mux retained."""
from pathlib import Path
import hashlib
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():print('Ara V15 requires V13');raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V15 anchor mismatch: '+a[:120])
  s=s.replace(a,b,1)
 path.write_text(s)
bridge=vendor/'runtime/studio-bridge.mjs'
bridge.write_bytes((root/'scripts/ara-v15-bridge.mjs').read_bytes())
timeline=vendor/'runtime/timeline-v15.mjs'
timeline.write_bytes((root/'scripts/ara-v15-timeline.mjs').read_bytes())
entry=root/'video-editor-src/motion-assets-entry.js'
patch(entry,[
 ('import {prepareAraPilot,araPilotReady,araPilotWorld,drawAraPilot}', 'import {prepareAraPilot,araPilotReady,araPilotWorld,drawAraPilot,prepareAraFilmFrame,validateAraFilm,araFilmBeat,araProofMatches}'),
 ('{version:15,prepareAraPilot,araPilotReady,araPilotWorld,drawAraPilot,','{version:15,prepareAraPilot,araPilotReady,araPilotWorld,drawAraPilot,prepareAraFilmFrame,validateAraFilm,araFilmBeat,araProofMatches,')
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[
 ("ARA PILOT V14 · Automatic Director · 65 персонажей · 113 движений · 15 локаций","ARA PILOT V15 · многосценовый фильм · 65 персонажей · 113 движений · 15 локаций"),
 ("Подбор по русскому сценарию. Сейчас можно загрузить одну сцену; весь многосценовый фильм — следующий этап. Выберите сцену до загрузки озвучки.","Подбор по русскому сценарию. Для фильма сначала загрузи озвучку, затем составь план. Экспорт последовательно сменит эпизоды; кнопка Смотреть по-прежнему показывает выбранную вручную сцену."),
 ("result.append(apply);","""result.append(apply);
   const filmButton=document.createElement('button');filmButton.type='button';filmButton.textContent='Экспорт всего фильма (WebM)';filmButton.onclick=async()=>{
    if(recording||offlineBusy||converterBusy||voiceLoadPending)return;
    if(!voiceFile){setStatus('Сначала загрузи настоящую озвучку и пересчитай план.');return;}
    if($('script').value.trim()!==storyboard.text||Math.abs(duration-storyboard.duration)>.001){setStatus('Текст или длительность изменились — пересчитай план.');return;}
    filmButton.disabled=true;try{await exportOffline(false,null,null,JSON.parse(JSON.stringify(storyboard)));}finally{filmButton.disabled=false;}
   };result.append(filmButton);"""),
 ("async function exportOffline(autoMP4=false,expected=null,recovery=null){","async function exportOffline(autoMP4=false,expected=null,recovery=null,film=null){"),
 ("stop();if(!recovery)updateDirector();","""stop();if(!recovery)updateDirector();
 if(film){if(!araDedicated||!voiceSnapshot||$('script').value.trim()!==film.text||Math.abs(duration-film.duration)>.001){setStatus('Ara: сценарий или озвучка изменились. Пересчитай фильм.');return false;}try{window.StudioAsset3D.validateAraFilm(film,duration);}catch(e){setStatus(String(e.message||e));return false;}}"""),
 ("const report=recovery?{ok:true}:runPreflight();","const report=recovery||film?{ok:true}:runPreflight();"),
 ("const options=recovery?recovery.options:JSON.parse(JSON.stringify(engine.options));","const options=recovery?recovery.options:JSON.parse(JSON.stringify(engine.options));if(film)options.plan.araFilm=film;"),
 ("'golosovaya-ara-pilot-v14-'+araCast.join('_')","'golosovaya-ara-pilot-v15-'+araCast.join('_')"),
 ("url.searchParams.set('v','14');","url.searchParams.set('v','15');"),
 ("ara-v14-next-script","ara-v15-next-script") if False else ("sessionStorage.setItem('ara-v14-next-script'","sessionStorage.setItem('ara-v15-next-script'"),
 ("sessionStorage.getItem('ara-v14-next-script');sessionStorage.removeItem('ara-v14-next-script');","sessionStorage.getItem('ara-v15-next-script');sessionStorage.removeItem('ara-v15-next-script');")
])
# Manual preview is restored by the exporter before the existing UI finally renders.
s=ui.read_text().replace('ara-pilot-14','ara-pilot-15').replace('golosovaya-ara-v14-','golosovaya-ara-v15-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-14','ara-pilot-15').replace('motion-offline-export.js?v=humanv2-export-2','motion-offline-export.js?v=ara-pilot-15'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=14','araPilot=1&v=15'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("if(engine.options.plan?.araPilot===true){const p=engine._araPilotProof;","if(engine.options.plan?.araPilot===true){const p=engine._araPilotProof,film=engine.options.plan.araFilm;if(film){const api=window.StudioAsset3D;if(!p||!api.araProofMatches(p,api.araFilmBeat(film,p.time),p.time))throw Error('Ara film frame proof missing');return expected;}"),
 ("const original={width:engine.canvas.width,height:engine.canvas.height,offlineExport:engine.options?.offlineExport},","const film=engine.options.plan?.araFilm||null;const original={width:engine.canvas.width,height:engine.canvas.height,offlineExport:engine.options?.offlineExport},"),
 ("if(engine.options)engine.options.offlineExport=true;const world=exportWorld(engine.options),","if(engine.options)engine.options.offlineExport=true;if(film){window.StudioAsset3D.validateAraFilm(film,duration);await window.StudioAsset3D.prepareAraFilmFrame(film,startFrame/fps);}const world=exportWorld(engine.options),"),
 ("const drawStart=performance.now();engine.draw(i/fps);assertRenderer(engine);","""if(film){await window.StudioAsset3D.prepareAraFilmFrame(film,i/fps);check();}
   const drawStart=performance.now();engine.draw(i/fps);assertRenderer(engine);if(film&&!window.StudioAsset3D.araProofMatches(engine._araPilotProof,window.StudioAsset3D.araFilmBeat(film,i/fps),i/fps))throw Error('Ara film frame time/episode mismatch');"""),
 ("if(engine.options?.characterStyle==='asset3d'){try{exportWorld(engine.options)?.releaseExportBuffers?.(original.width,original.height);}","if(film){try{await window.StudioAsset3D.prepareAraPilot();}catch(e){console.warn('Ara manual preview restoration:',e);}}if(engine.options?.characterStyle==='asset3d'){try{exportWorld(engine.options)?.releaseExportBuffers?.(original.width,original.height);}"),
 ("version:33,checkpointVersion","version:34,checkpointVersion")
])
manifest=vendor/'PAYLOAD-SHA256.txt';rows=[];seen=False
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p=='runtime/studio-bridge.mjs':h=hashlib.sha256(bridge.read_bytes()).hexdigest();seen=True
 rows.append(h+'  payload/'+p)
if not seen:raise SystemExit('V15 bridge hash missing')
rows.append(hashlib.sha256(timeline.read_bytes()).hexdigest()+'  payload/runtime/timeline-v15.mjs')
manifest.write_text('\n'.join(rows)+'\n')
print('PASS V15 installer: sequential scene selection and proof, continuous existing audio mux')
