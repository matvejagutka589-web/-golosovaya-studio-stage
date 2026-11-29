"""Keep pilot voice separate from user uploads; use native media playback."""
from pathlib import Path
root=Path.cwd()
p=root/'web/video-editor/motion-lab-ui.js'
s=p.read_text()
def replace(a,b):
    global s
    if s.count(a)!=1:raise SystemExit('V6 audio UI anchor mismatch: '+a[:100])
    s=s.replace(a,b,1)
replace('let lastFrame=-1,recordedFrames=0;',"""let lastFrame=-1,recordedFrames=0;
const araVoice=araDedicated&&new URLSearchParams(location.search).get('silent')!=='1'?new Audio('/integrated-pilot/demo-russian-voice-6s.wav'):null;
if(araVoice){araVoice.preload='auto';araVoice.volume=1;araVoice.muted=false;araVoice.addEventListener('error',()=>setStatus('Ara: не удалось загрузить демо-озвучку.'));}""")
replace('const elapsed=Math.max(0,Math.min(duration,(now-mark)/1000)),frame=Math.floor(elapsed*30);',
"""const audioTime=araVoice&&!araVoice.paused&&!araVoice.ended?araVoice.currentTime:null;
 const elapsed=Math.max(0,Math.min(duration,audioTime===null?(now-mark)/1000:audioTime)),frame=Math.floor(elapsed*30);""")
replace('if(playVoice&&voiceAudio){',"""if(playVoice&&araVoice){araVoice.currentTime=time;araVoice.muted=false;araVoice.play().catch(e=>{stop();setStatus('Ara: звук не запустился: '+String(e.message||e));});}
 if(playVoice&&voiceAudio){""")
replace('if(voiceAudio&&!voiceAudio.paused)voiceAudio.pause();','if(araVoice&&!araVoice.paused)araVoice.pause();\n if(voiceAudio&&!voiceAudio.paused)voiceAudio.pause();')
replace("if(araDedicated){$('mp4').disabled=true;return !cancelRequested;}", """if(araDedicated){
   $('mp4').disabled=true;
   if(!engine.options.plan?.araSilent&&!result.hasAudio)throw Error('Ara: звуковая дорожка не подтверждена');
   const player=document.createElement('video');player.src=activeUrl;player.controls=true;player.playsInline=true;player.preload='metadata';player.muted=false;player.volume=1;player.style.width='100%';player.style.maxHeight='65vh';player.setAttribute('aria-label','Готовый Ara WebM');
   player.addEventListener('error',()=>setStatus('Ara: браузер не смог воспроизвести готовый WebM.'));
   $('result').prepend(player);
   a.download='golosovaya-ara-v6-'+(result.hasAudio?'voice':'silent')+'-'+Date.now()+'.webm';
   setStatus(result.hasAudio?'Ara: готовый WebM содержит Opus-аудиодорожку. Нажми воспроизведение в готовом видео.':'Ara: выбран режим без звука.');
   return !cancelRequested;
  }""")
replace("const info=document.createElement('p');info.textContent='ARA PILOT V5 · 2 персонажа · 6 секунд · встроенная демо-озвучка (silent=1 — без звука). Нажмите «Экспорт WebM» после загрузки моделей.';","const info=document.createElement('p');info.textContent='ARA PILOT V6 · 2 персонажа · 6 секунд · встроенная демо-озвучка. «Смотреть» — предпросмотр со звуком; «Экспорт WebM» — готовый файл.';")
replace("selector.parentElement.append(info);","""selector.parentElement.append(info);
 if(araVoice){const test=document.createElement('a');test.href=araVoice.src;test.target='_blank';test.rel='noopener';test.textContent='Проверить отдельно демо-озвучку (WAV)';selector.parentElement.append(test);}""")
# V6 fixed test cannot enter the legacy real-time silent recorder or request server conversion.
replace("$('musicStyle').value='off';$('sfx').value='off';$('quality').value='720';","$('musicStyle').value='off';$('sfx').value='off';$('quality').value='720';$('export').hidden=true;$('autoMP4').hidden=true;$('mp4').hidden=true;")
s=s.replace('ara-pilot-5','ara-pilot-6').replace('golosovaya-ara-pilot-v5','golosovaya-ara-pilot-v6')
p.write_text(s)
h=root/'web/video-editor/index.html'
h.write_text(h.read_text().replace('ara-pilot-5','ara-pilot-6'))
print('PASS Ara V6 dedicated preview audio and explicit export playback UI')
