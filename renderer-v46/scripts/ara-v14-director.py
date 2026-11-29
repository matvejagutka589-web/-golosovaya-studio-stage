"""V14: connect existing semantic storyboard to actual V11/V12/V13 asset selection."""
from pathlib import Path
import hashlib
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():print('Ara V14 requires V13; retain previous preview');raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V14 anchor mismatch: '+a[:120])
  s=s.replace(a,b,1)
 path.write_text(s)
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[
 ("const araEnvironment=araCastQuery.get('environment')||'env_apartment';","const araEnvironment=araCastQuery.get('environment')||'env_apartment';const araCamera=araCastQuery.get('camera')||'auto';"),
 ("plan.araEnvironment=araEnvironment;","plan.araEnvironment=araEnvironment;plan.araCamera=araCamera;"),
 ("ARA PILOT V13 · 65 персонажей · 113 движений · 15 локаций","ARA PILOT V14 · Automatic Director · 65 персонажей · 113 движений · 15 локаций"),
 ("const motionPicks=[];","""const motionPicks=[];
  const cameraLabel=document.createElement('label');cameraLabel.textContent='Камера';const cameraPick=document.createElement('select');for(const [v,n] of [['auto','Авто (три плана)'],['wide','Общий план'],['medium','Средний план'],['portrait','Крупный план']]){const o=document.createElement('option');o.value=v;o.textContent=n;cameraPick.append(o);}cameraPick.value=araCamera;cameraLabel.append(cameraPick);castPanel.append(cameraLabel);"""),
 ("if(!environmentPick.disabled)url.searchParams.set('environment',environmentPick.value);location.href=url.toString();","""if(!environmentPick.disabled)url.searchParams.set('environment',environmentPick.value);url.searchParams.set('camera',cameraPick.value||'auto');url.searchParams.set('v','14');
  try{sessionStorage.setItem('ara-v14-next-script',JSON.stringify({text:$('script').value,duration}));}catch(e){setStatus('Не удалось сохранить сценарий для перезагрузки: '+String(e.message||e));return;}
  location.href=url.toString();"""),
 ("castPanel.append(button);","""castPanel.append(button);
  const autoPanel=document.createElement('div');const autoTitle=document.createElement('strong');autoTitle.textContent='Automatic Director · раскадровка';autoPanel.append(autoTitle);
  const hint=document.createElement('p');hint.textContent='Подбор по русскому сценарию. Сейчас можно загрузить одну сцену; весь многосценовый фильм — следующий этап. Выберите сцену до загрузки озвучки.';autoPanel.append(hint);
  const generate=document.createElement('button');generate.type='button';generate.textContent='Подобрать сцены по сценарию';autoPanel.append(generate);
  const result=document.createElement('div');result.setAttribute('aria-live','polite');autoPanel.append(result);castPanel.prepend(autoPanel);
  let storyboard=null;
  const get=async path=>{const r=await fetch(path);if(!r.ok)throw Error('HTTP '+r.status);return r.json();};
  generate.onclick=async()=>{if(recording||offlineBusy)return;generate.disabled=true;result.textContent='Составляем план…';try{
   const [motion,env]=await Promise.all([get('/integrated-pilot/motion-v12/catalog.json'),get('/integrated-pilot/environments-v13/catalog.json')]);
   const input=$('script').value.trim();storyboard=window.AraDirectorV14.plan(input,duration,{cast:catalog,motion,env},window.MotionDirector);
   result.replaceChildren();const heading=document.createElement('p');heading.textContent='Сюжетных эпизодов: '+storyboard.beats.length+' · планы рассчитаны, а не отрендерены.';result.append(heading);
   const select=document.createElement('select');select.setAttribute('aria-label','Эпизод');for(const b of storyboard.beats){const o=document.createElement('option');o.value=String(b.index);o.textContent=(b.index+1)+'. '+b.start.toFixed(1)+'–'+b.end.toFixed(1)+' с · '+b.text.slice(0,65);select.append(o);}result.append(select);
   const detail=document.createElement('p');result.append(detail);
   const fill=()=>{const b=storyboard.beats[Number(select.value)];if(!b)return;const names=b.cast.map(id=>catalog.characters.find(a=>a.id===id)?.name||id);const place=env.environments.find(e=>e.id===b.environment)?.ruName||b.environment;detail.textContent=names.join(' / ')+' · '+place+' · '+b.motions.join(' / ')+' · камера: '+b.camera+(b.warnings.length?' · '+b.warnings.join(' '):'');if(motionPicks.length===2&&!environmentPick.disabled){picks.forEach((p,i)=>p.value=b.cast[i]);motionPicks.forEach((p,i)=>p.value=b.motions[i]);environmentPick.value=b.environment;cameraPick.value=b.camera;}};
   select.onchange=fill;fill();
   const apply=document.createElement('button');apply.type='button';apply.textContent='Загрузить этот эпизод';apply.onclick=()=>{if(recording||offlineBusy)return;if($('script').value.trim()!==storyboard.text||duration!==storyboard.duration){result.append(document.createTextNode(' Сценарий или длительность изменились: пересчитайте план.'));return;}if(motionPicks.length!==2||environmentPick.disabled){setStatus('Дождитесь загрузки каталогов.');return;}fill();button.click();};result.append(apply);
  }catch(e){storyboard=null;result.textContent='Automatic Director: '+String(e.message||e);}finally{generate.disabled=false;}};
  """),
 ("engine.setOptions({duration:6,captions:makeCaptions(ARA_SCRIPT,6)});","""let next=null;try{const raw=sessionStorage.getItem('ara-v14-next-script');sessionStorage.removeItem('ara-v14-next-script');if(raw)next=JSON.parse(raw);}catch{}
 if(next&&typeof next.text==='string'&&next.text.length<=1600&&Number.isFinite(next.duration)){duration=Math.max(6,Math.min(60,next.duration));$('script').value=next.text;$('dur').value=String(duration);$('seek').max=String(duration);$('timeLine').textContent='00:00 / '+fmt(duration);}
 engine.setOptions({duration,captions:makeCaptions($('script').value,duration)});"""),
 ("'golosovaya-ara-pilot-v13-'+araCast.join('_')+'-'+araMotions.join('_')+'-'+araEnvironment","'golosovaya-ara-pilot-v14-'+araCast.join('_')+'-'+araMotions.join('_')+'-'+araEnvironment+'-'+araCamera")
])
s=ui.read_text().replace('ara-pilot-13','ara-pilot-14').replace('golosovaya-ara-v13-','golosovaya-ara-v14-');ui.write_text(s)
html=root/'web/video-editor/index.html'
patch(html,[('<script src="./motion-director.js"></script>','<script src="./motion-director.js"></script><script src="./ara-director-v14.js?v=14"></script>')])
html.write_text(html.read_text().replace('ara-pilot-13','ara-pilot-14'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=13','araPilot=1&v=14'))
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("const environmentId=query.get('environment')||'env_apartment';","const environmentId=query.get('environment')||'env_apartment';const cameraMode=query.get('camera')||'auto';if(!['auto','wide','medium','portrait'].includes(cameraMode))throw Error('Unknown Ara camera mode');"),
 ("state={renderer,scene,camera,pilot,motions,environmentId,rendererName:","state={renderer,scene,camera,pilot,motions,environmentId,cameraMode,rendererName:"),
 ("const {renderer,scene,camera,pilot,motions,environmentId}=araPilotWorld();","const {renderer,scene,camera,pilot,motions,environmentId,cameraMode}=araPilotWorld();"),
 ("frameAraEnvironment(T,camera,pilot.actors,t);","frameAraEnvironment(T,camera,pilot.actors,t,cameraMode);"),
 ("motions:motions.slice(),environmentId,time:t,triangles:","motions:motions.slice(),environmentId,cameraMode,time:t,triangles:"),
 ("mode:'ara-pilot-v13'","mode:'ara-pilot-v14'")
])
env=vendor/'runtime/environment-v13.mjs'
patch(env,[
 ("export function frameAraEnvironment(T,camera,actors,phase){","export function frameAraEnvironment(T,camera,actors,phase,mode='auto'){"),
 ("if(phase<2.65){camera.fov=47;","if(mode==='medium'||mode==='portrait'){const h=heads[0];camera.fov=mode==='medium'?42:36;camera.position.set(h.x-.25,h.y+.04,h.z+(mode==='medium'?2.75:2.05));camera.lookAt(h.x,h.y-(mode==='medium'?.35:.15),h.z);}\n else if(mode==='wide'||phase<2.65){camera.fov=47;")
])
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[("||!Number.isFinite(p.time)||!(p.triangles>0)","||p.cameraMode!==(engine.options.plan.araCamera||'auto')||!Number.isFinite(p.time)||!(p.triangles>0)")])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/studio-bridge.mjs','runtime/environment-v13.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('V14 runtime hashes')
manifest.write_text('\n'.join(rows)+'\n')
print('PASS V14: semantic plan adapter, selected episode asset and camera controls')
