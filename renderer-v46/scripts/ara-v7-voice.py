"""Use actual user narration, existing same-origin Voice Studio bridge, and packet-duration Opus clock."""
from pathlib import Path
import hashlib
root=Path.cwd()
def patch(path,pairs):
    s=path.read_text()
    for a,b in pairs:
        if s.count(a)!=1:raise SystemExit('V7 anchor mismatch: '+a[:100])
        s=s.replace(a,b,1)
    path.write_text(s)
ui=root/'web/video-editor/motion-lab-ui.js'
s=ui.read_text()
a=s.index('const araVoice=araDedicated')
b=s.index('function tick(now)',a)
s=s[:a]+s[b:]
s=s.replace("araVoice&&!araVoice.paused&&!araVoice.ended?araVoice.currentTime:null","araDedicated&&voiceAudio&&!voiceAudio.paused&&!voiceAudio.ended?voiceAudio.currentTime:null")
a=s.index(' if(playVoice&&araVoice)')
b=s.index(' if(playVoice&&voiceAudio)',a)
s=s[:a]+s[b:]
s=s.replace(' if(araVoice&&!araVoice.paused)araVoice.pause();\n','')
a=s.index(' if(araVoice){const test=')
b=s.index('\n',a)
s=s[:a]+s[b:]
ui.write_text(s)
patch(ui,[
 ("if(araDedicated){duration=6;$('dur').value='6';$('seek').max='6';$('characterStyle').value='humanv2';$('script').value=ARA_SCRIPT;engine.setOptions({duration:6});}","if(araDedicated){$('characterStyle').value='humanv2';}"),
 ("if(araDedicated){parentMessage({type:'video-imported',id:message.id,audio:false,error:'Ara: фиксированный тест; для произвольного сценария открой обычную студию.'});return;}","// Ara uses the existing authenticated same-origin editor transfer."),
 ("const voiceSnapshot=", "const voiceSnapshot=") if False else ("if(!recovery&&voiceAudio&&!voiceSnapshot){","if(araDedicated&&!engine.options.plan?.araSilent&&!voiceSnapshot){setStatus('Ara: загрузи готовую озвучку WAV/MP3 или передай её из Голосовой.');return false;}\n if(!recovery&&voiceAudio&&!voiceSnapshot){"),
 ("window.MotionOfflineExport.render(exportEngine,{duration:exportDuration,width,fps:30,","window.MotionOfflineExport.render(exportEngine,{duration:exportDuration,width,fps:30,voice:voiceSnapshot,"),
 ("['characterStyle','dur','script','hero','storyboard','voice','srt','narrate','reset','demo-v8','demo-v14','demo-v15','draftRestore']","['characterStyle','hero','storyboard','demo-v8','demo-v14','demo-v15','draftRestore']"),
 ("ARA PILOT V6 · 2 персонажа · 6 секунд · встроенная демо-озвучка. «Смотреть» — предпросмотр со звуком; «Экспорт WebM» — готовый файл.","ARA PILOT V7 · озвучка из Голосовой или WAV/MP3 (6–60 секунд). Пока одна сцена, два персонажа, один диктор. Без демонстрационного голоса."),
 ("selector.parentElement.append(info);","selector.parentElement.append(info);\n const voiceLink=document.createElement('a');voiceLink.href='https://golosovaya.matvejagutka589.workers.dev/';voiceLink.target='_blank';voiceLink.rel='noopener';voiceLink.textContent='Создать озвучку или клон в рабочей Голосовой';selector.parentElement.append(voiceLink);"),
 ("parentMessage({type:'video-narrate',script,duration});","if(araDedicated&&window.parent===window){window.open('https://golosovaya.matvejagutka589.workers.dev/','_blank','noopener');setStatus('Создай озвучку в Голосовой, скачай WAV и загрузи сюда.');return;}\n parentMessage({type:'video-narrate',script,duration});"),
 ("a.download='golosovaya-ara-v6-'","a.download='golosovaya-ara-v7-'"),
 ("Демо-озвучка встроена в WebM.","Озвучка пользователя встроена в WebM."),
 ("if(voiceSnapshot||musicSnapshot!=='off'||sfxSnapshot!=='off'){","if(!araDedicated&&(voiceSnapshot||musicSnapshot!=='off'||sfxSnapshot!=='off')){")
])
s=ui.read_text().replace('ara-pilot-6','ara-pilot-7').replace('golosovaya-ara-pilot-v6','golosovaya-ara-pilot-v7')
ui.write_text(s)
html=root/'web/video-editor/index.html'
html.write_text(html.read_text().replace('ara-pilot-6','ara-pilot-7'))
# The existing parent workspace keeps its voice catalog, clones, synthesis and consent workflow.
parent=root/'web/video-workspace.js'
patch(parent,[("frame.src = '/video-editor/';","frame.src = new URLSearchParams(location.search).get('araPilot')==='1'?'/video-editor/?araPilot=1&v=7':'/video-editor/';")])
# Existing preview route: render the actual speech energy, not the fixed demo phoneme timeline.
vendor=root/'vendor/ara-pilot'
runtime=vendor/'runtime/pilot-runtime.mjs'
patch(runtime,[
 ("const ph=await fetch(base+'/demo-russian-phonemes.json');if(!ph.ok)throw Error('phoneme data missing');const {cues,durationSeconds}=await ph.json();","const cues=[],durationSeconds=6;"),
 ("drawAt(t){t=Math.max(0,Math.min(6,t));","drawAt(t,speechEnergy=0,phase=t){t=Math.max(0,t);"),
 ("const speech=t<durationSeconds;const weight=.52+.19*Math.sin(t*1.8)**2;","const speech=speechEnergy>.045;const weight=.38+.30*speechEnergy;"),
 ("speech?t:t-durationSeconds","t"),
 ("weight:Math.min(1,(t-durationSeconds)/.4)","weight:1"),
 ("t<3.5?'Idle':'Nod',t<3.5?t:t-3.5,t>=3.5?{from:'Idle',time:t,weight:Math.min(.72,(t-3.5)/.35)}:null","phase<3.5?'Idle':'Nod',phase<3.5?t:phase-3.5,phase>=3.5?{from:'Idle',time:t,weight:Math.min(.72,(phase-3.5)/.35)}:null"),
 ("for(let i=0;i<2;i++)applyFace(actors[i].root,faceAt(faces[i],t));","for(let i=0;i<2;i++){const frame=faceAt(faces[i],t%6);const channels={...frame.channels,jawOpen:i===0?clamp(speechEnergy*.72):0};applyFace(actors[i].root,{...frame,channels,viseme:null,speechActivity:i===0?speechEnergy:0});}")
])
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("t=Math.max(0,Math.min(6,Number(t)||0));pilot.drawAt(t);","const total=Math.max(6,Math.min(60,Number(engine.options.duration)||6));const actual=Math.max(0,Math.min(total,Number(t)||0));t=actual/total*6;pilot.drawAt(actual,engine.speechOpenAt(actual)||0,t);"),
 ("mode:'ara-pilot-v5'","mode:'ara-pilot-v7'")
])
manifest=vendor/'PAYLOAD-SHA256.txt'
changed={'runtime/pilot-runtime.mjs','runtime/studio-bridge.mjs'}
rows=[];seen=set()
for line in manifest.read_text().splitlines():
    h,p=line.split('  payload/',1)
    if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
    rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V7 missing hash rows')
manifest.write_text('\n'.join(rows)+'\n')
export=root/'web/video-editor/motion-offline-export.js'
s=export.read_text()
a=s.index('async function encodeAraSpeech(')
b=s.index('function muxAraSpeech(',a)
s=s[:a]+(root/'scripts/ara-v7-voice.js').read_text()+'\n'+s[b:]
export.write_text(s)
patch(export,[
 ("resume=null,onCheckpoint=null}={})","resume=null,onCheckpoint=null,voice=null}={})"),
 ("await encodeAraSpeech(()=>{if(cancelled())throw Error('Экспорт отменён');})","await encodeAraSpeech(()=>{if(cancelled())throw Error('Экспорт отменён');},voice,count/fps)"),
 ("audio.packets.map(c=>({...c,key:true,track:2}))","audio.packets.map((c,i)=>({...c,key:true,track:2,padding:i===audio.packets.length-1?audio.discardPadding||0:0}))"),
 ("const prefix=join([uint(0xa3),size(4+c.data.length),bytes(0x80|c.track,delta>>8,delta&255,c.key?0x80:0)]);parts.push(prefix,c.data);length+=prefix.length+c.data.length;",
  "const block=bytes(0x80|c.track,delta>>8,delta&255,c.padding?0:(c.key?0x80:0));if(c.padding){const pad=new Uint8Array(8);new DataView(pad.buffer).setBigInt64(0,BigInt(c.padding));const group=el(0xa0,el(0xa1,block,c.data),el(0x75a2,pad));parts.push(group);length+=group.length;}else{const prefix=join([uint(0xa3),size(4+c.data.length),block]);parts.push(prefix,c.data);length+=prefix.length+c.data.length;}"),
 ("selectEncoder,muxAraSpeech,readAraWav};","selectEncoder,muxAraSpeech,readAraWav,opusSamples,normalizeAraPackets};")
])
print('Ara V7 real voice import, audio duration clock, speech energy animation, preview build patch applied')
