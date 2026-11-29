"""Post-install preview UI hardening; keeps the reviewed ZIP and source anchors unchanged."""
from pathlib import Path

def apply(root):
    path=root/'web/video-editor/motion-lab-ui.js'
    s=path.read_text()
    def replace(a,b):
        nonlocal s
        if s.count(a)!=1:raise SystemExit('Ara UI patch anchor mismatch: '+a[:90])
        s=s.replace(a,b,1)
    replace("const selectedStyle=()=>$('characterStyle')?.value||'editorial';",
        """const araDedicated=new URLSearchParams(location.search).get('araPilot')==='1';
const ARA_SCRIPT='Привет! Это живая мимика и синхронизация губ Голосовой.';
const selectedStyle=()=>araDedicated?'humanv2':$('characterStyle')?.value||'editorial';""")
    replace(" if(webGLAvailable||!is3DStyle(selectedStyle()))return true;",
        """ if(webGLAvailable||!is3DStyle(selectedStyle()))return true;
 if(araDedicated){setStatus('Ara: WebGL недоступен. Замена старой графикой запрещена.');return false;}""")
    replace("function updateDirector(){\n const plan=",
        """function updateDirector(){
 if(araDedicated){duration=6;$('dur').value='6';$('seek').max='6';$('characterStyle').value='humanv2';$('script').value=ARA_SCRIPT;engine.setOptions({duration:6});}
 const plan=""")
    replace("plan.araPilot=new URLSearchParams(location.search).get('araPilot')==='1'&&selectedStyle()==='humanv2'&&Math.abs(duration-6)<.01&&$('script').value.trim()==='Привет! Это живая мимика и синхронизация губ Голосовой.';",
        "plan.araPilot=araDedicated;")
    replace("async function ensureAra(){\n if(window.StudioAsset3D",
        "async function ensureAra(){\n if(!webGLAvailable){setStatus('Ara: WebGL недоступен.');return false;}\n if(window.StudioAsset3D")
    replace("indexedDB.open('golosovaya-motion-project-v1',1)",
        "indexedDB.open(araDedicated?'golosovaya-ara-pilot-v2':'golosovaya-motion-project-v1',1)")
    replace(" if(message?.type!=='video-import'||typeof message.script!=='string')return;",
        """ if(message?.type!=='video-import'||typeof message.script!=='string')return;
 if(araDedicated){parentMessage({type:'video-imported',id:message.id,audio:false,error:'Ara: фиксированный тест; для произвольного сценария открой обычную студию.'});return;}""")
    replace("keepSupportedStyle();updateDirector();\nrender();",
        """if(araDedicated){
 const selector=$('characterStyle');
 selector.querySelector('option[value="humanv2"]').textContent='Ara · два реалистичных персонажа (пилот)';
 duration=6;$('dur').value='6';$('seek').max='6';selector.value='humanv2';$('script').value=ARA_SCRIPT;
 $('musicStyle').value='off';$('sfx').value='off';$('quality').value='720';
 for(const id of ['characterStyle','dur','script','hero','storyboard','voice','srt','narrate','reset','demo-v8','demo-v14','demo-v15','draftRestore']){const el=$(id);if(el)el.disabled=true;}
 const info=document.createElement('p');info.textContent='ARA PILOT V2 · 2 персонажа · 6 секунд · тест без звука. Нажмите «Экспорт WebM» после загрузки моделей.';info.style.fontWeight='600';selector.parentElement.append(info);
 engine.setOptions({duration:6,captions:makeCaptions(ARA_SCRIPT,6)});
}
keepSupportedStyle();updateDirector();
render();""")
    replace("restoreDraft({automatic:true}).finally(async()=>{",
        "(araDedicated?(draftEnabled=true,Promise.resolve()):restoreDraft({automatic:true})).finally(async()=>{")
    # Use a single versioned import for both legacy and pilot paths and refresh cached JS.
    s=s.replace('motion-assets.bundle.js?v=ara-pilot-1','motion-assets.bundle.js?v=ara-pilot-2')
    path.write_text(s)
    html=root/'web/video-editor/index.html'
    h=html.read_text()
    if h.count('motion-lab-ui.js?v=ara-pilot-1')!=1:raise SystemExit('Ara HTML cache anchor mismatch')
    html.write_text(h.replace('?v=ara-pilot-1','?v=ara-pilot-2'))
    print('PASS: dedicated Ara route, isolated draft storage, fixed 6s setup, cache version 2')

if __name__=='__main__':
    apply(Path.cwd())
