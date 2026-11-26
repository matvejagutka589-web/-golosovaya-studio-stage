(()=>{'use strict';
const $=id=>document.getElementById(id),canvas=$('stage'),engine=new window.MotionEngine(canvas);
let duration=18,time=0,playing=false,mark=0,raf=0,sourceUrl=null,voiceAudio=null,voiceFile=null,recordedVoice=null,voiceMetrics=null,voiceUploadId=0,recording=false,recorder=null,recorded=null,recordFormat='',activeUrl=null,hasSrt=false,previewAudioCtx=null,cancelRequested=false;
for(const actor of window.MotionEngine.characters||[]){if(actor.id<8)continue;const option=document.createElement('option');option.value=String(actor.id);option.textContent=String(actor.id+1).padStart(2,'0')+' · '+actor.name;$('hero').append(option)}
const DEMO=JSON.parse(JSON.stringify(engine.options.captions));
const selectedStyle=()=>$('characterStyle')?.value||'editorial';
const selected3D=()=>selectedStyle()==='realistic3d'?'asset3d':selectedStyle();
let narration=null,variation=0;
const realOptions=()=>({realisticPilot:selectedStyle()==='realistic3d',gaitExperiment:selectedStyle()==='realistic3d'});
function updateDirector(){
 const plan=window.MotionDirector.create($('script').value,duration,{graphic:Boolean(narration)||['graphic','3d','asset3d'].includes(selected3D()),variation});
 if(narration?.script===normalizeText($('script').value)&&narration.duration===duration&&narration.timeline.length===plan.scenes.length){
  const clock=new Map();
  for(const [index,scene] of plan.scenes.entries()){
   const cue=narration.timeline[index];
   clock.set(scene.start,cue.start);clock.set(scene.end,cue.cut);
   scene.start=cue.start;scene.end=cue.cut;
  }
  for(const scene of plan.scenes){
   for(const key of ['eventStart','eventEnd']){
    if(clock.has(scene.composition[key]))scene.composition[key]=clock.get(scene.composition[key]);
   }
  }
 }
 if(!window.MotionDirector.validate(plan))throw Error('Некорректный план сцены');
 const choice=$('hero')?.value||'auto';
 if(choice!=='auto'){
  const variant=Number(choice);
  if(!Number.isInteger(variant)||variant<0||variant>=window.MotionEngine.characterCount)throw Error('Некорректный номер персонажа');
  for(const scene of plan.scenes){
   scene.variant=variant;
   scene.secondaryVariant=(variant+3)%window.MotionEngine.characterCount;
  }
 }
 engine.setOptions({plan,transitionStyle:$('cuts')?.value||'auto',showSceneLabels:$('sceneLabels')?.checked===true,depthMotion:$('depth')?.value!=='off',cinemaGrade:$('cinemaGrade')?.value||'cinema',characterStyle:selected3D(),...realOptions()});
 const out=$('director-plan');
 if(out){
  const actor=choice==='auto'?'автовыбор':String(Number(choice)+1).padStart(2,'0');
  const heading=document.createElement('p');
  heading.textContent='Главный герой · '+actor;
  const scenes=plan.scenes.map(scene=>{
   const button=document.createElement('button');
   button.type='button';button.className='ghost scene-jump';
   button.dataset.sceneTime=String(scene.start);
   button.textContent=`${scene.start.toFixed(1)}–${scene.end.toFixed(1)} с · ${scene.label} · ${scene.shot||'общий'}`;
   button.title=scene.text;
   return button;
  });
  out.replaceChildren(heading,...scenes);
 }
 return plan;
}

const fmt=t=>{t=Math.max(0,Math.floor(t));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
function setStatus(s){$('status').textContent=s}
let assetLoading=null;
let realisticLoading=null;
async function ensureAssets(){
 if(selected3D()!=='asset3d')return true;
 if(!window.StudioAsset3D?.ready){
  if(!assetLoading){setStatus('Загрузка библиотеки 3D-моделей…');assetLoading=import('./motion-assets.bundle.js').then(m=>m.prepare()).then(()=>true).catch(e=>{setStatus('3D-библиотека недоступна: '+String(e.message||e));return false;}).finally(()=>{assetLoading=null;});}
  if(!(await assetLoading))return false;
 }
 if(selectedStyle()==='realistic3d'&&!window.StudioAsset3D?.realisticReady){
  if(!realisticLoading){setStatus('Загрузка шести реалистичных персонажей (~72 МБ)…');realisticLoading=window.StudioAsset3D.prepareRealistic().then(()=>true).catch(e=>{setStatus('Реалистичная библиотека недоступна: '+String(e.message||e)+'. Выбери стабильный 3D.');return false;}).finally(()=>{realisticLoading=null;});}
  if(!(await realisticLoading))return false;
 }
 if(selected3D()==='asset3d')setStatus('3D-модели загружены.');return true;
}
function render(){if(offlineBusy)return;if(engine.options.characterStyle==='asset3d'&&(!window.StudioAsset3D?.ready||(engine.options.realisticPilot&&!window.StudioAsset3D?.realisticReady)))return;try{engine.draw(time);}catch(e){stop();setStatus('Ошибка рендера: '+String(e.message||e)+' Выбери стабильный 3D или 2D.');return;}$('timeLine').textContent=fmt(time)+' / '+fmt(duration);$('seek').value=String(time);$('progress').firstElementChild.style.width=(time/duration*100)+'%'}
let lastFrame=-1,recordedFrames=0;
function tick(now){
 if(!playing)return;
 const elapsed=Math.max(0,Math.min(duration,(now-mark)/1000)),frame=Math.floor(elapsed*30);
 // Do not render redundant 60/120Hz display frames for a 30fps video.
 if(frame!==lastFrame||elapsed>=duration){
  time=elapsed>=duration?duration:frame/30;lastFrame=frame;render();if(recording)recordedFrames++;
 }
 if(elapsed>=duration){stop();return}
 raf=requestAnimationFrame(tick);
}
function start(at=time,playVoice=true){
 stop();time=Math.min(at,duration);lastFrame=-1;playing=true;mark=performance.now()-1000*time;
 if(playVoice&&voiceAudio&&generatedVoiceMatches()){
  voiceAudio.currentTime=time;
  voiceAudio.play().catch(()=>setStatus('Браузер заблокировал воспроизведение аудио'));
 }
 if(playVoice&&window.MotionSoundscape&&$('sfx').value!=='off'){
  try{
   const context=new(window.AudioContext||window.webkitAudioContext)();
   previewAudioCtx=context;
   context.resume().then(()=>{
    if(previewAudioCtx!==context)return;
    const cues=window.MotionSoundscape.events(engine.options.plan,duration);
    window.MotionSoundscape.schedule(context,context.destination,cues,context.currentTime+.04,
     {offset:time,level:$('sfx').value,voiceOn:!!voiceAudio});
   }).catch(()=>{});
  }catch{}
 }
 raf=requestAnimationFrame(tick);
}
function stop(){
 playing=false;cancelAnimationFrame(raf);
 if(voiceAudio&&!voiceAudio.paused)voiceAudio.pause();
 if(previewAudioCtx){
  const ctx=previewAudioCtx;previewAudioCtx=null;ctx.close().catch(()=>{});
 }
}
function normalizeText(s){return s.replace(/\s+/g,' ').trim().slice(0,1600)}
function generatedVoiceMatches(){return !narration||(narration.script===normalizeText($('script').value)&&narration.duration===duration);}
function makeCaptions(text,seconds,plan=engine.options.plan){
 if(narration?.script===normalizeText(text)&&narration.duration===seconds&&narration.timeline.length===plan?.scenes.length){
  return plan.scenes.flatMap((scene,index)=>{
   const {start,end}=narration.timeline[index],words=scene.text.split(/\s+/),groups=[];
   for(let offset=0;offset<words.length;offset+=5)groups.push(words.slice(offset,offset+5).join(' '));
   return groups.map((text,i)=>({text,start:start+(end-start)*i/groups.length,end:start+(end-start)*(i+1)/groups.length}));
  });
 }
 const words=normalizeText(text).split(' ').filter(Boolean);
 if(!words.length)return DEMO;
 if(plan?.scenes?.length&&Math.abs(plan.duration-seconds)<.1){
  const captions=[];
  for(const scene of plan.scenes){
   const seg=String(scene.text||'').split(/\s+/).filter(Boolean);
   if(!seg.length)continue;
   const groups=[],current=[];
   for(const word of seg){
    if(current.length&&(current.length>=5||(current.join(' ')+' '+word).length>36)){
     groups.push(current.splice(0).join(' '));
    }
    current.push(word);
   }
   if(current.length)groups.push(current.join(' '));
   const weights=groups.map(g=>Math.max(7,g.length)),total=weights.reduce((a,b)=>a+b,0);
   let start=scene.start;
   for(let i=0;i<groups.length;i++){
    const end=i===groups.length-1?scene.end:Math.min(scene.end,start+(scene.end-scene.start)*(weights[i]/total));
    // Time allocation is proportional to text length, with scene boundaries preserved.
    captions.push({start:Number(start.toFixed(4)),end:Number(end.toFixed(4)),text:groups[i].toUpperCase()});
    start=end;
   }
  }
  // Guard against accidental duplicate/out-of-order subtitles in very short stories.
  if(captions.length&&captions.every((c,i)=>c.end>=c.start&&(i===0||c.start>=captions[i-1].end-.01)))
   return captions;
 }
 const lines=[],current=[];
 for(const word of words){
  if(current.length&&(current.length>=5||(current.join(' ')+' '+word).length>36))lines.push(current.splice(0).join(' '));
  current.push(word);
 }
 if(current.length)lines.push(current.join(' '));
 let total=lines.reduce((n,x)=>n+Math.max(7,x.length),0),from=0;
 return lines.map((line,i)=>{const end=i===lines.length-1?seconds:from+seconds*Math.max(7,line.length)/total;
  const out={start:from,end:Math.min(seconds,end),text:line.toUpperCase()};from=out.end;return out;});
}
// V5: amplitude-based lip movement from the customer's own local audio file.
 // This is not phoneme-level lip-sync; input audio never leaves the browser for analysis.
function waveformEnvelope(buffer){
 const ch=buffer.getChannelData(0),sampleRate=buffer.sampleRate;
 const hop=Math.max(1,Math.floor(sampleRate*.05)),values=[];
 for(let from=0;from<ch.length;from+=hop){
  const end=Math.min(ch.length,from+hop),stride=Math.max(1,Math.floor((end-from)/256));
  let sum=0,n=0;
  for(let i=from;i<end;i+=stride){const v=ch[i];sum+=v*v;n++}
  values.push(Math.sqrt(sum/Math.max(1,n)));
 }
 if(!values.length)return [];
 const sorted=[...values].sort((a,b)=>a-b);
 const q=p=>sorted[Math.min(sorted.length-1,Math.floor(p*(sorted.length-1)))];
 const floor=Math.max(.004,q(.18)*2.2),ceiling=Math.max(floor+.012,q(.90));
 const raw=values.map(v=>Math.max(0,Math.min(1,(v-floor)/(ceiling-floor))));
 return raw.map((v,i)=>Number((.62*v+.21*(raw[Math.max(0,i-1)]||0)+.17*(raw[Math.min(raw.length-1,i+1)]||0)).toFixed(4)));
}
const srtTime=s=>{const m=s.match(/(\d+):(\d+):(\d+)[,.](\d+)/);return m?Number(m[1])*3600+Number(m[2])*60+Number(m[3])+Number(m[4])/Math.pow(10,m[4].length):null};
function readSrt(input){const txt=input.replace(/\r/g,'').replace(/\uFEFF/g,'').slice(0,150000);const blocks=txt.split(/\n\s*\n/),c=[];
 for(const part of blocks){const lines=part.split('\n');const idx=lines.findIndex(x=>x.includes('-->'));if(idx<0)continue;const [a,b]=lines[idx].split('-->');const s=srtTime(a),e=srtTime(b);const line=lines.slice(idx+1).join(' ').replace(/<[^>]*>/g,'').trim().slice(0,84);if(s!==null&&e!==null&&e>s&&e<=65&&line)c.push({start:s,end:e,text:line.toUpperCase()})}
 return c.slice(0,100);
}
$('theme').addEventListener('change',()=>{engine.setOptions({style:$('theme').value});render()});
$('hero').addEventListener('change',()=>{if(recording)return;stop();updateDirector();render()});
$('cuts').addEventListener('change',()=>{if(recording)return;stop();engine.setOptions({transitionStyle:$('cuts').value});render()});
$('depth').addEventListener('change',()=>{if(recording)return;stop();engine.setOptions({depthMotion:$('depth').value!=='off'});render()});
$('characterStyle')?.addEventListener('change',async()=>{if(recording)return;stop();updateDirector();if(await ensureAssets())render();});
$('cinemaGrade').addEventListener('change',()=>{if(recording)return;stop();engine.setOptions({cinemaGrade:$('cinemaGrade').value});render()});
$('sceneLabels').addEventListener('change',()=>{if(recording)return;stop();engine.setOptions({showSceneLabels:$('sceneLabels').checked});render()});
function setDuration(v){duration=Math.min(60,Math.max(6,Number(v)||18));$('dur').value=duration;$('seek').max=String(duration);engine.setOptions({duration});updateDirector();time=Math.min(duration,time);render()}
$('dur').addEventListener('change',()=>{if(voiceAudio&&!narration){setStatus('Длительность определяется аудиофайлом.');$('dur').value=duration;return}setDuration($('dur').value);engine.setOptions({captions:makeCaptions($('script').value,duration)});if(!generatedVoiceMatches())setStatus('Длительность изменилась. Озвучь сценарий заново перед экспортом.');render()});
$('apply').onclick=()=>{if(recording)return;hasSrt=false;updateDirector();engine.setOptions({captions:makeCaptions($('script').value,duration)});setStatus('Текст применён. Синхронизация без SRT — приблизительная.');render()};
$('reset').onclick=()=>{if(recording)return;hasSrt=false;variation=0;$('script').value='';setDuration(18);engine.setOptions({captions:DEMO});updateDirector();render()};
$('demo-v8').onclick=()=>{
 if(recording)return;stop();hasSrt=false;
 $('script').value='В кафе встретились два старых друга. Первый осторожно передал второму секретный конверт. Второй принял письмо и внимательно прочитал его. Внезапно зазвонил телефон. Они посмотрели друг на друга и поняли, что нашли разгадку.';
 if(!voiceAudio)setDuration(15);
 updateDirector();
 engine.setOptions({captions:makeCaptions($('script').value,duration)});
 time=0;render();
 setStatus('Режиссёр V8 создал демонстрацию передачи письма и диалога.');
};

$('demo-v14').onclick=()=>{
 if(recording)return;stop();hasSrt=false;
 $('script').value='Герой внимательно прислушался к шагам за дверью. Вдруг он вздрогнул и отшатнулся от неожиданного шума. Он задумался и попытался понять случившееся. Через мгновение он кивнул в знак согласия. Наконец друзья встретились и радостно улыбнулись.';
 if(!voiceAudio)setDuration(18);
 updateDirector();
 engine.setOptions({captions:makeCaptions($('script').value,duration)});
 time=0;render();
 setStatus('V14: реакции персонажей и плавная мимика. Сцены можно посмотреть без озвучки.');
};

$('demo-v15').onclick=()=>{
 if(recording)return;stop();hasSrt=false;
 $('script').value='Двое друзей встретились в кафе и начали разговор. Первый спросил другого о случившемся. Второй внимательно посмотрел на собеседника. Они обсудили важный вопрос. Затем на экране телефона появилось сообщение. Внезапно зазвонил телефон. В тёмном переулке началась погоня. Герой оглянулся на преследователей. Наконец друзья раскрыли тайну.';
 if(!voiceAudio)setDuration(20);
 updateDirector();
 engine.setOptions({captions:makeCaptions($('script').value,duration)});
 time=0;render();
 setStatus('V15: режиссёр подобрал планы беседы, телефона и погони. Проверяй монтаж без озвучки.');
};

$('play').onclick=()=>{if(recording)return;if(time>=duration-.02)time=0;start()};$('pause').onclick=stop;
$('variation').onclick=()=>{
 if(recording||draftRestoring)return;
 variation=crypto.getRandomValues(new Uint32Array(1))[0];
 stop();updateDirector();render();queueDraft();
};
$('director-plan').onclick=event=>{
 const button=event.target.closest('[data-scene-time]');
 if(!button||recording||draftRestoring)return;
 stop();time=Number(button.dataset.sceneTime);render();
};
$('seek').oninput=()=>{if(recording)return;const was=playing;stop();time=Number($('seek').value);render();if(was)start(time)};
let voiceLoadPending=false;
async function loadVoice(file,generated=null){
 if(!file||recording||converterBusy||voiceLoadPending)return false;
 if(file.size<80||file.size>38e6){setStatus('Нужен аудиофайл от 80 байт до 38 МБ');return false;}
 const uploadId=++voiceUploadId;voiceLoadPending=true;voiceFile=null;voiceMetrics=null;stop();engine.setOptions({voiceEnvelope:null});
 if(sourceUrl)URL.revokeObjectURL(sourceUrl);
 sourceUrl=URL.createObjectURL(file);const audio=new Audio();voiceAudio=audio;audio.preload='auto';
 let timer;
 try{
  const metadata=await new Promise(resolve=>{
   const finish=ok=>{clearTimeout(timer);audio.onloadedmetadata=null;audio.onerror=null;resolve(ok);};
   audio.onloadedmetadata=()=>finish(true);audio.onerror=()=>finish(false);
   timer=setTimeout(()=>finish(false),12000);audio.src=sourceUrl;audio.load();
  });
  if(!metadata||uploadId!==voiceUploadId||!Number.isFinite(audio.duration)||audio.duration<6||audio.duration>60)throw Error('Нужна читаемая озвучка длительностью 6–60 секунд');
  voiceFile=file;narration=generated;setDuration(generated?.duration??Math.min(60,Math.ceil(audio.duration*10)/10));
  engine.setOptions({captions:makeCaptions($('script').value,duration)});
  let ctx,decodeTimer;
  try{
   ctx=new(window.AudioContext||window.webkitAudioContext)();
   const decoded=await Promise.race([file.arrayBuffer().then(b=>ctx.decodeAudioData(b)),new Promise((_,reject)=>{decodeTimer=setTimeout(()=>reject(Error('Audio analysis timeout')),10000);})]);
   const envelope=waveformEnvelope(decoded);
   if(uploadId===voiceUploadId&&envelope.length){voiceMetrics=window.MotionAudioMixer?.measure(decoded)||null;engine.setOptions({voiceEnvelope:envelope});}
  }catch{}finally{clearTimeout(decodeTimer);if(ctx)ctx.close().catch(()=>{});}
  if(uploadId!==voiceUploadId)return false;
  setStatus('Голос загружен. '+(engine.options.voiceEnvelope?.length?'Движение рта по громкости готово.':'Анализ рта недоступен; озвучка сохранена.'));
  render();return true;
 }catch(error){
  if(uploadId===voiceUploadId){voiceFile=null;narration=null;voiceAudio=null;audio.removeAttribute('src');audio.load();if(sourceUrl)URL.revokeObjectURL(sourceUrl);sourceUrl=null;setStatus(String(error.message||error));}
  return false;
 }finally{clearTimeout(timer);voiceLoadPending=false;if(!draftRestoring)queueDraft();}
}
$('voice').onchange=e=>loadVoice(e.target.files?.[0]);
$('srt').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;if(f.size>500000){setStatus('SRT слишком большой');return}const lines=readSrt(await f.text());if(!lines.length){setStatus('В SRT не найдены подходящие таймкоды');return}hasSrt=true;engine.setOptions({captions:lines});setStatus(`Загружено титров: ${lines.length}. Используются точные таймкоды.`);render();queueDraft()};
function runPreflight(){
 const recovery=window.MotionQuality.repair(engine.options.plan,{
  captions:engine.options.captions||[],style:$('theme').value,
  transitionStyle:$('cuts').value,depthMotion:engine.options.depthMotion,cinemaGrade:engine.options.cinemaGrade,characterStyle:engine.options.characterStyle,realisticPilot:engine.options.realisticPilot===true,gaitExperiment:engine.options.gaitExperiment===true,voiceDuration:voiceAudio?.duration||null,
  voiceEnvelope:engine.options.voiceEnvelope||null
 });
 const report=recovery.report;
 if(recovery.repairs.length)engine.setOptions({plan:recovery.plan});
 window.__motionLastQA=report;
 $('qaReport').style.display='block';
 $('qaReport').textContent=window.MotionQuality.summary(report)+
  (recovery.repairs.length?'\nАвтоматически исправлены сцены: '+recovery.repairs.map(x=>x.scene).join(', '):recovery.attempts>1?'\nПовторная проверка не пройдена; исходный план сохранён.':'')+
  '\nСистема проверяет тайминги, наличие содержательных кадров и технические сбои; она не оценивает художественный уровень.';
 return report;
}
$('qaCheck').onclick=async()=>{
 if(recording||!(await ensureAssets()))return;
 stop();updateDirector();
 if(!hasSrt)engine.setOptions({captions:makeCaptions($('script').value,duration)});
 const report=runPreflight();
 setStatus(report.ok?'Техническая проверка сцен завершена.':'Исправь ошибки из отчёта перед экспортом.');
 render();
};
function createScreenGuard({request,visible,note=()=>{}}){
 let enabled=false,pending=false,lock=null,epoch=0;
 async function refresh(){
  if(!enabled||!visible()||pending||lock&&!lock.released)return;
  if(!request){note('Удержание экрана не поддерживается. Оставь вкладку открытой.');return;}
  const generation=epoch;pending=true;
  try{const next=await request();if(!enabled||generation!==epoch||!visible()){await next.release().catch(()=>{});return;}lock=next;note('Экран удерживается включённым.');next.addEventListener?.('release',()=>{if(lock===next){lock=null;if(enabled)note('Удержание экрана снято браузером.');}},{once:true});}
  catch{if(enabled)note('Браузер не разрешил удерживать экран. Оставь вкладку открытой.');}
  finally{pending=false;if(enabled&&generation!==epoch&&visible())void refresh();}
 }
 return {start(){enabled=true;epoch++;void refresh();},refresh,stop(){enabled=false;epoch++;const old=lock;lock=null;if(old)void old.release().catch(()=>{});note('');}};
}
let converterBusy=false,offlineBusy=false,mp4Url=null,pendingMix=null,nativeFrames=null;
const screenGuard=createScreenGuard({request:navigator.wakeLock?.request?()=>navigator.wakeLock.request('screen'):null,visible:()=>!document.hidden,note:s=>{$('exportGuard').textContent=s;}});
const lockedIds=['script','theme','hero','cuts','depth','characterStyle','cinemaGrade','sceneLabels','dur','quality','voiceMix','musicStyle','sfx','voice','srt','resumeRender','discardRender','apply','reset','demo-v8','demo-v14','demo-v15','play','pause','seek','qaCheck','draftRestore','draftClear','batchProof','batchSix','batchTen','batchAll','voicePipeline','narrateMP4','narrationVoice','topic','topicGenre','topicDraft','topicMP4','variation','export','autoMP4','offlineExport'];
function lockExportControls(){const states=lockedIds.map(id=>$(id)).filter(Boolean).map(el=>[el,el.disabled]);for(const [el] of states)el.disabled=true;return ()=>{for(const [el,was] of states)el.disabled=was;};}
async function waitVisible(){if(!document.hidden)return;setStatus('Экспорт приостановлен: вернись во вкладку Studio.');while(document.hidden&&!cancelRequested)await new Promise(r=>setTimeout(r,250));}
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(recording&&!offlineBusy){cancelRequested=true;stop();if(recorder?.state==='recording')recorder.stop();setStatus('Запись отменена при сворачивании: используй покадровый экспорт.');}else if(offlineBusy)setStatus('Вкладка скрыта; покадровый экспорт продолжится после возврата.');}else if(recording||converterBusy)void screenGuard.refresh();});
window.addEventListener('beforeunload',event=>{if(recording||converterBusy){event.preventDefault();event.returnValue='';}});

async function exportOffline(autoMP4=false,expected=null,recovery=null){
 if(recording||offlineBusy||converterBusy||voiceLoadPending||draftRestoring)return false;
 const completeRecovery=!!recovery?.state&&recovery.state.chunks.length===recovery.state.count;
 if(!completeRecovery&&!recovery&&!(await ensureAssets()))return false;
 if(recording||offlineBusy||converterBusy||voiceLoadPending||draftRestoring)return false;
 if(expected&&(normalizeText($('script').value)!==expected.script||$('access').value.trim()!==expected.key||voiceFile!==expected.file)){setStatus('Данные проекта изменились, экспорт остановлен.');return false;}
 const accessSnapshot=$('access').value.trim(),voiceSnapshot=recovery?recovery.voice:voiceFile,musicSnapshot=recovery?recovery.music:$('musicStyle')?.value||'auto',sfxSnapshot=recovery?recovery.sfx:$('sfx').value,mixPreset=recovery?recovery.preset:$('voiceMix').value;
 if(!recovery&&!generatedVoiceMatches()){setStatus('Сценарий или длительность изменились. Озвучь сценарий заново или загрузи новую дорожку.');return false;}
 if(!recovery&&voiceAudio&&!voiceSnapshot){setStatus('Дождись проверки длительности озвучки.');return;}
 if(autoMP4&&accessSnapshot.length<24){setStatus('Для готового MP4 введи код доступа к Studio.');$('access').focus();return}
 const prior=await draftIO('readonly',s=>s.get('inProgress'));if(recording||offlineBusy||converterBusy||voiceLoadPending||draftRestoring)return false;
 if(!recovery&&prior.value?.state){setStatus('Есть незавершённый экспорт. Продолжи или удали его отдельной кнопкой.');return false;}
 stop();if(!recovery)updateDirector();
 if(!recovery&&!hasSrt)engine.setOptions({captions:makeCaptions($('script').value,duration)});
 const report=recovery?{ok:true}:runPreflight();if(!report.ok){setStatus('Экспорт остановлен: '+report.errors.slice(0,2).join('; '));return}
 offlineBusy=true;recording=true;cancelRequested=false;const unlock=lockExportControls();screenGuard.start();
 $('offlineExport').disabled=true;$('autoMP4').disabled=true;$('export').disabled=true;$('cancel').disabled=false;$('mp4').disabled=true;
 if(activeUrl){URL.revokeObjectURL(activeUrl);activeUrl=null}if(mp4Url){URL.revokeObjectURL(mp4Url);mp4Url=null}recorded=null;recordedVoice=null;pendingMix=null;$('result').replaceChildren();
 try{
  const width=recovery?recovery.width:Number($('quality').value)===1080?1080:720,exportDuration=recovery?recovery.duration:duration;
  const options=recovery?recovery.options:JSON.parse(JSON.stringify(engine.options));
  const job={version:1,engineVersion:window.MotionOfflineExport.version,width,duration:exportDuration,options,voice:voiceSnapshot,music:musicSnapshot,sfx:sfxSnapshot,preset:mixPreset,autoMP4};
  const exportEngine=completeRecovery?{options}:new window.MotionEngine(document.createElement('canvas'),options);
  const exportStarted=performance.now();
  const result=await window.MotionOfflineExport.render(exportEngine,{duration:exportDuration,width,fps:30,cancelled:()=>cancelRequested,beforeFrame:waitVisible,resume:recovery?.state||null,
   onCheckpoint:async state=>{const saved=await draftIO('readwrite',s=>s.put({...job,state},'inProgress'));draftNote(saved.ok?'Точка восстановления: '+state.chunks.length+' / '+state.count+' кадров.':'Локальная точка не сохранена: недостаточно места или хранилище недоступно.');if(saved.ok)$('resumeRender').hidden=$('discardRender').hidden=false;},
   onProgress:(done,total)=>{const elapsed=(performance.now()-exportStarted)/1000;setStatus('Покадровая отрисовка: '+done+' / '+total+' · прошло '+Math.floor(elapsed)+' с');$('progress').firstElementChild.style.width=(done/total*100)+'%'}});
  if(cancelRequested)return;
  recorded=result.blob;nativeFrames=result.count;recordedVoice=null;recordFormat='webm';activeUrl=URL.createObjectURL(recorded);
  const a=document.createElement('a');a.href=activeUrl;a.download='golosovaya-offline-'+Date.now()+'.webm';a.textContent='Скачать видео без звука (WebM)';$('result').append(a);$('result').style.display='block';$('mp4').disabled=true;
  setStatus('Созданы все '+result.count+' кадров, '+result.fps+' FPS, '+result.width+'×'+result.height+'. '+(voiceSnapshot?'Голос будет добавлен при конвертации MP4.':'WebM без звука. MP4 доступен через конвертацию.'));
  if(result.quality){$('qaReport').style.display='block';$('qaReport').textContent+='\nПроверено при экспорте: '+result.quality.checkedFrames+' / '+result.count+' кадров. '+(result.quality.warnings.length?'Замечания: '+result.quality.warnings.join('; '):'Критических дефектов нет.');}
  if(voiceSnapshot||musicSnapshot!=='off'||sfxSnapshot!=='off'){
   pendingMix={voice:voiceSnapshot,plan:exportEngine.options.plan,duration:result.count/result.fps,music:musicSnapshot,sfx:sfxSnapshot,preset:mixPreset,voiceEnvelope:exportEngine.options.voiceEnvelope};
  }
  // Commit the video before any fallible audio or network step.
  const completeSaved=await saveCheckpoint({video:recorded,audio:null,mix:pendingMix,format:'webm'});if(completeSaved){const deleted=await draftIO('readwrite',s=>s.delete('inProgress'));if(deleted.ok)$('resumeRender').hidden=$('discardRender').hidden=true;}$('mp4').disabled=false;
  if(cancelRequested){setStatus('Видео сохранено. Сведение и MP4 можно продолжить отдельно.');return false;}
  if(!await finishPendingMix())return false;
  if(cancelRequested){setStatus('Видео и подготовленный звук сохранены. MP4 можно создать отдельно.');return false;}
  if(autoMP4){$('cancel').disabled=true;return await convertMP4(accessSnapshot,true)}
  return true;
 }catch(e){if(!recorded){setStatus(cancelRequested?'Покадровый экспорт отменён.':'Ошибка покадрового экспорта: '+String(e.message||e).slice(0,180));}else{$('mp4').disabled=false;setStatus('Кадры сохранены. Не удалось завершить экспорт: '+String(e.message||e).slice(0,160));}return false;}
 finally{offlineBusy=false;recording=false;screenGuard.stop();unlock();$('offlineExport').disabled=false;$('autoMP4').disabled=false;$('export').disabled=false;$('cancel').disabled=true;await refreshResume();render()}
}
// Browser-local acceptance suite: same planner, QA and frame exporter as
// the ordinary Studio button. No backend compute or Actions minutes required.
const batchCases=[["history","В архиве историк нашёл секретное письмо. Он прочитал письмо и задумался. В переулке незнакомец передал ему ключ. На заводе рабочие трудились."],["mystery","В старом подвале детектив осмотрел комнату. На улице начался дождь. Он увидел незнакомца и испугался. В переулке началась погоня."],["science","В лаборатории учёный изучал образец. Он записал результаты. В аудитории студенты слушали объяснение. Учёный показал книгу."],["technology","В серверной программист работал за компьютером. В офисе коллеги обсуждали проект. Инженер передал молоток механику в гараже."],["travel","На вокзале люди ждали поезд. Путешественник шёл по мосту. В горах фотограф фотографировал. На пляже он встретил друга."],["friendship","В кафе два друга встретились. Они пожали руки. Друг вручил ему подарок. На площади друзья дали пять."],["education","В школе ученики сидели на уроке. В библиотеке студент читал книгу. Учитель объяснял задачу. Ученики аплодировали."],["sport","В спортзале спортсмен разминался. Он прыгнул. На улице он побежал. Зрители аплодировали в театре."],["work","На складе рабочие переносили ящик. В мастерской механик работал молотком. В офисе сотрудники собрались на совещание. Начальник передал книгу."],["nature","В лесу фотограф шёл по тропинке. Поднялся туман. На набережной он смотрел на воду. Наступил закат."],["clinic","В больнице врач осмотрел пациента. Он записывал результаты. Врач объяснял лечение."],["cooking","На рынке повар купил продукты. На кухне он готовил обед. Он пил чай."],["reporting","В музее репортёр фотографировал. Он записал заметки. В редакции коллеги обсуждали проект."],["village","В деревне школьник шёл по дороге. Начался снег. Он открыл дверь дома."],["transport","В метро пассажиры стояли в очереди. На станции человек посмотрел на часы. Он побежал."],["holiday","В гостинице путешественник читал книгу. Он позвонил другу. В ресторане они чокнулись."],["teamwork","В порту рабочие трудились. На мосту друзья вместе несли ящик. Они остановились."],["music","В театре музыкант играл на гитаре. Зрители аплодировали. Он поклонился."],["expedition","В пустыне исследовательница шла по тропинке. Поднялся ветер. Она присела."],["aviation","В аэропорту пилот отдал честь. Он передал книгу инженеру. В гараже механик осмотрел предмет."]];
let batchLinks=[];
// ZIP32 store (WebM is compressed already); Blob parts avoid a giant copy.
async function batchArchive(files){
 const table=new Uint32Array(256);
 for(let i=0;i<256;i++){let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;table[i]=c>>>0;}
 const parts=[],directory=[];let offset=0,directorySize=0;
 for(const {name,blob} of files){
  const filename=new TextEncoder().encode(name);let crc=0xffffffff;
  for(let start=0;start<blob.size;start+=1048576){
   const bytes=new Uint8Array(await blob.slice(start,start+1048576).arrayBuffer());
   for(const b of bytes)crc=table[(crc^b)&255]^(crc>>>8);
  }
  crc=(crc^0xffffffff)>>>0;
  const local=new Uint8Array(30+filename.length),l=new DataView(local.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(12,0x5d78,true);l.setUint32(14,crc,true);l.setUint32(18,blob.size,true);l.setUint32(22,blob.size,true);l.setUint16(26,filename.length,true);local.set(filename,30);
  const central=new Uint8Array(46+filename.length),d=new DataView(central.buffer);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,0x5d78,true);d.setUint32(16,crc,true);d.setUint32(20,blob.size,true);d.setUint32(24,blob.size,true);d.setUint16(28,filename.length,true);d.setUint32(42,offset,true);central.set(filename,46);
  parts.push(local,blob);directory.push(central);offset+=local.length+blob.size;directorySize+=central.length;
  if(offset+directorySize>=0xffffffff)throw Error('Архив слишком большой');
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,directorySize,true);e.setUint32(16,offset,true);
 return new Blob([...parts,...directory,end],{type:'application/zip'});
}
function addDownload(parent,blob,name,label){
 const url=URL.createObjectURL(blob);batchLinks.push(url);
 const a=document.createElement('a');a.href=url;a.download=name;a.textContent=label;a.style.display='block';parent.append(a);
}
// Sample the exact rendered canvas before WebCodecs consumes it, never a
// second rendering pass. Small tiles keep Android memory usage bounded.
function makeBatchFrameSheet(engine,plan,fps){
 const samples=new Map();
 for(const scene of plan.scenes){
  const first=Math.ceil(scene.start*fps),last=Math.min(Math.round(plan.duration*fps)-1,Math.ceil(scene.end*fps)-1);
  if(last<first)continue;
  for(const part of [.25,.75]){
   const frame=Math.round(first+(last-first)*part);
   if(!samples.has(frame))samples.set(frame,{frame,scene:scene.index+1,time:frame/fps,label:String(scene.label||'')});
  }
 }
 const frames=[...samples.values()].sort((a,b)=>a.frame-b.frame);
 const sheet=document.createElement('canvas'),tileW=180,tileH=344,cols=Math.min(4,Math.max(1,frames.length));
 sheet.width=cols*tileW;sheet.height=Math.max(1,Math.ceil(frames.length/cols))*tileH;
 const ctx=sheet.getContext('2d');if(!ctx)throw Error('Canvas proof unavailable');
 ctx.fillStyle='#15171b';ctx.fillRect(0,0,sheet.width,sheet.height);
 const indexes=new Map(frames.map((f,i)=>[f.frame,i])),captured=new Set(),original=engine.draw;
 engine.draw=function(t,...args){
  const value=original.call(this,t,...args),frame=Math.round(t*fps),i=indexes.get(frame);
  if(i!==undefined&&!captured.has(frame)){
   const x=(i%cols)*tileW,y=Math.floor(i/cols)*tileH,f=frames[i];
   ctx.drawImage(this.canvas,x,y,tileW,320);
   ctx.fillStyle='#fff';ctx.font='12px sans-serif';
   ctx.fillText('Scene '+f.scene+' / '+f.time.toFixed(2)+'s',x+6,y+336,tileW-12);
   captured.add(frame);
  }
  return value;
 };
 return {restore(){engine.draw=original},async finish(){
  if(!frames.length||captured.size!==frames.length)throw Error('Incomplete frame sheet: '+captured.size+'/'+frames.length);
  const blob=await new Promise((resolve,reject)=>sheet.toBlob(b=>b?resolve(b):reject(Error('PNG encoding failed')),'image/png'));
  return {blob,frames};
 }};
}
async function runBatch(limit){
 if(recording||offlineBusy||converterBusy||draftRestoring||voiceLoadPending||!(await ensureAssets()))return;
 if(recording||offlineBusy||converterBusy||draftRestoring||voiceLoadPending)return;
 stop();offlineBusy=true;recording=true;cancelRequested=false;const unlock=lockExportControls();screenGuard.start();
 const controls=['offlineExport','autoMP4','export','batchProof','batchSix','batchTen','batchAll','mp4','qaCheck'].filter(id=>$(id));
 const disabled=controls.map(id=>[id,$(id).disabled]);
 for(const [id] of disabled)$(id).disabled=true;$('cancel').disabled=false;
 const out=$('batchResult');out.replaceChildren();for(const url of batchLinks)URL.revokeObjectURL(url);batchLinks=[];
 const batchStyle=['3d','asset3d'].includes(selected3D())?selected3D():'graphic',batchReal=realOptions();
 const results=[],files=[],started=Date.now(),selected=limit===3?batchCases.filter(x=>['technology','nature','history'].includes(x[0])):batchCases.slice(0,limit);
 try{
  if(!window.VideoEncoder||!window.VideoFrame)throw Error('Для пакетного теста нужен Chrome с WebCodecs');
  for(const [idx,[id,script]] of selected.entries()){
   if(cancelRequested)break;
   const row=document.createElement('p');row.textContent=(idx+1)+'/'+selected.length+' · '+id;out.append(row);
   const clock=performance.now();
   try{
    const plan=window.MotionDirector.create(script,12,{graphic:true});
    const captions=makeCaptions(script,12,plan);
    const recovery=window.MotionQuality.repair(plan,{captions,style:'amber',characterStyle:batchStyle,...batchReal,transitionStyle:'auto',depthMotion:true,cinemaGrade:'cinema'});
    if(!recovery.report.ok)throw Error('QA: '+recovery.report.errors.join('; '));
    const testEngine=new window.MotionEngine(document.createElement('canvas'),{duration:12,style:'amber',characterStyle:batchStyle,...batchReal,plan:recovery.plan,captions,transitionStyle:'auto',depthMotion:true,cinemaGrade:'cinema'});
    const proof=makeBatchFrameSheet(testEngine,recovery.plan,30);
    let result;
    try{result=await window.MotionOfflineExport.render(testEngine,{duration:12,width:720,fps:30,cancelled:()=>cancelRequested,beforeFrame:waitVisible,
     onProgress:(done,total)=>{setStatus('Тест '+(idx+1)+'/'+selected.length+' · '+id+' · '+done+'/'+total);$('progress').firstElementChild.style.width=((idx+done/total)/selected.length*100)+'%'}});}
    finally{proof.restore();}
    if(batchStyle==='3d'&&testEngine._rendererUsed!=='webgl-3d-v1')throw Error('3D renderer not used');
    if(batchStyle==='asset3d'&&testEngine._rendererUsed!=='three-asset-v1')throw Error('Asset renderer not used');
    if(result.count!==360||result.width!==720||result.height!==1280||result.fps!==30||!result.blob.size)throw Error('Неверные параметры результата');
    files.push({name:'studio-'+id+'.webm',blob:result.blob});
    addDownload(out,result.blob,'studio-'+id+'.webm','Скачать '+id+' · '+(result.blob.size/1048576).toFixed(1)+' МБ');
    results.push({id,script,ok:true,renderer:testEngine._rendererUsed,rendererVersion:batchStyle==='asset3d'?window.StudioAsset3D?.version:batchStyle==='3d'?window.Motion3D?.version:null,realistic:batchReal.realisticPilot,lensMode:testEngine._lensMode||null,frames:result.count,width:result.width,height:result.height,fps:result.fps,codec:result.codec,bytes:result.blob.size,ms:Math.round(performance.now()-clock),qa:recovery.report,frameQuality:result.quality,encoderMetrics:result.metrics,plan:recovery.plan});
    row.textContent+=' — готово';
    try{
     const visual=await proof.finish();
     const name='studio-'+id+'-frames.png';
     files.push({name,blob:visual.blob});
     addDownload(out,visual.blob,name,'Кадры '+id+' · '+visual.frames.length);
     const entry=results[results.length-1];entry.visualProof={file:name,frames:visual.frames,source:'exact pre-encode Studio canvas'};
    }catch(e){results[results.length-1].visualProofError=String(e.message||e);}
    finally{proof.restore();}
   }catch(e){results.push({id,script,ok:false,error:String(e.message||e)});row.textContent+=' — '+String(e.message||e).slice(0,220);}
   await new Promise(resolve=>setTimeout(resolve,0));
  }
 }catch(e){results.push({ok:false,error:String(e.message||e)});}
 finally{
  const ok=results.filter(x=>x.ok).length;
  const reportBlob=new Blob([JSON.stringify({source:location.origin,started:new Date(started).toISOString(),duration:12,expected:selected.length,ok,cancelled:cancelRequested,results},null,2)],{type:'application/json'});
  addDownload(out,reportBlob,'studio-batch-report.json','Скачать отчёт тестирования');
  files.push({name:'studio-batch-report.json',blob:reportBlob});
  if(ok){
   try{setStatus('Упаковка готовых файлов…');const zip=await batchArchive(files);addDownload(out,zip,'studio-batch-'+ok+'.zip','Скачать все '+ok+' роликов и отчёт одним ZIP');}
   catch(e){const p=document.createElement('p');p.textContent='Архив недоступен: '+String(e.message||e)+'. Отдельные файлы сохранены.';out.append(p);}
  }
  offlineBusy=false;recording=false;screenGuard.stop();for(const [id,value] of disabled)$(id).disabled=value;unlock();$('cancel').disabled=true;
  setStatus('Пакетный тест: '+ok+'/'+selected.length+' экспортов'+(cancelRequested?' · остановлен':'')+'. Готовые файлы и отчёт ниже.');
 }
}
$('batchProof').onclick=()=>runBatch(3);
if($('batchSix'))$('batchSix').onclick=()=>runBatch(6);
if($('batchTen'))$('batchTen').onclick=()=>runBatch(10);
$('batchAll').onclick=()=>runBatch(20);
let voicePipelineController=null;
const voicePipelineNote=s=>{$('voicePipelineStatus').textContent=s;};
$('voicePipelineCancel').onclick=()=>voicePipelineController?.abort();
$('voicePipeline').onclick=async()=>{
 if(voicePipelineController||recording||offlineBusy||converterBusy)return;
 const key=$('access').value.trim(),script=normalizeText($('script').value);
 if(key.length<24||!script){voicePipelineNote('Введите код доступа и сценарий.');return;}
 const tab=window.open('about:blank','_blank');if(!tab){voicePipelineNote('Разрешите открытие новой вкладки для передачи голоса.');return;}
 tab.opener=null;
 const ctrl=new AbortController(),signal=ctrl.signal;voicePipelineController=ctrl;
 $('voicePipeline').disabled=true;$('voicePipelineCancel').disabled=false;
 const pause=()=>new Promise(resolve=>setTimeout(resolve,1800));let issuedTicket=null,received=false,transientFailures=0;
 try{
  const projectId=crypto.randomUUID(),headers={'x-video-access':key},query='?projectId='+encodeURIComponent(projectId);
  const issue=await fetch('/api/video/voice-handoff/create'+query+'&mode=motion',{method:'POST',headers,signal,cache:'no-store'});
  if(!issue.ok)throw Error('Не удалось открыть канал передачи: HTTP '+issue.status);
  const grant=await issue.json();if(!/^[a-f0-9]{64}$/.test(grant.ticket))throw Error('Некорректное разрешение');
  issuedTicket=grant.ticket;const target=new URL('/voice-handoff.html',location.origin);target.hash=new URLSearchParams({ticket:grant.ticket,script,mode:'motion'}).toString();
  tab.location.href=target.href;
  voicePipelineNote('Создайте озвучку в Голосовой и передайте её через открывшуюся вкладку. Studio автоматически продолжит после получения файла.');
  const end=Date.now()+Math.min(1800,Number(grant.expiresInSeconds)||1800)*1000;
  let file=null;
  while(Date.now()<end&&!signal.aborted){
   let res;try{res=await fetch('/api/video/voice-handoff/motion-voice'+query,{headers,signal,cache:'no-store'});}catch(error){if(signal.aborted||++transientFailures>5)throw error;voicePipelineNote('Связь прервалась. Повторяем получение озвучки…');await pause();continue;}
   if([429,502,503,504].includes(res.status)){if(++transientFailures>5)throw Error('Сервер временно недоступен');await pause();continue;}
   transientFailures=0;if(res.status===202){await pause();continue;}
   if(!res.ok)throw Error('Получение голоса: HTTP '+res.status);
   const blob=await res.blob();if(blob.size<80||blob.size>38e6)throw Error('Неверный размер голоса');
   file=new File([blob],'golosovaya-voice',{type:blob.type});received=true;break;
  }
  if(signal.aborted)throw Error('Ожидание отменено');
  if(!file)throw Error('Срок действия передачи истёк');
  if(normalizeText($('script').value)!==script||$('access').value.trim()!==key)throw Error('Сценарий или код изменились. Запустите передачу заново.');
  if(recording||offlineBusy||converterBusy)throw Error('Другой экспорт уже выполняется');
  voicePipelineNote('Голос получен. Проверяем длительность и строим сцены.');
  if(!(await loadVoice(file))||voiceFile!==file)throw Error('Не удалось прочитать озвучку (нужно 6–60 секунд)');
  if(draftEnabled)await saveDraft();
  if(signal.aborted)throw Error('Ожидание отменено');
  if(normalizeText($('script').value)!==script)throw Error('Сценарий изменился');
  $('voicePipelineCancel').disabled=true;
  voicePipelineNote('Озвучка подключена. Начинается экспорт; прогресс отображается ниже.');
  const completed=await exportOffline(true,{script,key,file});
  voicePipelineNote(completed===true?'Готовый MP4 доступен в результатах.':'Проверьте состояние экспорта и отчёт.');
 }catch(e){voicePipelineNote(signal.aborted?'Ожидание отменено.':String(e.message||e).slice(0,180));}
 finally{if(issuedTicket&&!received)fetch('/api/video/voice-handoff/cancel',{method:'POST',headers:{'x-video-access':key,'x-voice-handoff':issuedTicket},cache:'no-store'}).catch(()=>{});voicePipelineController=null;$('voicePipeline').disabled=false;$('voicePipelineCancel').disabled=true;}
};
async function fetchWhenAvailable(url,options){
 for(const delay of [1000,2000,4000,8000,0]){
  options.signal?.throwIfAborted();
  const response=await fetch(url,options);
  if(response.status!==409||delay===0)return response;
  await response.body?.cancel();
  setStatus('Сервер завершает предыдущую задачу. Повторяем автоматически…');
  await new Promise(resolve=>setTimeout(resolve,delay));
 }
}
function validNarrationClock(timeline,count,seconds){
 return Array.isArray(timeline)&&count>=3&&count<=18&&timeline.length===count&&timeline.every((cue,i)=>
  cue&&
  Number.isFinite(cue.start)&&Number.isFinite(cue.end)&&Number.isFinite(cue.cut)&&
  Math.abs(cue.start-(timeline[i-1]?.cut??0))<.001&&cue.end>cue.start&&cue.cut>=cue.end&&
  cue.cut<=seconds+.001)&&Math.abs(timeline.at(-1).cut-seconds)<.001;
}
async function narrateAndExport(){
 if(recording||offlineBusy||converterBusy||draftRestoring||voiceLoadPending||voicePipelineController)return;
 const key=$('access').value.trim(),script=normalizeText($('script').value);
 if(key.length<24){setStatus('Для озвучки и MP4 введи код доступа к Studio.');$('access').focus();return;}
 if(script.length<40||script.length>1400){setStatus('Введи сценарий от 40 до 1400 символов.');$('script').focus();return;}
 const seconds=Math.round((Math.min(60,Math.max(6,Number($('dur').value)||18)))*30)/30;
 const voices=new Map(),choice=$('narrationVoice').value;
 const plan=window.MotionDirector.create(script,seconds,{graphic:true,variation});
 const segments=plan.scenes.map(scene=>{
  const cue=scene.semantic, speaking=['question','reply','speak'].includes(cue?.dialogue);
  if(choice==='dialogue'&&speaking&&!voices.has(cue.actor))voices.set(cue.actor,voices.size%2?'ru+f3':'ru+m3');
  return {text:scene.text,voice:choice==='dialogue'?(speaking?voices.get(cue.actor):'ru'):choice};
 });
 stop();const unlock=lockExportControls();
 let file;
 try{
  setStatus('Создаём озвучку и измеряем длительность реплик…');
  const response=await fetchWhenAvailable('/api/video/motion-lab/narrate',{method:'POST',headers:{'Content-Type':'application/json','x-video-access':key},
   body:JSON.stringify({seconds,segments}),signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw Error((await response.json().catch(()=>null))?.error||'HTTP '+response.status);
  const timeline=JSON.parse(response.headers.get('x-studio-narration-timeline'));
  if(!validNarrationClock(timeline,segments.length,seconds))throw Error('Неверные таймкоды реплик');
  if($('access').value.trim()!==key)throw Error('Код доступа изменился. Запусти генерацию заново.');
  file=new File([await response.blob()],'studio-narration.wav',{type:'audio/wav'});
  if(!await loadVoice(file,{script,duration:seconds,timeline}))throw Error('Не удалось прочитать озвучку');
  hasSrt=false;$('srt').value='';$('voice').value='';
  engine.setOptions({captions:makeCaptions(script,duration)});
  await saveDraft();
 }catch(error){setStatus('Озвучка: '+String(error.message||error).slice(0,180));return;}
 finally{unlock();}
 return await exportOffline(true,{key,script,file});
}
$('narrateMP4').onclick=narrateAndExport;
async function writeFromTopic(exportVideo){
 if(recording||offlineBusy||converterBusy||draftRestoring||voiceLoadPending||voicePipelineController)return;
 const key=$('access').value.trim(),topic=$('topic').value.trim(),seconds=Number($('dur').value);
 if(key.length<24){setStatus('Введи код доступа к Studio.');$('access').focus();return;}
 if(topic.length<6){setStatus('Введи тему от 6 до 300 символов.');$('topic').focus();return;}
 stop();const unlock=lockExportControls();
 try{
  setStatus('Локальная модель пишет сценарий…');
  const response=await fetchWhenAvailable('/api/video/motion-lab/script',{
   method:'POST',headers:{'Content-Type':'application/json','x-video-access':key},
   body:JSON.stringify({topic,genre:$('topicGenre').value,seconds}),signal:AbortSignal.timeout(140000)
  });
  const result=await response.json();
  if(!response.ok||typeof result.script!=='string')throw Error(result.error||'Недоступен локальный сценарист');
  if(key!==$('access').value.trim())throw Error('Код доступа изменился. Повтори генерацию.');
  $('script').value=result.script;hasSrt=false;$('srt').value='';
  updateDirector();engine.setOptions({captions:makeCaptions(result.script,duration)});
  time=0;render();await saveDraft();
  setStatus('Сценарий создан. Проверь факты и формулировки перед публикацией.');
 }catch(error){setStatus('Сценарий: '+String(error.message||error).slice(0,180));return;}
 finally{unlock();}
 if(exportVideo)await narrateAndExport();
}
$('topicDraft').onclick=()=>writeFromTopic(false);
$('topicMP4').onclick=()=>writeFromTopic(true);
fetch('/health').then(response=>response.ok&&response.json()).then(capabilities=>{
 if(capabilities?.motionTopic)$('topicPanel').hidden=false;
}).catch(()=>{});
$('offlineExport').onclick=()=>exportOffline(false);
$('autoMP4').onclick=()=>exportOffline(true);
$('export').onclick=async()=>{if(recording||offlineBusy||converterBusy||draftRestoring||voiceLoadPending||!(await ensureAssets()))return;if(recording||offlineBusy||converterBusy||draftRestoring||voiceLoadPending)return;if(!generatedVoiceMatches()){setStatus('Обнови озвучку после изменения сценария или длительности.');return;}if(!('MediaRecorder'in window)||!canvas.captureStream){setStatus('Браузер не поддерживает запись Canvas. Попробуй Chrome на Android или компьютере.');return}
 stop();updateDirector();
 if(!hasSrt)engine.setOptions({captions:makeCaptions($('script').value,duration)});
 const report=runPreflight();
 if(!report.ok){setStatus('Экспорт остановлен: '+report.errors.slice(0,2).join('; '));return}
 cancelRequested=false;recordedFrames=0;
 const outputWidth=Number($('quality').value)===1080?1080:720;
 engine.setResolution(outputWidth,Math.round(outputWidth*16/9));recording=true;const unlock=lockExportControls();screenGuard.start();time=0;render();$('export').disabled=true;$('cancel').disabled=false;$('mp4').disabled=true;
 if(activeUrl){URL.revokeObjectURL(activeUrl);activeUrl=null}recorded=null;recordedVoice=null;pendingMix=null;nativeFrames=null;
 let ctx,dest,mic,stream,combined,exportVoice=null,toneNodes=[];
 try{
  const browserFmt=['video/mp4;codecs=avc1.420028,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(x=>MediaRecorder.isTypeSupported(x));
  if(!browserFmt)throw Error('MediaRecorder не поддерживает доступные видеокодеки');
  recordFormat=browserFmt.startsWith('video/mp4')?'mp4':'webm';
  stream=canvas.captureStream(30);
  ctx=new(window.AudioContext||window.webkitAudioContext)();await ctx.resume();dest=ctx.createMediaStreamDestination();
  // Offline synthesized ambient soundtrack (no copyrighted tracks and no model calls).
  const startAudio=ctx.currentTime+.05;
  // V11: one protected sum with independent voice, FX, and music busses.
  // The voice envelope attenuates the soundtrack only while speech is active.
  const mix=window.MotionAudioMixer.build(ctx,dest,duration,{
    startAt:startAudio,voiceEnvelope:voiceAudio?engine.options.voiceEnvelope:null,
    metrics:voiceMetrics,preset:$('voiceMix').value
  });
  // Storyboard -> original sound design -> same recording mixer as narration.
  // Quieter behind narration; accents remain optional for the customer.
  const soundEvents=window.MotionSoundscape.events(engine.options.plan,duration);
  window.MotionSoundscape.schedule(ctx,mix.fx,soundEvents,startAudio,
   {level:$('sfx').value,voiceOn:false});
  for(const [j,f] of [110,164.81,220,329.63].entries()){
   const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=j%2?'triangle':'sine';osc.frequency.value=f;
   gain.gain.setValueAtTime(0,startAudio);gain.gain.linearRampToValueAtTime(j===0?.024:.006,startAudio+.2);gain.gain.setValueAtTime(j===0?.024:.006,startAudio+duration-.3);gain.gain.linearRampToValueAtTime(0,startAudio+duration);
   osc.connect(gain).connect(mix.music);osc.start(startAudio);osc.stop(startAudio+duration+.05);toneNodes.push(osc);
  }
  if(voiceAudio){voiceAudio.pause();exportVoice=new Audio(sourceUrl);exportVoice.preload='auto';exportVoice.currentTime=0;mic=ctx.createMediaElementSource(exportVoice);mic.connect(mix.voiceInput)}
  const vtrack=stream.getVideoTracks()[0];const atrack=dest.stream.getAudioTracks()[0];combined=new MediaStream([vtrack,atrack]);
  const safeBitrate=Math.max(1_800_000,Math.min(5_000_000,Math.floor(27*1024*1024*8/duration-160_000)));
  recorder=new MediaRecorder(combined,{mimeType:browserFmt,videoBitsPerSecond:safeBitrate,audioBitsPerSecond:128000});const chunks=[];
  const done=new Promise((resolve,reject)=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onstop=()=>resolve(new Blob(chunks,{type:browserFmt}));recorder.onerror=e=>reject(new Error('Ошибка MediaRecorder'))});
  recorder.start(250);setStatus('Идёт запись. Не сворачивай вкладку, пока видео создаётся.');
  // Browser may throttle background tabs: requestAnimationFrame records what actually draws.
  start(0,false);if(exportVoice)await exportVoice.play();
  await new Promise((resolve,reject)=>{let checker=setInterval(()=>{if(cancelRequested||!recording){clearInterval(checker);resolve()}else if(!playing||time>=duration-.01){clearInterval(checker);resolve()}},140);});
  stop();if(recorder.state!=='inactive')recorder.stop();recorded=await done;
  if(cancelRequested){recorded=null;setStatus('Запись прервана. Неполный файл не сохраняется.');return}
  if(!recorded||recorded.size<1000)throw Error('Записан пустой видеофайл');
  const expected=Math.max(1,Math.floor(duration*30)),coverage=Math.min(1,recordedFrames/expected);
  if(coverage<.45){recorded=null;throw Error('Недостаточно отрисованных кадров: '+Math.round(coverage*100)+'%. Попробуй 720p и не сворачивай вкладку.')}
  const lowFps=coverage<.85;
  if(lowFps){$('qaReport').textContent+='\nПредупреждение: отрисовано '+recordedFrames+' из '+expected+' ожидаемых кадров. Возможны рывки.';}
  setStatus(`Видео записано: ${(recorded.size/1e6).toFixed(1)} МБ.${lowFps?' Возможны пропуски кадров.':''}`);
  activeUrl=URL.createObjectURL(recorded);const name='golosovaya-motion-'+Date.now()+'.'+recordFormat;
  $('result').innerHTML='';const a=document.createElement('a');a.href=activeUrl;a.download=name;a.textContent='Скачать '+name;$('result').append(a);$('result').style.display='block';$('mp4').disabled=recordFormat==='mp4';
  if(recordFormat==='mp4')setStatus('MP4 создан прямо в браузере.'+(lowFps?' Возможны пропуски кадров.':''));
 }catch(e){setStatus('Ошибка экспорта: '+String(e.message||e).slice(0,200))}
 finally{for(const track of [...(stream?.getTracks()||[]),...(combined?.getTracks()||[])])track.stop();recording=false;screenGuard.stop();unlock();$('export').disabled=false;$('cancel').disabled=true;exportVoice?.pause();if(exportVoice)exportVoice.src='';try{await ctx?.close()}catch{};engine.setResolution(432,768);render()}
};
$('cancel').onclick=()=>{cancelRequested=true;if(offlineBusy){setStatus('Отмена покадрового экспорта…');return}stop();if(recorder?.state==='recording')recorder.stop();setStatus('Запись остановлена. Неполный файл не будет опубликован.')};
function showMp4Preview(url){
 const preview=document.createElement('video');
 preview.controls=true;preview.playsInline=true;preview.preload='metadata';
 preview.setAttribute('aria-label','Предпросмотр готового MP4');
 preview.src=url;
 $('result').append(preview);
}
async function finishPendingMix(){
 if(!pendingMix)return true;
 const request=pendingMix;setStatus('Автоматическое сведение звука…');
 try{
  const audio=await window.MotionAudioMixer.renderMix(request);
  if(!audio?.blob?.size||Math.abs(audio.seconds-request.duration)>.15||request.voice&&!audio.voice)throw Error('Не получена полная звуковая дорожка');
  recordedVoice=audio.blob;pendingMix=null;
  $('qaReport').textContent+='\nЗвуковая дорожка: '+audio.seconds.toFixed(2)+' с · нот '+audio.notes+' · эффектов '+audio.cues+' · пик '+audio.peak.toFixed(3);
  await saveCheckpoint({video:recorded,audio:recordedVoice,mix:null,format:'webm'});setStatus('Видео и звук готовы. Можно создать итоговый MP4 без повторной отрисовки.');return true;
 }catch(e){$('mp4').disabled=false;setStatus('Видео сохранено. Ошибка сведения: '+String(e.message||e).slice(0,140)+'. Повтори создание MP4 — кадры не будут отрисованы заново.');return false;}
}
async function convertMP4(key,fromExport=false){if(!recorded||recordFormat==='mp4'||converterBusy||draftRestoring||(recording&&!fromExport))return false;if(key.length<24){setStatus('Для серверной конвертации нужен действующий код доступа к Studio.');return}converterBusy=true;if(!fromExport)screenGuard.start();$('mp4').disabled=true;try{
 if(!await finishPendingMix())return false;
 setStatus('Конвертация в MP4 через FFmpeg.');
 const headers={'Content-Type':recorded.type.split(';')[0],'x-video-access':key};if(Number.isSafeInteger(nativeFrames))headers['x-studio-native-frames']=String(nativeFrames);let body=recorded;
 if(recordedVoice){headers['Content-Type']='application/octet-stream';headers['x-studio-video-bytes']=String(recorded.size);body=new Blob([recorded,recordedVoice],{type:'application/octet-stream'});}
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),315000);let res,blob;try{res=await fetchWhenAvailable('/api/video/motion-lab/convert',{method:'POST',headers,body,signal:controller.signal});
 if(!res.ok){let e=await res.json().catch(()=>({error:'HTTP '+res.status}));throw Error(e.error||e.message||('HTTP '+res.status))}blob=await res.blob();}finally{clearTimeout(timeout);}
 if(blob.size<1000)throw Error('Пустой MP4');if(!res.headers.get('x-studio-verified-frames'))throw Error('Сервер не подтвердил итоговый видеофайл');if(nativeFrames!==null&&Number(res.headers.get('x-studio-verified-frames'))!==nativeFrames)throw Error('Количество кадров не совпадает');if(recordedVoice&&res.headers.get('x-studio-verified-audio')!=='true')throw Error('Не подтверждена звуковая дорожка');if(mp4Url)URL.revokeObjectURL(mp4Url);mp4Url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=mp4Url;a.download='golosovaya-motion-'+Date.now()+'.mp4';a.textContent=recordedVoice?'Скачать готовый MP4 со звуком':'Скачать готовый MP4';$('result').append(document.createElement('div'),a);showMp4Preview(mp4Url);setStatus('MP4 проверен сервером: '+res.headers.get('x-studio-verified-size')+' · '+res.headers.get('x-studio-verified-frames')+' кадров.'+(res.headers.get('x-studio-conversion-attempts')==='2'?' Восстановлен резервным способом.':''));await saveCheckpoint({video:blob,audio:null,mix:null,format:'mp4'});recorded=blob;recordedVoice=null;pendingMix=null;recordFormat='mp4';return true;
 }catch(e){setStatus('Конвертация не выполнена: '+String(e.message||e).slice(0,200));$('mp4').disabled=false;return false;}finally{converterBusy=false;if(!fromExport)screenGuard.stop();}}
$('mp4').onclick=()=>convertMP4($('access').value.trim());
// One local working draft and one independent completed render checkpoint.
const draftFields=['theme','cinemaGrade','characterStyle','dur','quality','cuts','sceneLabels','depth','hero','script','voiceMix','musicStyle','sfx','narrationVoice','topic','topicGenre'];
let draftDb=null,draftTimer=null,draftRestoring=false,draftEnabled=false,draftRevision=0;
const draftNote=s=>{$('draftStatus').textContent=s;};
function draftOpen(){
 if(draftDb)return draftDb;
 draftDb=new Promise(resolve=>{try{
  const req=indexedDB.open('golosovaya-motion-project-v1',1);let finished=false;
  const done=db=>{if(finished){db?.close();return;}finished=true;clearTimeout(timer);resolve(db);};
  const timer=setTimeout(()=>done(null),3000);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('checkpoints'))req.result.createObjectStore('checkpoints');};
  req.onsuccess=()=>done(req.result);req.onerror=()=>done(null);req.onblocked=()=>done(null);
 }catch{resolve(null);}});return draftDb;
}
async function draftIO(mode,work){
 const db=await draftOpen();if(!db)return {ok:false};
 return new Promise(resolve=>{try{const tx=db.transaction('checkpoints',mode),store=tx.objectStore('checkpoints');const request=work(store);tx.oncomplete=()=>resolve({ok:true,value:request?.result});tx.onerror=()=>resolve({ok:false});tx.onabort=()=>resolve({ok:false});}catch{resolve({ok:false});}});
}
function captureDraft(){
 const fields={};for(const id of draftFields){const el=$(id);if(el)fields[id]=el.type==='checkbox'?el.checked:el.value;}
 const captions=hasSrt?(engine.options.captions||[]).slice(0,1000).map(c=>({start:c.start,end:c.end,text:String(c.text||'').slice(0,500)})):null;
 return {version:1,updatedAt:Date.now(),fields,voice:voiceFile||null,captions,narration,variation};
}
async function saveDraft(){
 if(draftRestoring||!draftEnabled||voiceLoadPending)return false;
 const state=captureDraft(),res=await draftIO('readwrite',s=>s.put(state,'draft'));
 draftNote(res.ok?'Черновик сохранён на устройстве.':'Не удалось сохранить черновик: проверь свободное место или настройки браузера.');return res.ok;
}
function queueDraft(){draftRevision++;if(!draftEnabled||draftRestoring)return;clearTimeout(draftTimer);draftTimer=setTimeout(saveDraft,350);}
async function saveCheckpoint(state){
 if(!state?.video||state.video.size>45*1024*1024){draftNote('Видео превышает лимит локальной копии. Скачай его сейчас.');return false;}
 const res=await draftIO('readwrite',s=>s.put({version:1,updatedAt:Date.now(),nativeFrames,...state},'result'));
 draftNote(res.ok?'Последний экспорт сохранён локально.':'Локальная копия экспорта недоступна; скачай файл сейчас.');return res.ok;
}
async function restoreDraft({automatic=false}={}){
 if(recording||converterBusy||voiceLoadPending||draftRestoring)return false;
 const revision=draftRevision;draftRestoring=true;clearTimeout(draftTimer);
 try{
  const [d,r]=await Promise.all([draftIO('readonly',s=>s.get('draft')),draftIO('readonly',s=>s.get('result'))]);
  if(!d.ok||!r.ok){draftNote('Локальное хранилище недоступно.');return false;}
  if(automatic&&revision!==draftRevision){draftNote('Сохраняем новые изменения вместо старой копии.');return false;}
  const state=d.value,checkpoint=r.value;
  if(state?.version===1){
   stop();variation=Number.isInteger(state.variation)?state.variation:0;
   for(const id of draftFields){const el=$(id),value=state.fields?.[id];if(!el||value===undefined)continue;
    if(el.type==='checkbox')el.checked=!!value;
    else if(el.tagName==='SELECT'){if([...el.options].some(o=>o.value===value))el.value=value;}
    else el.value=String(value).slice(0,id==='script'?1600:id==='topic'?300:40);
   }
   if(state.voice?.size>=80&&state.voice.size<=38e6){
    const saved=state.narration,targetDuration=$('dur').value;
    const generated=typeof saved?.script==='string'&&saved.script.length<=1400&&Number.isFinite(saved.duration)&&
     validNarrationClock(saved.timeline,saved.timeline?.length,saved.duration)?saved:null;
    await loadVoice(state.voice,generated);
    if(generated&&Number(targetDuration)!==duration)setDuration(targetDuration);
   }
   else{voiceFile=null;narration=null;voiceAudio?.pause();voiceAudio=null;if(sourceUrl)URL.revokeObjectURL(sourceUrl);sourceUrl=null;engine.setOptions({voiceEnvelope:null});setDuration($('dur').value);}
   hasSrt=Array.isArray(state.captions)&&state.captions.length>0;
   updateDirector();engine.setOptions({style:$('theme').value,captions:hasSrt?state.captions:makeCaptions($('script').value,duration)});
   if(await ensureAssets())render();
  }
  if(checkpoint?.version===1&&checkpoint.video?.size>=1000&&checkpoint.video.size<=45*1024*1024){
   if(activeUrl)URL.revokeObjectURL(activeUrl);if(mp4Url)URL.revokeObjectURL(mp4Url);mp4Url=null;
   recorded=checkpoint.video;nativeFrames=Number.isSafeInteger(checkpoint.nativeFrames)?checkpoint.nativeFrames:null;recordedVoice=checkpoint.audio||null;recordFormat=checkpoint.format==='mp4'?'mp4':'webm';pendingMix=recordFormat==='webm'&&checkpoint.mix&&Number.isFinite(checkpoint.mix.duration)&&checkpoint.mix.duration>=6&&checkpoint.mix.duration<=60?checkpoint.mix:null;
   activeUrl=URL.createObjectURL(recorded);const a=document.createElement('a');a.href=activeUrl;a.download='golosovaya-recovered.'+recordFormat;a.textContent='Скачать последний сохранённый экспорт ('+recordFormat.toUpperCase()+')'+(pendingMix?' · звук ещё не сведён':'');
   $('result').replaceChildren(a);if(recordFormat==='mp4')showMp4Preview(activeUrl);$('result').style.display='block';$('mp4').disabled=recordFormat==='mp4';
  }
  draftNote(state||checkpoint?'Локальная копия восстановлена. Последний экспорт может относиться к более ранней версии сценария.':'Сохранённого проекта пока нет.');
  return !!(state||checkpoint);
 }finally{draftRestoring=false;draftEnabled=true;if(automatic&&revision!==draftRevision)queueDraft();}
}
for(const id of draftFields){$(id)?.addEventListener('input',queueDraft);$(id)?.addEventListener('change',queueDraft);}
for(const id of ['apply','reset','demo-v8','demo-v14','demo-v15'])$(id)?.addEventListener('click',queueDraft);
async function refreshResume(){const r=await draftIO('readonly',s=>s.get('inProgress'));const exists=!!r.value?.state;$('resumeRender').hidden=$('discardRender').hidden=!exists;if(exists)$('resumeRender').textContent='Продолжить сохранённый экспорт ('+r.value.state.chunks.length+'/'+r.value.state.count+' кадров)';}
$('resumeRender').onclick=async()=>{if(recording||offlineBusy||converterBusy||draftRestoring||voiceLoadPending)return;const r=await draftIO('readonly',s=>s.get('inProgress')),job=r.value;if(!job?.state)return;try{
 if(job.version!==1||job.engineVersion!==window.MotionOfflineExport.version||!job.options?.plan||!window.MotionDirector.validate(job.options.plan))throw Error('Версия движка изменилась. Удали старую контрольную точку.');
 window.MotionOfflineExport.validateResume(job.state,{...window.MotionOfflineExport.exportSpec(job.duration,job.width,30),fps:30});
 if(job.state.chunks.length<job.state.count&&job.options.characterStyle==='asset3d'){const m=await import('./motion-assets.bundle.js');await m.prepare();if(job.options.realisticPilot)await window.StudioAsset3D.prepareRealistic();}
 await exportOffline(job.autoMP4&&$('access').value.trim().length>=24,null,job);
 }catch(e){setStatus('Восстановление: '+String(e.message||e).slice(0,180));}};
$('discardRender').onclick=async()=>{if(recording||offlineBusy||converterBusy||draftRestoring)return;if(!confirm('Удалить только незавершённый экспорт?'))return;await draftIO('readwrite',s=>s.delete('inProgress'));await refreshResume();};
$('draftRestore').onclick=()=>restoreDraft();
$('draftClear').onclick=async()=>{if(recording||converterBusy||draftRestoring||voiceLoadPending)return;if(!confirm('Удалить сохранённый черновик и последний экспорт с этого устройства?'))return;draftEnabled=false;clearTimeout(draftTimer);const res=await draftIO('readwrite',s=>s.clear());draftNote(res.ok?'Локальная копия удалена. Новые изменения снова будут сохраняться.':'Не удалось удалить локальную копию.');draftEnabled=true;await refreshResume();};
window.addEventListener('pagehide',()=>{if(draftEnabled&&!draftRestoring)saveDraft();});
updateDirector();ensureAssets().then(ok=>{if(ok)render();});restoreDraft({automatic:true}).finally(refreshResume);
})();
