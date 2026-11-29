(()=>{'use strict';
const $=id=>document.getElementById(id),canvas=$('stage'),engine=new window.MotionEngine(canvas);
let duration=18,time=0,playing=false,mark=0,raf=0,sourceUrl=null,voiceAudio=null,voiceFile=null,recordedVoice=null,voiceMetrics=null,voiceUploadId=0,recording=false,recorder=null,recorded=null,recordFormat='',activeUrl=null,hasSrt=false,previewAudioCtx=null,cancelRequested=false;
for(const actor of window.MotionEngine.characters||[]){if(actor.id<8)continue;const option=document.createElement('option');option.value=String(actor.id);option.textContent=String(actor.id+1).padStart(2,'0')+' · '+actor.name;$('hero').append(option)}
const DEMO=JSON.parse(JSON.stringify(engine.options.captions));
const selectedStyle=()=>$('characterStyle')?.value||'editorial';
const is3DStyle=style=>['3d','asset3d','realistic3d','humanv2'].includes(style);
const webGLAvailable=(()=>{try{return !!document.createElement('canvas').getContext('webgl');}catch{return false;}})();
function keepSupportedStyle(){
 if(webGLAvailable||!is3DStyle(selectedStyle()))return true;
 $('characterStyle').value='editorial';
 setStatus('На этом устройстве WebGL недоступен. Включена кинематографическая 2D-иллюстрация.');
 return false;
}
const selected3D=()=>['realistic3d','humanv2'].includes(selectedStyle())?'asset3d':selectedStyle();
const realOptions=()=>({realisticPilot:['realistic3d','humanv2'].includes(selectedStyle()),humanV2:selectedStyle()==='humanv2',gaitExperiment:['realistic3d','humanv2'].includes(selectedStyle())});
function requiredRealisticNames(plan=engine.options.plan){
 const api=window.StudioAsset3D,scenes=plan?.scenes;if(!api?.realisticAppearance||!Array.isArray(scenes)||!scenes.length)return [];
 const names=new Set(),identities=api.castDialogue(scenes),add=(variant,location,forced)=>{if(!Number.isInteger(variant))return;names.add(forced||api.realisticAppearance(variant,location).id);};
 for(const scene of scenes){
  const mode=scene.semantic?.mode||scene.mode,location=scene.location||'office';
  add(scene.variant,location,identities.get(scene.variant));
  if(['pair','dialogue','chase','group'].includes(mode))add(scene.secondaryVariant,location,identities.get(scene.secondaryVariant));
  if(mode==='group'&&window.Motion3D?.ensembleFor){for(const actor of window.Motion3D.ensembleFor(scene.group,plan.seed,scene.start,.5,scene.variant,scene.secondaryVariant))add(actor.variant,location,identities.get(actor.variant));}
  if(['station','square','park','bridge'].includes(location))for(let i=0;i<2;i++)add(((scene.variant||0)+17+i*7)%32,location);
 }
 return [...names].sort();
}
function requiredHumanV2Names(plan=engine.options.plan){
 const api=window.StudioAsset3D,scenes=plan?.scenes;if(!api?.humanV2Identity||!Array.isArray(scenes)||!scenes.length)return [];
 if(plan.geminiHumanV2Pilot===true)return [api.humanV2Identity(0,'anton')];
 const names=new Set(),identities=api.castDialogue(scenes),add=variant=>{if(Number.isInteger(variant))names.add(api.humanV2Identity(variant,identities.get(variant)));};
 for(const scene of scenes){const mode=scene.semantic?.mode||scene.mode;add(scene.variant);if(['pair','dialogue','chase','group'].includes(mode))add(scene.secondaryVariant);if(mode==='group'&&window.Motion3D?.ensembleFor)for(const actor of window.Motion3D.ensembleFor(scene.group,plan.seed,scene.start,.5,scene.variant,scene.secondaryVariant))add(actor.variant);}
 return [...names].sort();
}
function updateDirector(){
 const plan=window.MotionDirector.create($('script').value,duration,{graphic:['graphic','3d','asset3d'].includes(selected3D()),storyboard:$('storyboard').value});
 if(!window.MotionDirector.validate(plan))throw Error('Некорректный план сцены');
 plan.geminiHumanV2Pilot=selectedStyle()==='humanv2'&&Math.abs(duration-6)<.1&&$('script').value.trim().replace(/\s+/g,' ')==='Человек поднял голову, посмотрел прямо в камеру, моргнул и поднял правую руку. Затем повернул плечи и сделал шаг вперёд.';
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
 if(selectedStyle()==='humanv2'&&window.GeminiHumanV2?.compile){
  window.GeminiHumanV2.compile($('script').value,{durationSec:duration}).then(gemini=>{engine.options.geminiPlan=gemini;window.__humanV2GeminiPilot=gemini;}).catch(error=>{console.error('Human V2 Gemini plan:',error);window.__humanV2GeminiPilot={physicalQa:'BLOCKED',reason:String(error.message||error)};});
 }
 const out=$('director-plan');
 if(out){
  const actor=choice==='auto'?'автовыбор':String(Number(choice)+1).padStart(2,'0');
  out.textContent='Главный герой: '+actor+'\n'+plan.scenes.map(s=>
   `${s.index+1}. ${s.start.toFixed(1)}–${s.end.toFixed(1)}с · ${s.label} · ${s.shot||'общий'} · ${s.camera} · ${s.transition||'cut'}`
  ).join('\n');
 }
 return plan;
}

const fmt=t=>{t=Math.max(0,Math.floor(t));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
function setStatus(s){$('status').textContent=s}
let assetLoading=null;
let realisticLoading=null;
const assetDeadline=(promise,ms,label)=>Promise.race([
 promise,
 new Promise((_,reject)=>setTimeout(()=>reject(Error(label+' не загрузилась за '+Math.round(ms/1000)+' секунд')),ms))
]);
async function ensureAssets(){
 if(selected3D()!=='asset3d')return true;
 const humanV2=selectedStyle()==='humanv2',realistic=['realistic3d','humanv2'].includes(selectedStyle()),pilot=humanV2&&engine.options.plan?.geminiHumanV2Pilot===true;
 if(pilot){try{await import('./gemini-human-v2.bundle.js');if(typeof window.GeminiHumanV2?.sixSecondPilotAt!=='function')throw Error('Gemini pilot API missing');}catch(e){setStatus('Human V2 · Gemini: '+String(e.message||e));return false;}if(selectedStyle()!=='humanv2')return false;}
 const baseReady=pilot?!!window.StudioAsset3D?.humanV2PilotWorld:realistic?window.StudioAsset3D?.realisticBaseReady:window.StudioAsset3D?.ready;
 if(!baseReady){
  if(!assetLoading){setStatus(realistic?'Загрузка 3D-окружения…':'Загрузка библиотеки 3D-моделей…');assetLoading=assetDeadline(import('./motion-assets.bundle.js?v=anton-tailoring-2').then(m=>pilot?true:m.prepare({includeOutfits:!realistic})),120000,'3D-библиотека').then(()=>true).catch(e=>{setStatus('3D-библиотека недоступна: '+String(e.message||e));return false;}).finally(()=>{assetLoading=null;});}
  if(!(await assetLoading))return false;
 }
 if(['realistic3d','humanv2'].includes(selectedStyle())){
  const names=humanV2?requiredHumanV2Names():requiredRealisticNames();
  if(!names.length){setStatus('Не удалось определить персонажей для реалистичного 3D.');return false;}
  const ready=humanV2?window.StudioAsset3D.humanV2ReadyFor(names):window.StudioAsset3D.realisticReadyFor(names);
  if(ready){setStatus('Реалистичные 3D-персонажи готовы: '+names.length+'.');return true;}
  const seconds=Number(navigator.deviceMemory)>0&&Number(navigator.deviceMemory)<=4?120:240;
  if(!realisticLoading){setStatus('Загрузка персонажей для текущей раскадровки: '+names.length+'…');realisticLoading=assetDeadline(humanV2?window.StudioAsset3D.prepareHumanV2(names):window.StudioAsset3D.prepareRealistic(names),seconds*1000,'Реалистичная библиотека').then(()=>true).catch(e=>{setStatus('Реалистичная библиотека недоступна: '+String(e.message||e)+(humanV2?'':' . Включён стабильный 3D.'));return false;}).finally(()=>{realisticLoading=null;});}
  if(!(await realisticLoading)){if(humanV2)return false;$('characterStyle').value='3d';updateDirector();render();setStatus('Реалистичный 3D не загрузился вовремя. Включён стабильный 3D; сценарий и озвучка сохранены.');return false;}
 }
 const loaded=window.StudioAsset3D?.realisticLoadState?.().loaded.length;
 setStatus(['realistic3d','humanv2'].includes(selectedStyle())?'Реалистичные 3D-персонажи загружены: '+(selectedStyle()==='humanv2'?window.StudioAsset3D?.humanV2LoadState?.().loaded.length:loaded)+'.':'3D-модели загружены.');return true;
}
function render(){if(offlineBusy)return;if(engine.options.characterStyle==='asset3d'){if(engine.options.realisticPilot){if(engine.options.humanV2&&engine.options.plan?.geminiHumanV2Pilot===true?(!window.StudioAsset3D?.humanV2PilotWorld||!window.GeminiHumanV2?.sixSecondPilotAt):!window.StudioAsset3D?.realisticBaseReady)return;const names=engine.options.humanV2?requiredHumanV2Names():requiredRealisticNames(),ready=names.length>0&&(engine.options.humanV2?window.StudioAsset3D.humanV2ReadyFor(names):window.StudioAsset3D.realisticReadyFor(names));if(!names.length||!ready){if(!realisticLoading)void ensureAssets().then(ok=>{if(ok)render()});return;}}else if(!window.StudioAsset3D?.ready)return;}try{engine.draw(time);}catch(e){stop();if(selectedStyle()==='humanv2'){const reason=String(e?.message||e).slice(0,500);window.__humanV2RenderError={stage:'preview',reason};console.warn('Human V2 preview unavailable:',e);setStatus('Human V2 · ошибка отрисовки: '+reason+'. Режим сохранён.');return;}if(is3DStyle(selectedStyle())){console.warn('3D preview unavailable:',e);const fallback=selectedStyle()==='3d'?'editorial':'3d';$('characterStyle').value=fallback;try{updateDirector();engine.draw(time);setStatus(fallback==='3d'?'Тяжёлый 3D-рендер недоступен. Включён стабильный 3D; сценарий и озвучка сохранены.':'WebGL недоступен. Включена совместимая 2D-иллюстрация; сценарий и озвучка сохранены.');}catch(fallbackError){setStatus('Ошибка предпросмотра: '+String(fallbackError.message||fallbackError));return;}}else{setStatus('Ошибка предпрросмотра: '+String(e.message||e));return;}}$('timeLine').textContent=fmt(time)+' / '+fmt(duration);$('seek').value=String(time);$('progress').firstElementChild.style.width=(time/duration*100)+'%'}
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
 if(playVoice&&voiceAudio){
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
function makeCaptions(text,seconds,plan=engine.options.plan){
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
$('storyboard').addEventListener('change',()=>{if(recording)return;stop();updateDirector();render()});
$('hero').addEventListener('change',()=>{if(recording)return;stop();updateDirector();render()});
$('cuts').addEventListener('change',()=>{if(recording)return;stop();engine.setOptions({transitionStyle:$('cuts').value});render()});
$('depth').addEventListener('change',()=>{if(recording)return;stop();engine.setOptions({depthMotion:$('depth').value!=='off'});render()});
$('characterStyle')?.addEventListener('change',async()=>{if(recording)return;stop();const supported=keepSupportedStyle();updateDirector();if(await ensureAssets())render();if(!supported)setStatus('На этом устройстве WebGL недоступен. Включена кинематографическая 2D-иллюстрация.');});
$('cinemaGrade').addEventListener('change',()=>{if(recording)return;stop();engine.setOptions({cinemaGrade:$('cinemaGrade').value});render()});
$('sceneLabels').addEventListener('change',()=>{if(recording)return;stop();engine.setOptions({showSceneLabels:$('sceneLabels').checked});render()});
function setDuration(v){duration=Math.min(60,Math.max(6,Number(v)||18));$('dur').value=duration;$('seek').max=String(duration);engine.setOptions({duration});updateDirector();time=Math.min(duration,time);render()}
$('dur').addEventListener('change',()=>{if(voiceAudio){setStatus('Длительность определяется аудиофайлом.');$('dur').value=duration;return}setDuration($('dur').value);engine.setOptions({captions:makeCaptions($('script').value,duration)});render()});
$('apply').onclick=()=>{if(recording)return;hasSrt=false;updateDirector();engine.setOptions({captions:makeCaptions($('script').value,duration)});setStatus('Текст применён. Синхронизация без SRT — приблизительная.');render()};
$('reset').onclick=()=>{if(recording)return;hasSrt=false;$('script').value='';setDuration(18);engine.setOptions({captions:DEMO});updateDirector();render()};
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

$('play').onclick=()=>{if(recording)return;$('voice-preview').pause();if(time>=duration-.02)time=0;start()};$('pause').onclick=stop;
$('seek').oninput=()=>{if(recording)return;const was=playing;stop();time=Number($('seek').value);render();if(was)start(time)};
let voiceLoadPending=false, linkedVoices=[];
function refreshVoicePreview() {
 const preview=$('voice-preview');
 if(sourceUrl&&voiceFile){preview.src=sourceUrl;preview.hidden=false;$('dur').readOnly=true;}
 else {preview.pause();preview.removeAttribute('src');preview.hidden=true;$('dur').readOnly=false;}
 const names=linkedVoices.map(voice=>voice.title).filter(Boolean).join(', ');
 $('video-voice-info').textContent=voiceFile
  ? (names ? 'Озвучка · '+names : 'Озвучка из файла')+' · '+voiceAudio.duration.toFixed(1)+' с'
  : names ? 'Выбранный голос · '+names+'. Дорожка ещё не подключена.'
  : 'Добавь озвучку из редактора или загрузи файл на 6–60 секунд.';
}
async function loadVoice(file){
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
  voiceFile=file;setDuration(Math.min(60,Math.ceil(audio.duration*10)/10));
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
  if(uploadId===voiceUploadId){voiceFile=null;voiceAudio=null;audio.removeAttribute('src');audio.load();if(sourceUrl)URL.revokeObjectURL(sourceUrl);sourceUrl=null;setStatus(String(error.message||error));}
  return false;
 }finally{clearTimeout(timer);voiceLoadPending=false;refreshVoicePreview();if(!draftRestoring)queueDraft();}
}
$('voice').onchange=e=>{
 if(!e.target.files?.[0]||voiceLoadPending||recording||converterBusy)return;
 linkedVoices=[];
 loadVoice(e.target.files[0]);
};
$('voice-preview').addEventListener('play',stop);
$('srt').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;if(f.size>500000){setStatus('SRT слишком большой');return}const lines=readSrt(await f.text());if(!lines.length){setStatus('В SRT не найдены подходящие таймкоды');return}hasSrt=true;engine.setOptions({captions:lines});setStatus(`Загружено титров: ${lines.length}. Используются точные таймкоды.`);render();queueDraft()};
function runPreflight(){
 const recovery=window.MotionQuality.repair(engine.options.plan,{
  captions:engine.options.captions||[],style:$('theme').value,
  transitionStyle:$('cuts').value,depthMotion:engine.options.depthMotion,cinemaGrade:engine.options.cinemaGrade,characterStyle:engine.options.characterStyle,realisticPilot:engine.options.realisticPilot===true,humanV2:engine.options.humanV2===true,gaitExperiment:engine.options.gaitExperiment===true,voiceDuration:voiceAudio?.duration||null,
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
const lockedIds=['script','theme','hero','storyboard','cuts','depth','characterStyle','cinemaGrade','sceneLabels','dur','quality','voiceMix','musicStyle','sfx','voice','srt','resumeRender','discardRender','apply','narrate','access','reset','demo-v8','demo-v14','demo-v15','play','pause','seek','qaCheck','draftRestore','draftClear','batchProof','batchSix','batchTen','batchAll','export','autoMP4','offlineExport'];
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
  window.__lastOfflineMetrics=result.metrics;recorded=result.blob;nativeFrames=result.count;recordedVoice=null;recordFormat='webm';activeUrl=URL.createObjectURL(recorded);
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
$('offlineExport').onclick=()=>exportOffline(false);
$('autoMP4').onclick=()=>{
 const access=$('access');
 if(access.value.trim().length<24){
  $('export-access').open=true;
  access.focus();
  setStatus('Введи код доступа к Studio или выбери экспорт WebM.');
  return;
 }
 exportOffline(true);
};
$('export').onclick=async()=>{if(recording||offlineBusy||converterBusy||draftRestoring||voiceLoadPending||!(await ensureAssets()))return;if(recording||offlineBusy||converterBusy||draftRestoring||voiceLoadPending)return;if(!('MediaRecorder'in window)||!canvas.captureStream){setStatus('Браузер не поддерживает запись Canvas. Попробуй Chrome на Android или компьютере.');return}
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
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),315000);let res,blob;try{res=await fetch('/api/video/motion-lab/convert',{method:'POST',headers,body,signal:controller.signal});
 if(!res.ok){let e=await res.json().catch(()=>({error:'HTTP '+res.status}));throw Error(e.error||e.message||('HTTP '+res.status))}blob=await res.blob();}finally{clearTimeout(timeout);}
 if(blob.size<1000)throw Error('Пустой MP4');if(!res.headers.get('x-studio-verified-frames'))throw Error('Сервер не подтвердил итоговый видеофайл');if(nativeFrames!==null&&Number(res.headers.get('x-studio-verified-frames'))!==nativeFrames)throw Error('Количество кадров не совпадает');if(recordedVoice&&res.headers.get('x-studio-verified-audio')!=='true')throw Error('Не подтверждена звуковая дорожка');if(mp4Url)URL.revokeObjectURL(mp4Url);mp4Url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=mp4Url;a.download='golosovaya-motion-'+Date.now()+'.mp4';a.textContent=recordedVoice?'Скачать готовый MP4 со звуком':'Скачать готовый MP4';$('result').append(document.createElement('div'),a);setStatus('MP4 проверен сервером: '+res.headers.get('x-studio-verified-size')+' · '+res.headers.get('x-studio-verified-frames')+' кадров.'+(res.headers.get('x-studio-conversion-attempts')==='2'?' Восстановлен резервным способом.':''));await saveCheckpoint({video:blob,audio:null,mix:null,format:'mp4'});recorded=blob;recordedVoice=null;pendingMix=null;recordFormat='mp4';return true;
 }catch(e){setStatus('Конвертация не выполнена: '+String(e.message||e).slice(0,200));$('mp4').disabled=false;return false;}finally{converterBusy=false;if(!fromExport)screenGuard.stop();}}
$('mp4').onclick=()=>convertMP4($('access').value.trim());
// One local working draft and one independent completed render checkpoint.
const draftFields=['theme','cinemaGrade','characterStyle','dur','quality','cuts','sceneLabels','depth','hero','storyboard','script','voiceMix','musicStyle','sfx'];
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
 return {version:1,updatedAt:Date.now(),fields,voice:voiceFile||null,captions,linkedVoices};
}
async function saveDraft(){
 if(draftRestoring||!draftEnabled||voiceLoadPending)return false;
 const state=captureDraft(),res=await draftIO('readwrite',s=>s.put(state,'draft'));
 draftNote(res.ok?'Черновик сохранён на устройстве.':'Не удалось сохранить черновик: проверь свободное место или настройки браузера.');return res.ok;
}
function queueDraft(){draftRevision++;if(!draftEnabled||draftRestoring)return;clearTimeout(draftTimer);draftTimer=setTimeout(saveDraft,350);}
async function saveCheckpoint(state){
 if(state?.format==='mp4'&&state.video){
  $('result').querySelector('video')?.remove();
  const preview=document.createElement('video');
  preview.controls=true;preview.playsInline=true;preview.preload='none';
  preview.src=mp4Url||activeUrl;
  preview.setAttribute('aria-label','Готовое видео');
  $('result').prepend(preview);
 }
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
   stop();
   for(const id of draftFields){const el=$(id),value=state.fields?.[id];if(!el||value===undefined)continue;
    if(el.type==='checkbox')el.checked=!!value;
    else if(el.tagName==='SELECT'){if([...el.options].some(o=>o.value===value))el.value=value;}
    else el.value=String(value).slice(0,id==='script'?1600:40);
   }
   linkedVoices=Array.isArray(state.linkedVoices)?state.linkedVoices:[];
   if(state.voice?.size>=80&&state.voice.size<=38e6)await loadVoice(state.voice);
   else{voiceFile=null;voiceAudio?.pause();voiceAudio=null;if(sourceUrl)URL.revokeObjectURL(sourceUrl);sourceUrl=null;engine.setOptions({voiceEnvelope:null});setDuration($('dur').value);}
   refreshVoicePreview();
   hasSrt=Array.isArray(state.captions)&&state.captions.length>0;
   engine.setOptions({style:$('theme').value,captions:hasSrt?state.captions:makeCaptions($('script').value,duration)});keepSupportedStyle();updateDirector();
   if(await ensureAssets())render();
  }
  if(checkpoint?.version===1&&checkpoint.video?.size>=1000&&checkpoint.video.size<=45*1024*1024){
   if(activeUrl)URL.revokeObjectURL(activeUrl);if(mp4Url)URL.revokeObjectURL(mp4Url);mp4Url=null;
   recorded=checkpoint.video;nativeFrames=Number.isSafeInteger(checkpoint.nativeFrames)?checkpoint.nativeFrames:null;recordedVoice=checkpoint.audio||null;recordFormat=checkpoint.format==='mp4'?'mp4':'webm';pendingMix=recordFormat==='webm'&&checkpoint.mix&&Number.isFinite(checkpoint.mix.duration)&&checkpoint.mix.duration>=6&&checkpoint.mix.duration<=60?checkpoint.mix:null;
   activeUrl=URL.createObjectURL(recorded);const a=document.createElement('a');a.href=activeUrl;a.download='golosovaya-recovered.'+recordFormat;a.textContent='Скачать последний сохранённый экспорт ('+recordFormat.toUpperCase()+')'+(pendingMix?' · звук ещё не сведён':'');
   $('result').replaceChildren(a);$('result').style.display='block';$('mp4').disabled=recordFormat==='mp4';
   if(recordFormat==='mp4'){
    const preview=document.createElement('video');
    preview.controls=true;preview.playsInline=true;preview.preload='none';preview.src=activeUrl;
    preview.setAttribute('aria-label','Сохранённое видео');$('result').prepend(preview);
   }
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
 if(job.state.chunks.length<job.state.count&&job.options.characterStyle==='asset3d'){const m=await import('./motion-assets.bundle.js?v=anton-tailoring-2');if(job.options.humanV2&&job.options.plan.geminiHumanV2Pilot===true){await import('./gemini-human-v2.bundle.js');}else await m.prepare({includeOutfits:!job.options.realisticPilot});if(job.options.humanV2)await window.StudioAsset3D.prepareHumanV2(requiredHumanV2Names(job.options.plan));else if(job.options.realisticPilot)await window.StudioAsset3D.prepareRealistic(requiredRealisticNames(job.options.plan));}
 await exportOffline(job.autoMP4&&$('access').value.trim().length>=24,null,job);
 }catch(e){setStatus('Восстановление: '+String(e.message||e).slice(0,180));}};
$('discardRender').onclick=async()=>{if(recording||offlineBusy||converterBusy||draftRestoring)return;if(!confirm('Удалить только незавершённый экспорт?'))return;await draftIO('readwrite',s=>s.delete('inProgress'));await refreshResume();};
$('draftRestore').onclick=()=>restoreDraft();
$('draftClear').onclick=async()=>{if(recording||converterBusy||draftRestoring||voiceLoadPending)return;if(!confirm('Удалить сохранённый черновик и последний экспорт с этого устройства?'))return;draftEnabled=false;clearTimeout(draftTimer);const res=await draftIO('readwrite',s=>s.clear());draftNote(res.ok?'Локальная копия удалена. Новые изменения снова будут сохраняться.':'Не удалось удалить локальную копию.');draftEnabled=true;await refreshResume();};
window.addEventListener('pagehide',()=>{if(draftEnabled&&!draftRestoring)saveDraft();});
const parentMessage=data=>window.parent.postMessage(data,location.origin);
$('narrate').onclick=()=>{
 const script=$('script').value.trim();
 if(!script){$('script').focus();setStatus('Добавь сценарий для озвучки.');return;}
 parentMessage({type:'video-narrate',script,duration});
};
$('seek').setAttribute('aria-label','Позиция в видео');
window.addEventListener('message',async event=>{
 if(event.origin!==location.origin||event.source!==window.parent)return;
 const message=event.data;
 if(message?.type==='video-visibility'&&!message.visible){
  if(!recording)stop();$('voice-preview').pause();$('result').querySelector('video')?.pause();
 }
 if(message?.type!=='video-import'||typeof message.script!=='string')return;
 const finish=(audio,error)=>parentMessage({type:'video-imported',id:message.id,audio,error});
 if(recording||offlineBusy||converterBusy||voiceLoadPending||draftRestoring){
  finish(false,'Дождись завершения текущей операции и повтори передачу.');return;
 }
 stop();
 voiceAudio?.pause();voiceAudio=null;voiceFile=null;voiceMetrics=null;
 if(sourceUrl)URL.revokeObjectURL(sourceUrl);
 sourceUrl=null;engine.setOptions({voiceEnvelope:null});
 $('voice').value='';$('srt').value='';
 linkedVoices=Array.isArray(message.voices)?message.voices.slice(0,12):[];
 $('script').value=message.script.slice(0,1600);
 setDuration(Number(message.duration)||18);
 $('apply').click();
 const loaded=message.wav instanceof Blob && await loadVoice(message.wav);
 refreshVoicePreview();
 await saveDraft();
 finish(loaded,message.wav&&!loaded?'Дорожка не открылась. Можно загрузить WAV или MP3 вручную.':'');
});
let scriptTimer;
$('script').addEventListener('input',()=>{
 clearTimeout(scriptTimer);
 scriptTimer=setTimeout(()=>$('apply').click(),450);
});
keepSupportedStyle();updateDirector();
render();
new ResizeObserver(()=>parentMessage({type:'video-size',height:document.querySelector('main').getBoundingClientRect().height+2})).observe(document.querySelector('main'));
restoreDraft({automatic:true}).finally(async()=>{
 await refreshResume();
 parentMessage({type:'video-ready'});
});

})();

