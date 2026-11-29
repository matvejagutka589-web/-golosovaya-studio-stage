"""Preview-only V5: preserve V4 calibration, refine acting and add deterministic voice export."""
from pathlib import Path
import hashlib
root=Path.cwd()
vendor=root/'vendor/ara-pilot'
def patch(path,pairs):
    s=path.read_text()
    for a,b in pairs:
        if s.count(a)!=1:raise SystemExit('V5 anchor mismatch: '+a[:100])
        s=s.replace(a,b,1)
    path.write_text(s)
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[
 ("emotion='neutral',cues=[]","emotion='neutral',intensity=.7,cues=[]"),
 ("initialEmotion:emotion,intensity:.7","initialEmotion:emotion,intensity"),
 ("speechEnd:durationSeconds,emotion:'joy'","speechEnd:durationSeconds,emotion:'smile',intensity:.45"),
 ("actors[0].sample(t<durationSeconds?'Talk':'Idle',t<durationSeconds?t:t-durationSeconds,t>=durationSeconds?{from:'Talk',time:t,weight:(t-durationSeconds)/.25}:null);",
  "const speech=t<durationSeconds;const weight=.52+.19*Math.sin(t*1.8)**2;actors[0].sample(speech?'Talk':'Idle',speech?t:t-durationSeconds,speech?{from:'Idle',time:t,weight}:{from:'Talk',time:t,weight:Math.min(1,(t-durationSeconds)/.4)});"),
 ("actors[1].sample(t<3?'Idle':'Nod',t<3?t:t-3,t>=3?{from:'Idle',time:t,weight:(t-3)/.25}:null);",
  "actors[1].sample(t<3.5?'Idle':'Nod',t<3.5?t:t-3.5,t>=3.5?{from:'Idle',time:t,weight:Math.min(.72,(t-3.5)/.35)}:null);"),
 ("m.castShadow=true;m.receiveShadow=true;}});scene.add(root);",
  "m.castShadow=true;m.receiveShadow=true;for(const mat of Array.isArray(m.material)?m.material:[m.material]){if(!mat?.isMeshStandardMaterial)continue;if(mat.name==='Hair'){mat.roughness=.88;mat.envMapIntensity=.28;}else if(mat.name==='Eyes'){mat.roughness=.23;mat.envMapIntensity=.32;}else if(mat.name==='Skin'){mat.envMapIntensity=.42;}}}});scene.add(root);")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("camera.fov=39;camera.position.set(-.7,1.42,2.75);camera.lookAt(-.55,1.24,.2);","camera.fov=36;camera.position.set(-.80,1.52,2.05-.08*(t-2.65));camera.lookAt(-.55,1.43,.2);"),
 ("camera.fov=39;camera.position.set(.7,1.45,2.75);camera.lookAt(.55,1.27,.2);","camera.fov=36;camera.position.set(.80,1.51,2.06-.07*(t-4.4));camera.lookAt(.55,1.43,.2);"),
 ("mode:'ara-pilot-v4'","mode:'ara-pilot-v5'")
])
manifest=vendor/'PAYLOAD-SHA256.txt'
changed={'runtime/pilot-runtime.mjs','runtime/studio-bridge.mjs'}
rows=[];seen=set()
for line in manifest.read_text().splitlines():
    h,p=line.split('  payload/',1)
    if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
    rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V5 missing hash rows')
manifest.write_text('\n'.join(rows)+'\n')
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("function exportWorld(options){",(root/'scripts/ara-v5-audio.js').read_text()+"\nfunction exportWorld(options){"),
 ("if(startFrame===count){const result=recoverComplete(resume,spec);onProgress(count,count);return result;}",
  "const withAraVoice=engine.options?.plan?.araPilot===true&&engine.options?.plan?.araSilent!==true;\n const audio=withAraVoice?await encodeAraSpeech(()=>{if(cancelled())throw Error('Экспорт отменён');}):null;\n if(startFrame===count){const result=recoverComplete(resume,spec);if(audio){result.blob=muxAraSpeech(resume.chunks,{...spec,codec:resume.codec},audio);result.hasAudio=true;result.metrics.bytes=result.blob.size;}onProgress(count,count);return result;}"),
 ("const blob=mux(chunks,{width,height,fps,codec});","const blob=audio?muxAraSpeech(chunks,{width,height,fps,codec},audio):mux(chunks,{width,height,fps,codec});"),
 ("chunks.length=0;return {blob,count,width,height,fps,codec,quality:","chunks.length=0;return {blob,count,width,height,fps,codec,hasAudio:!!audio,quality:"),
 ("selectEncoder};","selectEncoder,muxAraSpeech,readAraWav};")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[
 ("plan.araPilot=araDedicated;","plan.araPilot=araDedicated;plan.araSilent=araDedicated&&new URLSearchParams(location.search).get('silent')==='1';"),
 ("ARA PILOT V5 · 2 персонажа · 6 секунд · тест без звука.","ARA PILOT V5 · 2 персонажа · 6 секунд · встроенная демо-озвучка (silent=1 — без звука)."),
 ("a.textContent='Скачать видео без звука (WebM)';","a.textContent=result.hasAudio?'Скачать Ara со звуком (WebM)':'Скачать видео без звука (WebM)';"),
 ("+(voiceSnapshot?'Голос будет добавлен при конвертации MP4.':'WebM без звука. MP4 доступен через конвертацию.')","+(result.hasAudio?'Демо-озвучка встроена в WebM.':voiceSnapshot?'Голос будет добавлен при конвертации MP4.':'WebM без звука. MP4 доступен через конвертацию.')"),
 ("if(cancelRequested){setStatus('Видео сохранено. Сведение и MP4 можно продолжить отдельно.');return false;}","if(araDedicated){$('mp4').disabled=true;return !cancelRequested;}\n  if(cancelRequested){setStatus('Видео сохранено. Сведение и MP4 можно продолжить отдельно.');return false;}")
])
print('V5 runtime, audio mux and UI installed; original asset hashes unchanged')
