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
    # motion-3d wraps MotionEngine.draw after the core script loads.
    # The Ara plan MUST reach the core branch before legacy asset3d dispatch.
    wrapper=root/'web/video-editor/motion-3d.js'
    w=wrapper.read_text()
    old="E.prototype.draw=function(t){if(['3d','asset3d'].includes(this.options.characterStyle))"
    new="E.prototype.draw=function(t){if(this.options.plan?.araPilot===true)return draw.call(this,t);if(['3d','asset3d'].includes(this.options.characterStyle))"
    if w.count(old)!=1:raise SystemExit('Ara 3D dispatch anchor mismatch')
    wrapper.write_text(w.replace(old,new,1))
    s=s.replace('ARA PILOT V2','ARA PILOT V4').replace('golosovaya-ara-pilot-v2','golosovaya-ara-pilot-v4')
    s=s.replace('motion-assets.bundle.js?v=ara-pilot-2','motion-assets.bundle.js?v=ara-pilot-4')
    # Publish ready/error status and the actual duration instead of the initial 18s label.
    replace("if(window.StudioAsset3D?.araPilotReady?.())return true;",
        "if(window.StudioAsset3D?.araPilotReady?.()){setStatus('Ara: модели готовы. Экспорт WebM доступен.');return true;}")
    replace("duration=6;$('dur').value='6';$('seek').max='6';selector.value='humanv2';",
        "duration=6;$('dur').value='6';$('seek').max='6';$('timeLine').textContent='00:00 / 00:06';selector.value='humanv2';")
    path.write_text(s)
    html=root/'web/video-editor/index.html'
    h=html.read_text()
    if h.count('motion-lab-ui.js?v=ara-pilot-1')!=1:raise SystemExit('Ara HTML cache anchor mismatch')
    html.write_text(h.replace('?v=ara-pilot-1','?v=ara-pilot-4').replace('motion-3d.js?v=humanv2-visual-1','motion-3d.js?v=ara-pilot-4'))
    print('PASS: dedicated Ara route, isolated draft storage, fixed 6s setup, cache version 4; Ara dispatch precedes legacy renderer')

if __name__=='__main__':
    apply(Path.cwd())
