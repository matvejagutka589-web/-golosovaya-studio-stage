import {connectVideoWorkspace} from './video-workspace.js';
import {installVoiceStudioBridge} from './voice-studio-bridge.mjs';
import {fishDirection} from './fish-models.js';
import {cloneDefaults,cleanClonePcm} from './clone-audio.js';
import {singleVoiceScript} from './script-flow.js';
import {initializePowerStudio} from './power-studio.js';
import {sentences,trimPart,splicePhrase,snapshotTake,auditScript} from './editor-tools.js';
import {initializeReleaseUi} from './release-ui.js';
import {cloudLimitMs} from './gradio-client.js';
import {initializeGrowth,initializeMiniPlayer} from './growth.js';
import {initializeCreatorTools,clickableWords} from './creator-tools.js';
import {resolveVariant} from './cloud-storage.js';
import {initializeStudioFeatures,loadDashboard} from './studio-features.js';
import {initializeAudition} from './voice-audition.js';
import {initializeAccount,accountState,refreshAccount,cloudRead,api} from './account.js';
import {applyStyle,atmosphere,loadBackgroundMusic,mixBackgroundMusic,concatPcm,convertRate,cueName,effectSeconds,masterAudio,renderEffect,styleSpeed,tagMatches,trimSentencePauses,stretchPcm} from './speech-effects.js';
import {makeWav} from './wav.js';
import {openVoiceSample,prepareVoiceSample,maxSeconds,referenceRate} from './voice-sample.js';
import {normalizeRussian} from './russian-text.js';
import {createFishProfile,openCloudVoice,checkCloudAvailability,currentCloud,voiceAvailability} from './cloud-clone.js';
import {describeVoice,matchVoice} from './voice-match.js';
import {SpeechWorkers,combineSignals,fragmentLimitMs,timeoutSignal} from './speech-workers.js';
import {buildMontageZip,fragmentGap,makeSubtitles,pronunciationRules,normalizedSpeech,speakerText} from './montage.js';
import {initializeProjects} from './projects.js';
import {setupTrackView} from './track-view.js';
import {countEvent, campaignEntry} from './metrics.js';
import {deleteTake, listTakes, saveTake,getLocalTake} from './history.js';
import {saveFishReference,replaceVoiceReference, updateVoiceTranscript, canonicalVoiceId, defaultVoice, findVoice, initializeLibrary, rememberVoice, retiredVoice, voicesFor} from './library.js';

const get = id => document.getElementById(id);
const heroProduct = document.querySelector('.hero-product');
const heroProductVideo = document.querySelector('.hero-product-video');
const heroProductPlay = document.querySelector('.hero-product-play');
if (heroProductVideo && heroProductPlay) {
  const updateHeroPlayback = () => {
    const playing = !heroProductVideo.paused;
    heroProductPlay.textContent = playing ? '❚❚' : '▶';
    heroProductPlay.setAttribute('aria-label', playing ? 'Остановить пример' : 'Воспроизвести пример');
    heroProduct?.classList.toggle('is-playing', playing);
  };
  heroProductPlay.addEventListener('click', async () => {
    if (heroProductVideo.paused) {
      try { await heroProductVideo.play(); } catch {}
    } else heroProductVideo.pause();
    updateHeroPlayback();
  });
  heroProductVideo.addEventListener('play', updateHeroPlayback);
  heroProductVideo.addEventListener('pause', updateHeroPlayback);
}
const script = get('script');
const generate = get('generate');
const result = get('results');
const fragmentList = get('fragments');
const player = get('player');
const dictionary = get('pronunciation');
const showTrack = setupTrackView(player,get('track-wave'),get('track-seek'),get('scene-nav'));
const fragmentEdits = new WeakMap();
const reserveProfiles = new Map();
const previewAudio = new Audio();
const example = [
  'Ночной поезд уже тронулся, когда проводник нашёл в пустом купе чужой билет.',
  'На обороте билета кто-то написал: «Не открывай дверь на следующей станции».',
  'Через минуту за дверью раздался стук.'
];
const workers = new SpeechWorkers();
let powerTools;
let activeTask;
let renderedAudio;
let videoWorkspace;
let studioBridge;
let studioTake;
let studioTrack;
let renderRevision = 0;
let mastering = false;
let encodingMp3 = false;
let previewRevision = 0;
let previewUrl;
let previewController;
let busy = false;
let take;
let resultStale = false;
let fileUrl;
let activePreview;
let view = 'editor';
let interrupted;
let comparisonVoice;
let comparisonBusy = false;
let comparisonRevision = 0;
let fragmentUrls = [];
let exporting = false;
let paragraphVoices=[];let creatorTools;let selectedMusic;
const tiktokEntry=/^\/tiktok\/?$/.test(location.pathname);
const draftKey = ()=>'golosovaya-draft-v2:'+(accountState().user?.id||'guest');
const pendingKey=()=>'golosovaya-pending-v2:'+(accountState().user?.id||'guest');
const comparisonUrls = new Set();
let editedSinceLoad = false;
let cloneBusy = false;
const brief = [
  'Проводник уже собирался закрыть пустое купе, когда заметил билет под сиденьем. На обороте была короткая просьба: [whisper] Не открывай дверь на следующей станции.',
  '[normal] Он решил, что это чья-то шутка, и убрал билет в карман. Но перед самой остановкой за дверью постучали три раза. [pause] Поезд ещё шёл, а в коридоре никого не было.',
  'Тогда проводник посмотрел в окно. На платформе стоял человек в такой же форме и держал в руке вторую половину того самого билета. Через стекло было видно лицо. [pause] Это был он сам.'
];

function setResultStale(value) {
  resultStale = Boolean(value && take);
  const notice = get('result-stale-note');
  notice.hidden = !resultStale;
  const wav = get('download');
  wav.setAttribute('aria-disabled',String(resultStale || mastering));
  if (resultStale || mastering) wav.removeAttribute('href');
  else if (fileUrl) wav.href = fileUrl;
  get('download-mp3').disabled = resultStale || mastering || encodingMp3;
  get('download-zip').disabled = resultStale || mastering || exporting;
  get('download-srt').disabled = resultStale;
}

const additionalTemplates = {
  dialogue: '[A] Ты слышал, как остановились часы?\n[B] [calm] Они не остановились. Это поезд больше не идёт.\n[A] [pause] Тогда почему за окном всё ещё движутся огни?',
  recap: 'Всё началось с маленькой детали, которую никто не заметил.\n[calm] Чтобы понять, почему это произошло, вернёмся к тому, что знали очевидцы.\n[pause] А вот здесь версии расходятся. Посмотрим, что подтверждают документы, и что осталось только в воспоминаниях.',
  promo: 'Эта история начинается с одного вопроса. [pause] Что происходит, когда самый обычный выбор меняет всё?\nЧерез несколько секунд ты поймёшь, почему этот эпизод запомнили надолго.'
};

const projectTemplates = {
  story: brief.join('\n'),
  dialogue: additionalTemplates.dialogue,
  fact: 'Ты каждый день видишь эту вещь, но почти наверняка не знаешь, зачем она появилась.\n[calm] Сначала её использовали совсем не так, как сейчас.\n[pause] А привычная функция стала главной только после одного неожиданного случая.',
  promo: 'Знакомая проблема отнимает время каждый день.\n[calm] Решение собирает сценарий, голос и готовый ролик в одном месте.\n[pause] Попробуй бесплатный проект и сравни результат со своим обычным процессом.'
};
for (const button of document.querySelectorAll('[data-project-template]')) {
  button.addEventListener('click', () => {
    const value = projectTemplates[button.dataset.projectTemplate];
    if (!value) return;
    get('dialogue').checked = button.dataset.projectTemplate === 'dialogue';
    updateMode();
    script.value = value;
    editedSinceLoad = true;
    script.dispatchEvent(new Event('input',{bubbles:true}));
    saveDraft();
    setView('editor');
    get('editor').scrollIntoView({block:'start',behavior:'smooth'});
    countEvent('project_template',{template:button.dataset.projectTemplate});
  });
}

function downloadFile(blob,filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  countEvent('download');
  setTimeout(() => URL.revokeObjectURL(url),30_000);
}

function montageStatus(message) {
  get('montage-status').textContent = message;
  get('montage-status').hidden = !message;
}

function indicate(message, percent, error = false) {
  get('feedback').hidden = !message;
  get('feedback').dataset.error = String(error);
  get('feedback').dataset.success = String(!error && /готов|сохран|подключ|заверш/i.test(message || ''));
  get('status').textContent = message;
  get('progress').hidden = percent === undefined;
  if (percent !== undefined) get('progress').value = percent;
}

function setBusy(value) {
  busy = value;
  window.dispatchEvent(new CustomEvent('studio-busy'));
  document.body.classList.toggle('is-generating',value);
  get('generate').setAttribute('aria-busy',String(value));
  for (const control of document.querySelectorAll('[data-auth], [data-template], .tag-row button, #script, #pronunciation, #example, #short-preset, #recipe-select, #tiktok-target, #auth-submit, #batch-run, #phrase-preview-run, #phrase-preview-use, #split-phrases, #script-shorten, #shorten-apply, #recipe-save, #account-open, #account-logout, #delete-account, #generate, #generation-quality, #allow-reserve, #fit-track, #reset-fit, #editor-master, #speed, #gap, #volume, #engine, #dialogue, #intensity, #tiktok-mode, #tiktok-quick-test, #tiktok-hook, #clean-text, #paragraph-mode, #paragraph-casting select, #prepare-expressive, #voice-a, #voice-b, #voice-quick, #edit-selected-clone, #compare-reference-text, #compare-reference-save, #track-gap, #new-project, #save-project, #save-project-result, .fragment button, .fragment select, #voices input, #open-clone')) {
    if(control.tagName==='TEXTAREA')control.readOnly=value;else control.disabled = value;
  }
}

function workerProgress({stage,value,file},report) {
  const messages = {
    loading:'Подключаем голосовую модель…', initializing:'Запускаем модель озвучки…',
    synthesizing:'Синтезируем речь…', compatibility:'Переходим на обычную модель Дмитрия…',
    'expressive-load':'Подготовка: '+file+'…', 'expressive-cache':'Сохраняем модель в браузере…',
    'expressive-generate':'Синтезируем речь…', 'expressive-decode':'Собираем звуковую дорожку…'
  };
  if (stage === 'download') report('Загружаем голосовую модель · '+value+'%',value);
  else if (stage === 'expressive-download') report('Загрузка: '+file+' · '+value+'%',value);
  else if (messages[stage]) report(messages[stage]);
}

function stopTask() {
  activeTask?.abort(new DOMException('Обработка остановлена.','AbortError'));
}

const cloneLimitMs=25_000;

async function runTimed(parent,limit,message,action) {
  const timeout=timeoutSignal(limit,message);
  const signal=combineSignals(parent,timeout.signal);
  let stop;
  const aborted=new Promise((resolve,reject)=>{
    stop=()=>reject(signal.reason);
    if(!signal.aborted)signal.addEventListener('abort',stop,{once:true});
  });
  try {
    signal.throwIfAborted();
    return await Promise.race([action(signal),aborted]);
  } finally {
    signal.removeEventListener('abort',stop);
    timeout.clear();
  }
}

async function processing(limit,message,allowCancel,action) {
  const controller=new AbortController();
  activeTask=controller;
  if(allowCancel)get('cancel-generation').hidden=false;
  try {
    return await runTimed(controller.signal,limit,message,action);
  } finally {
    activeTask=undefined;
    if(allowCancel)get('cancel-generation').hidden=true;
  }
}

async function localParts(parts,voice,speed,signal,report,rate,volume = 0,tiktok = false) {
  const output = [];
  for (const part of parts) {
    signal.throwIfAborted();
    if (part.effect) output.push(renderEffect(part.effect,rate));
    else if (part.pause) {
      output.push(new Int16Array(Math.round(rate*part.pause)));
    } else {
      const audio = await workers.run('local',{
        text:part.text,voice,speed
      },{signal,onProgress:event=>workerProgress(event,report)});
      const styled=applyStyle(audio.samples,audio.rate,part.style,{speed:styleSpeed(part.style),volume});
      output.push(convertRate(tiktok ? trimSentencePauses(styled,audio.rate) : styled,audio.rate,rate));
    }
  }
  return {rate,samples:concatPcm(output),fallback:false};
}

function splitLong(text, maxLength) {
  const pieces = [];
  while (text.length > maxLength) {
    const head = text.slice(0, maxLength);
    const sentence = [...head.matchAll(/[.!?…;](?=\s)/g)].at(-1);
    let offset = sentence && sentence.index >= maxLength / 3 ? sentence.index + 1 : head.lastIndexOf(' ');
    if (offset < 1) offset = maxLength;
    const open = text.lastIndexOf('[', offset);
    if (open > text.lastIndexOf(']', offset) && open > 0 && text.indexOf(']', open) !== -1) offset = open;
    pieces.push(text.slice(0, offset).trim());
    text = text.slice(offset).trim();
  }
  if (text) pieces.push(text);
  return pieces;
}

function speechParts(text,maxLength) {
  const parts = [];
  let offset = 0;
  let style;
  const appendText = value => {
    const clean = value.trim();
    if (!clean) return;
    if (!/[\p{L}\p{N}]/u.test(clean)) {
      const previous = parts.findLast(part=>part.text);
      if (previous) previous.text += clean;
      return;
    }
    for (const text of splitLong(clean,maxLength)) parts.push({text,style});
  };
  for (const match of tagMatches(text)) {
    appendText(text.slice(offset,match.index));
    if (/^\[звук:/i.test(match[0])) {
      parts.push({effect:match[1].toLowerCase()});
      offset = match.index + match[0].length;
      continue;
    }
    const cue = cueName(match[1] || match[2]);
    if (cue === 'pause' || cue === 'long pause') parts.push({pause:cue === 'pause' ? .35 : .8});
    else style = cue === 'normal' ? undefined : cue;
    offset = match.index + match[0].length;
  }
  appendText(text.slice(offset));
  return parts;
}

async function voiceFingerprint(voice,signal) {
  if (voice.match) return voice.match;
  if (reserveProfiles.has(voice.id)) return reserveProfiles.get(voice.id);
  const source = voice.source || await fetch('./demos/'+voice.id+'.mp3',{signal}).then(response=>{
    if(!response.ok)throw new Error('Для выбранного голоса недоступен профиль резерва.');
    return response.blob();
  });
  const context=new OfflineAudioContext(1,1,24000);
  const buffer=await context.decodeAudioData(await source.arrayBuffer());
  const profile=describeVoice(buffer.getChannelData(0),buffer.sampleRate);
  reserveProfiles.set(voice.id,profile);
  return profile;
}

function shorterPhrases(text,limit) {
  return (text.match(/[^.!?;…]+[.!?;…]*/gu) || [text])
    .flatMap(part => splitLong(part.trim(),limit));
}

async function expressiveParts(parts,voice,options,signal,report) {
  const chunks=[];
  for(const part of parts){
    signal.throwIfAborted();
    if(part.effect){chunks.push(renderEffect(part.effect,24000));continue;}
    if(part.pause){chunks.push(new Int16Array(Math.round(24000*part.pause)));continue;}
    const {samples}=await workers.run('expressive',{
      action:'speech',parts:[part],voice:voice.id,profile:voice.profile,match:voice.match,
      intensity:options.intensity||.5,speed:options.speed,volume:options.volume||0
    },{signal,onProgress:event=>workerProgress(event,report)});
    if(!samples?.some(value=>Math.abs(value)>=4))throw new Error('Локальный движок вернул пустой звук.');
    chunks.push(options.tiktok ? trimSentencePauses(samples,24000) : samples);
  }
  return {rate:24000,samples:concatPcm(chunks),fallback:false};
}

async function cloudParts(parts,options,signal,synthesize,report,profile) {
 const chunks=[],cues=[];let cursor=0;
 for(const part of parts){signal.throwIfAborted();let samples;
  if(part.effect)samples=renderEffect(part.effect,24000);
  else if(part.pause)samples=new Int16Array(Math.round(24000*part.pause));
  else{const wave=await synthesize((options.nativeFish?fishDirection(part.style):'')+part.text,report);if(!wave.length||!wave.some(sample=>Math.abs(sample)>.0001))throw new Error('Облачный движок вернул пустое аудио.');const matched=profile&&!options.cloudClone?matchVoice(wave,24000,profile):wave;const styled=options.cloudClone&&(!part.style||options.nativeFish)?cleanClonePcm(matched):applyStyle(matched,24000,part.style,{speed:options.speed*styleSpeed(part.style),volume:options.volume||0});samples=options.tiktok&&!options.cloudClone?trimSentencePauses(styled,24000):styled;cues.push({start:cursor/24000,end:(cursor+samples.length)/24000,text:part.text});}
  chunks.push(samples);cursor+=samples.length;
 }
 return {rate:24000,samples:concatPcm(chunks),cues,fallback:false};
}

async function edgeReserve(parts,voice,options,signal,report) {
  workers.stop();
  let profile;
  try { profile=await voiceFingerprint(voice,signal); }
  catch { signal.throwIfAborted(); }
  signal.throwIfAborted();
  const reserve=findVoice(profile?.f0>=165 ? 'alina-vlog' : defaultVoice);
  report('Продолжаем через Edge · '+reserve.title+'…');
  const synthesize=await openCloudVoice(reserve,signal,{generationBatch:options.generationBatch,jobId:options.jobId,ownerId:options.ownerId});
  const audio=await cloudParts(parts,options,signal,synthesize,message=>report('Резерв Edge · '+reserve.title+' · '+message),profile);
  return {...audio,fallback:true};
}

async function makeSpeech(text,voice,options,onProgress=indicate,reserves=new Set()) {
  if(voice.engine==='fish')throw new Error('Это архивная дорожка Fish Audio. Выбери голос из новой библиотеки.');
  const stored=findVoice(voice.id);
  if(voice.custom && !stored&&!voice.publicId)throw new Error('Профиль этого голоса удалён из библиотеки.');
  let target=stored || voice;
  if(options.quality==='hd'&&!target.publicId){
    if(!target.custom||!target.source)throw new Error('Выбери свой клон для HD-генерации.');
    if(!accountState().hdReady)throw new Error('Студийный HD-движок ещё не подключён.');
    target={...target,engine:'cloud',cloud:{provider:'hosted'}};
  }
  const cloud=target.cloud;
  const expressive=target.engine==='expressive' && !cloud;
  const rules=pronunciationRules(options.dictionary || '');
  const partsFor=(limit,local=false)=>speechParts(text,limit).flatMap(part=>{
    if(!part.text)return [part];
    const spoken=normalizedSpeech(part.text,rules);
    const phrases=local && spoken.length>116 ? shorterPhrases(spoken,116) : cloud&&target.custom ? splitLong(spoken,limit) : cloud ? sentences(spoken).flatMap(sentence=>splitLong(sentence,limit)) : splitLong(spoken,limit);
    return phrases.map(text=>({...part,text}));
  });
  const parts=partsFor(cloud ? 280 : expressive ? 140 : 350,expressive);
  if(!parts.length)throw new Error('Вставь текст для озвучки.');
  const hasText=parts.some(part=>part.text);
  if(cloud && target.custom){
    const provider=currentCloud().provider,own=provider==='own',browserModel=provider==='zonos3';
    const limit=browserModel?Math.min(900000,Math.max(600000,parts.length*120000)):own?Math.min(600000,Math.max(180000,parts.length*120000)):Math.max(cloudLimitMs,parts.length*100000);
    return processing(limit,browserModel?'Локальная модель остановилась или превысила время ожидания. Обнови страницу, чтобы освободить память телефона.':own?'Собственная модель не завершила синтез вовремя. Повтори короткий текст; неудачный фрагмент не списывает баланс.':'Облачный клон не ответил за 90 секунд. Очередь GPU может быть перегружена: выбери другой Space или свой API-ключ.',!comparisonBusy,async signal=>{
      workers.stop();
      try{if(hasText&&!target.publicId&&provider!=='chatterbox'){onProgress(browserModel?'Проверяем WebGPU перед загрузкой модели…':own?'Подготавливаем собственную модель…':'Проверяем сервер клонирования…');await checkCloudAvailability(target.cloud?.provider==='hosted'?{provider:'hosted'}:currentCloud(),signal);}const synthesize=hasText?await openCloudVoice(target,signal,{generationBatch:options.generationBatch,jobId:options.jobId,ownerId:options.ownerId}):null;
        return await cloudParts(parts,{...options,cloudClone:true,nativeFish:!target.publicId&&['fish','hosted'].includes(target.cloud?.provider==='hosted'?'hosted':currentCloud().provider)},signal,synthesize,onProgress);
      }catch(error){if(signal.aborted)throw signal.reason;error.cloudFailure=true;throw error;}
    });
  }
  if(expressive){
    return processing(Math.max(75_000,parts.length*45_000),'Озвучка фрагмента заняла слишком много времени.',!comparisonBusy,async signal=>{
      if(!hasText)return cloudParts(parts,options,signal,null,onProgress);
      if(!reserves.has(target.id)){
        let setupError;
        try {
          return await runTimed(signal,cloneLimitMs,'Клон не вернул звук за 25 секунд.',async attempt=>{
            const report=(...args)=>{ if(!attempt.aborted)onProgress(...args); };
            if(expressive)return expressiveParts(parts,target,options,attempt,report);
            workers.stop();
            let synthesize;
            try { synthesize=await openCloudVoice(target,attempt,{generationBatch:options.generationBatch,jobId:options.jobId,ownerId:options.ownerId}); }
            catch(error){
              if(!attempt.aborted && !(error instanceof RangeError))setupError=error;
              throw error;
            }
            return cloudParts(parts,options,attempt,synthesize,report);
          });
        } catch(error) {
          signal.throwIfAborted();
          if(setupError || [401,403].includes(error.status))throw setupError || error;
          if(target.cloud?.provider==='hosted')throw new Error('HD-задание ещё может завершаться на сервере. Нажми «Продолжить»: сохранённый ответ вернётся без повторного списания.');
          if(target.custom)throw new Error('Локальный профиль не является точной нейросетевой копией голоса. Выбери облачный клон и исходную запись. Другой диктор не подставлен.');
          if(!options.allowReserve)throw new Error('Клон не вернул аудио. Баланс не расходуется за неудачный облачный запрос. Повтори фрагмент или разреши резервный голос под редактором.');
          reserves.add(target.id);
        }
      }
      return runTimed(signal,48_000,'Резерв Edge не успел озвучить фрагмент.',attempt=>
        edgeReserve(partsFor(280),target,options,attempt,onProgress));
    });
  }
  if(cloud){
    return processing(Math.max(150_000,parts.length*60_000),'Облачный сервис не успел озвучить внутренние части текста.',!comparisonBusy,async signal=>{
      workers.stop();
      const synthesize=hasText ? await openCloudVoice(target,signal,{generationBatch:options.generationBatch,jobId:options.jobId,ownerId:options.ownerId}) : null;
      return cloudParts(parts,options,signal,synthesize,onProgress);
    });
  }
  return processing(Math.max(fragmentLimitMs,parts.length*fragmentLimitMs),'Истекли 45 секунд на внутреннюю часть текста. Попробуй более короткую реплику.',!comparisonBusy,
    signal=>localParts(parts,target.id,options.speed,signal,onProgress,22050,options.volume||0,options.tiktok));
}

function splitScript(text, config) {
  // In single-voice mode, line breaks format the editor, not the audio takes.
  // Provider-sized requests are still processed sequentially in makeSpeech.
  if(!config.dialogue&&!config.paragraphMode)return singleVoiceScript(text,config.voices[0]);
  const pieces = [];
  let voiceIndex = 0;
  for (let [paragraph,line] of text.trim().split(/\n+/).entries()) {
    line = line.trim();
    if (!line) continue;
    const speaker = line.match(/^\[([AB])\]\s*/i);
    if (speaker) {
      if (!config.dialogue&&!config.paragraphMode) throw new Error('Включи «Два голоса», чтобы использовать реплики A и B.');
      voiceIndex = speaker[1].toUpperCase() === 'A' ? 0 : 1;
      line = line.slice(speaker[0].length).trim();
    }
    for (const text of splitLong(line, config.engine === 'expressive' ? 270 : 350)) {
      const voice=config.paragraphMode?(findVoice(config.paragraphVoices[paragraph])||config.voices[0]):config.voices[voiceIndex];
      pieces.push({text,voice,speaker:config.paragraphMode?'P'+paragraph:voiceIndex ? 'B' : 'A',paragraph});
    }
  }
  if (pieces.length > 90) throw new Error('В одном сценарии можно озвучить до 90 фрагментов.');
  return pieces;
}

function mergedTrack(take) {
  const rate = take.parts[0].rate;
  const samples = concatPcm(take.parts.flatMap((part,index) => {
    if (index === take.parts.length - 1) return [part.samples];
    const gap = fragmentGap(take,part,take.parts[index+1]);
    return [part.samples,new Int16Array(Math.round(rate * gap / 1000))];
  }));
  const gain=Math.max(0,Math.min(2,take.voiceGain??1));if(gain!==1)for(let i=0;i<samples.length;i++)samples[i]=Math.round(Math.max(-32768,Math.min(32767,samples[i]*gain)));
  return {rate,samples};
}

function toggleMastering(value) {
  mastering = value;
  get('download-mp3').disabled = value || encodingMp3 || resultStale;
  get('download-zip').disabled = value || exporting || resultStale;
  get('download').setAttribute('aria-disabled',String(value || resultStale));
  if (value || resultStale) get('download').removeAttribute('href');
  get('master-status').textContent = value ? 'Применяем мастеринг…' : '';
}

function updateTrack() {
  const raw = mergedTrack(take);
  const revision = ++renderRevision;
  const active = take;
  setResultStale(script.value.trim() !== active.script.trim());
  const preset = active.master || 'none';
  get('track-voice-gain').value=String(active.voiceGain??1);get('track-voice-gain-value').textContent=Math.round((active.voiceGain??1)*100)+'%';
  get('master-preset').value = preset;
  const bed=active.atmosphere || 'none';
  const level=active.atmosphereLevel ?? 15;
  get('atmosphere').value=bed;
  get('atmosphere-level').value=String(level);
  get('atmosphere-level-value').textContent=level+'%';
  setGap('track-gap',active.gap);
  get('actual-duration').textContent = 'Длительность: '+formatSeconds(raw.samples.length/raw.rate);
  const fallback = active.parts.some(part=>part.fallback);
  get('fallback-note').hidden = !fallback;
  if(result.dataset.take!==active.id){
    result.dataset.take=active.id;
    result.classList.remove('arriving');
    requestAnimationFrame(()=>result.classList.add('arriving'));
  }
  result.hidden = false;
  function apply(audio,error = false) {
    if (revision !== renderRevision) return;
    const previous = fileUrl;
    renderedAudio = audio;
    fileUrl = URL.createObjectURL(makeWav(audio));
    player.src = fileUrl;
    get('download').href = fileUrl;
    if (previous) URL.revokeObjectURL(previous);
    toggleMastering(false);
    if(audio.metrics)get('master-status').textContent=audio.metrics.lufs.toFixed(1)+' LUFS · пик ≈ '+audio.metrics.estimatedTruePeak.toFixed(1)+' dBTP';
    if (error) get('master-status').textContent = 'Мастеринг не запустился. Доступна исходная дорожка.';
    showTrack(audio,active);
    window.dispatchEvent(new CustomEvent('studio-track-updated'));
    videoWorkspace?.narrationReady(active, audio);
    if (active===studioTake&&studioBridge.state==='ready') {
      studioTrack=audio;
      transferStudioTrack();
    }
  }
  if (preset === 'none' && (bed==='none' || !level)) apply(raw);
  else {
    player.pause();
    toggleMastering(true);
    const tone=active.voices.length===1 ? findVoice(active.voices[0].id)?.studioTone : 'balanced';
    (bed==='custom'?mixBackgroundMusic(raw,active.music,level):atmosphere(raw,bed,level)).then(sound=>masterAudio(sound,preset,tone)).then(apply,() => {
      if (revision !== renderRevision) return;
      active.master = active.atmosphere = 'none';
      get('atmosphere').value='none';
      get('master-preset').value = 'none';
      storeCurrent();
      apply(raw,true);
    });
  }
}

function generationError(error, config) {
  const message = ['expressive','cloud'].includes(config?.engine) || /голоса|фрагмент|Вставь|остановлена|памяти|движок/.test(error.message)
    ? error.message : 'Озвучка прервалась. Проверь подключение и попробуй ещё раз.';
  indicate(message, undefined, true);
  return message;
}

function archiveTake(entry) {
  if (!entry) return;
  const voiceInfo = ({id,title,description,engine,custom,publicId}) => ({id,title,description,engine,custom,...(publicId?{publicId,cloud:{provider:'community'}}:{})});
  return {...entry,voices:entry.voices.map(voiceInfo),
    parts:entry.parts.map(part => ({...part,voice:voiceInfo(part.voice)}))};
}

function storeCurrent() {
  powerTools?.commit(true);
  saveTake(archiveTake(take)).catch(() => indicate('Дорожка готова. История недоступна в этом браузере.'));
}

function clearTrack() {
  player.pause();
  player.removeAttribute('src');
  player.load();
  get('download').removeAttribute('href');
  if (fileUrl) URL.revokeObjectURL(fileUrl);
  fileUrl = undefined;
  renderedAudio = undefined;
  renderRevision++;
  toggleMastering(false);
  take = undefined;
  setResultStale(false);
  get('reset-fit').hidden=true;get('fit-status').textContent='';get('last-generation-cost').textContent='';
  for (const url of fragmentUrls) URL.revokeObjectURL(url);
  fragmentUrls = [];
  fragmentList.replaceChildren();
  result.hidden = true;
  montageStatus('');
  showTrack();
}

function syncEditedTake() {
  delete take.subtitleCues;
  const before = take.script;
  take.voices=[...new Map(take.parts.map(part=>[part.voice.id,part.voice])).values()];
  take.script = take.parts.map((part,index) => {
    const previous = take.parts[index-1];
    if (index && part.paragraph !== undefined && part.paragraph === previous.paragraph) return ' '+part.text;
    const line = take.dialogue ? '['+part.speaker+'] '+part.text : part.text;
    return (index ? '\n' : '')+line;
  }).join('');
  if (script.value.trim() === before) {
    script.value = take.script;
    updateCount();
    saveDraft();
  }
  updateTrack();
  storeCurrent();
}

function selectVersion(part,version,remaining) {
  if(take){beforeFit.delete(take);get('reset-fit').hidden=true;}
  const {text,samples,rate,fallback,voice,speed,cues} = part;
  const variants = [{text,samples,rate,fallback,voice,speed,cues},...remaining].slice(0,2);
  Object.assign(part,version,{variants,fallback:Boolean(version.fallback)});
  fragmentEdits.delete(part);
  syncEditedTake();
  showFragments();
}

function fragmentControl(text,label,action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  if (label) {
    button.setAttribute('aria-label',label);
    button.title = label;
  }
  button.addEventListener('click',action);
  return button;
}

function versionsPanel(part,index) {
  if (!part.variants?.length) return;
  const details = document.createElement('details');
  details.className = 'fragment-versions';
  const summary = document.createElement('summary');
  summary.textContent = 'Предыдущие дубли (' + part.variants.length + ')';
  details.append(summary);
  for (const [versionIndex,version] of part.variants.entries()) {
    const item = document.createElement('div');
    item.className = 'fragment-variant';
    const label = document.createElement('span');
    label.textContent = version.text;
    const audio = document.createElement('audio');
    audio.controls = true;
    audio.preload = 'none';
    audio.setAttribute('aria-label','Фрагмент ' + (index+1) + ', дубль ' + (versionIndex+1));
    audio.addEventListener('play',() => {
      player.pause();
      stopPreview();
      for (const other of fragmentList.querySelectorAll('audio')) if (other !== audio) other.pause();
    });
    details.addEventListener('toggle',async() => {
      if(details.open&&!audio.getAttribute('src')){try{await resolveVariant(version);if(audio.isConnected)audio.src=fragmentWav(version);}catch(error){indicate(error.message,undefined,true);}}
      if (!details.open) audio.pause();
    });
    const apply = fragmentControl('Вернуть дубль',null,async() => {
      if (busy) return;
      if (fragmentEdits.has(part) && !window.confirm('Заменить текст фрагмента текстом из этого дубля?')) return;
      const active=take;apply.disabled=true;try{await resolveVariant(version);if(take===active&&!busy)selectVersion(part,version,part.variants.filter(item=>item!==version));}catch(error){indicate(error.message,undefined,true);}finally{apply.disabled=false;}
    });
    item.append(label,audio,apply);
    details.append(item);
  }
  return details;
}

function formatSeconds(seconds) {
  return seconds.toLocaleString('ru-RU',{maximumFractionDigits:1}) + ' с';
}

function fragmentWav(part) {
  const url = URL.createObjectURL(makeWav(part));
  fragmentUrls.push(url);
  return url;
}

function showFragments() {
  for (const url of fragmentUrls) URL.revokeObjectURL(url);
  fragmentUrls = [];
  fragmentList.replaceChildren();
  for (const [index, part] of take.parts.entries()) {
    const row = document.createElement('div');
    row.className = 'fragment';
    const dragHandle=document.createElement('button');dragHandle.type='button';dragHandle.className='fragment-drag-handle';dragHandle.draggable=true;dragHandle.textContent='Переместить';dragHandle.setAttribute('aria-label','Перетащить фрагмент '+(index+1));dragHandle.addEventListener('dragstart',event=>{if(busy){event.preventDefault();return;}event.dataTransfer.setData('application/x-golosovaya-fragment',String(index));});row.addEventListener('dragover',event=>{if(!busy&&event.dataTransfer.types.includes('application/x-golosovaya-fragment')){event.preventDefault();row.classList.add('drag-over');}});row.addEventListener('dragleave',()=>row.classList.remove('drag-over'));row.addEventListener('drop',event=>{event.preventDefault();row.classList.remove('drag-over');if(busy)return;const raw=event.dataTransfer.getData('application/x-golosovaya-fragment');if(!/^\d+$/.test(raw))return;const from=Number(raw);if(from===index||from>=take.parts.length)return;powerTools?.commit(true);const [part]=take.parts.splice(from,1);take.parts.splice(index,0,part);syncEditedTake();showFragments();});row.append(dragHandle);
    const voice = document.createElement('span');
    voice.className = 'fragment-label';
    voice.textContent = (index + 1) + ' · ' + (part.fallback ? part.voice.title+' · облачный резерв' : part.voice.title) + ' · ' + formatSeconds(part.samples.length / part.rate);
    const field = document.createElement('textarea');
    field.rows = 2;
    field.maxLength = take.engine === 'expressive' ? 300 : 350;
    field.setAttribute('aria-label', 'Фрагмент ' + (index + 1));
    field.value = fragmentEdits.get(part) ?? part.text;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Переозвучить';
    button.dataset.regenerate = '';
    if (take.engine === 'fish' || retiredVoice(part.voice.id)) {
      button.hidden = true;
      field.readOnly = true;
    }
    const voiceSelect=document.createElement('select');
    voiceSelect.setAttribute('aria-label','Голос фрагмента '+(index+1));
    for(const voice of [...voicesFor('cloud'),...voicesFor('expressive')])voiceSelect.add(new Option(voice.title,voice.id));
    voiceSelect.value=part.voice.id;
    const speedSelect=document.createElement('select');speedSelect.setAttribute('aria-label','Темп фрагмента '+(index+1));
    for(const speed of [.9,1,1.1,1.2])speedSelect.add(new Option(speed+'×',speed));speedSelect.value=String(part.speed||take.speed);
    const localTools=document.createElement('div');localTools.className='fragment-voice-tools';
    for(const [text,select] of [['Диктор',voiceSelect],['Темп',speedSelect]]){const label=document.createElement('label');label.className='select-label';label.append(text,select);localTools.append(label);}
    button.addEventListener('click', async () => {
      const text = field.value.trim();
      if (!text || busy) return;
      const currentTake = take;
      setBusy(true);
      button.textContent = 'Озвучиваем…';
      player.pause();
      indicate('Переозвучиваем фрагмент ' + (index + 1) + '…');
      get('retry-generation').hidden = true;
      try {
        const selected=findVoice(voiceSelect.value)||part.voice;
        const speed=Number(speedSelect.value)||currentTake.speed;
        const audio = await makeSpeech(text, selected, {...currentTake,speed,generationBatch:crypto.randomUUID(),quality:selected.custom?currentTake.quality:'standard'});
        beforeFit.delete(currentTake);get('reset-fit').hidden=true;
        selectVersion(part,{text,voice:selected,speed,...audio},part.variants || []);
        indicate('Фрагмент '+(index+1)+' обновлён. Остальная дорожка сохранена.');
        const replacement = fragmentList.children[index]?.querySelector('[data-regenerate]');
        if (replacement) {
          replacement.textContent = 'Готово ✓';
          replacement.focus({preventScroll:true});
        }

      } catch (error) {
        button.title = generationError(error, currentTake);
        button.textContent = 'Повторить';
      } finally {
        setBusy(false);
      }
    });
    field.addEventListener('input', () => {
      if (field.value === part.text) fragmentEdits.delete(part);
      else fragmentEdits.set(part,field.value);
      if (!busy) button.textContent = 'Переозвучить';
    });
    const wordline=document.createElement('p');wordline.className='fragment-wordline';wordline.setAttribute('aria-label','Исправить произношение фрагмента '+(index+1));const renderWords=()=>clickableWords(wordline,field.value,(word,b)=>creatorTools?.word(word,b,row));renderWords();field.addEventListener('input',renderWords);row.append(wordline);
    const controls = document.createElement('div');
    controls.className = 'fragment-controls';
    const actions = document.createElement('div');
    actions.className = 'fragment-actions';
    const listen = document.createElement('button');
    listen.type = 'button';
    listen.textContent = 'Послушать';
    listen.setAttribute('aria-expanded','false');
    const audioPlayer = document.createElement('audio');
    audioPlayer.controls = true;
    audioPlayer.hidden = true;
    audioPlayer.setAttribute('aria-label','Прослушать фрагмент ' + (index + 1));
    listen.addEventListener('click',() => {
      audioPlayer.hidden = !audioPlayer.hidden;
      listen.setAttribute('aria-expanded',String(!audioPlayer.hidden));
      if (audioPlayer.hidden) audioPlayer.pause();
      else {
        if (!audioPlayer.src) audioPlayer.src = fragmentWav(part);
        audioPlayer.play().catch(() => {});
      }
    });
    audioPlayer.addEventListener('play',() => {
      player.pause();
      stopPreview();
      for (const other of fragmentList.querySelectorAll('audio')) if (other !== audioPlayer) other.pause();
    });
    const download = document.createElement('button');
    download.type = 'button';
    download.textContent = 'WAV ↓';
    download.setAttribute('aria-label','Скачать WAV фрагмента ' + (index + 1));
    download.addEventListener('click',() => downloadFile(makeWav(part),'golosovaya-f' + (index+1) + '.wav'));
    actions.append(listen,download,button);
    for (const [step,arrow,label] of [[-1,'↑','Поднять'],[1,'↓','Опустить']]) {
      const position = index+step;
      if (position < 0 || position >= take.parts.length) continue;
      actions.append(fragmentControl(arrow,label + ' фрагмент ' + (index+1),() => {
        if (busy) return;
        [take.parts[index],take.parts[position]] = [take.parts[position],take.parts[index]];
        syncEditedTake();
        showFragments();
        fragmentList.children[position]?.querySelector('textarea')?.focus({preventScroll:true});
      }));
    }
    controls.append(localTools,actions,audioPlayer);
    const versions = versionsPanel(part,index);
    if (versions) controls.append(versions);
    if (index < take.parts.length - 1) {
      const label = document.createElement('label');
      label.className = 'select-label fragment-options';
      label.append('Пауза после');
      const gap = document.createElement('select');
      for (const [value,label] of [['','Как во всей дорожке'],['0','Без паузы'],['100','0,1 с'],['350','0,35 с'],['800','0,8 с'],['1500','1,5 с']]) {
        gap.add(new Option(label,value));
      }
      if (part.gapAfter !== undefined && !Array.from(gap.options).some(option=>option.value===String(part.gapAfter))) {
        gap.add(new Option(formatSeconds(part.gapAfter/1000),String(part.gapAfter)));
      }
      gap.value = part.gapAfter === undefined ? '' : String(part.gapAfter);
      gap.addEventListener('change',() => {
        delete take.subtitleCues;
        if (gap.value === '') delete take.parts[index].gapAfter;
        else take.parts[index].gapAfter = Number(gap.value);
        updateTrack();
        storeCurrent();
      });
      label.append(gap);
      controls.append(label);
    }
    row.append(voice,field,wordline,controls,fragmentStudioTools(part,index,field));
    fragmentList.append(row);
  }
}

function selectedVoices(engine) {
  const options = voicesFor(engine);
  if (get('dialogue').checked) {
    return ['voice-a','voice-b'].map(id => options.find(voice => voice.id === get(id).value));
  }
  return [options.find(voice => voice.id === get('voices').querySelector('input:checked')?.value)];
}

function readConfiguration() {
  const engine = get('engine').value;
  return cloneDefaults({
    engine,intensity:Number(get('intensity').value),volume:Number(get('volume').value),
    speed:Number(get('speed').value),gap:readGap('gap'),
    dialogue:get('dialogue').checked,paragraphMode:get('paragraph-mode').checked,paragraphVoices:[...paragraphVoices],voices:get('paragraph-mode').checked?[...new Set(script.value.trim().split(/\n+/).map((_,i)=>paragraphVoices[i]||selectedVoices(engine)[0]?.id))].map(findVoice):selectedVoices(engine),script:script.value.trim(),dictionary:dictionary.value,
    atmosphere:get('atmosphere').value,atmosphereLevel:Number(get('atmosphere-level').value),subtitleStyle:get('subtitle-style').value,quality:get('generation-quality').value,allowReserve:get('allow-reserve').checked,studioMaster:get('editor-master').value,tiktok:get('tiktok-mode').checked,target:Number(get('tiktok-target').value)
  });
}

function signature(config) {
  const {voices,script,target,generationBatch,jobId,ownerId,...settings} = config;
  return JSON.stringify({...settings,voices:voices.map(voice => voice?.id)});
}

async function transferStudioTrack() {
  const retry=get('video-bridge-retry');
  retry.hidden=true;
  if (!studioTrack||take!==studioTake||studioBridge?.state!=='ready') return;
  await studioBridge.transfer(studioTrack);
  retry.hidden=studioBridge.state!=='ready'||take!==studioTake;
}

async function generateTrack(resume = false) {
  if (busy) return;
  const config = readConfiguration();
  const invalid=auditScript(config.script).find(issue=>issue.type==='tag');if(invalid){indicate(invalid.message+': '+invalid.text+'. Открой «Проверка сценария» для исправления.',undefined,true);return;}
  const balanceBefore=accountState().balance?{...accountState().balance}:null,ownerBefore=accountState().user?.id;
  const key = signature(config);
  if (!config.script) {
    indicate('Вставь текст для озвучки.',undefined,true);
    script.focus();
    return;
  }
  if(config.paragraphMode&&config.voices.length>5){indicate('Выбери не больше пяти персонажей.',undefined,true);return;}
  if(get('atmosphere').value==='custom'&&!selectedMusic){indicate('Загрузи свой музыкальный трек или выбери другую атмосферу.',undefined,true);return;}
  if (config.voices.some(voice => !voice)) {
    indicate('Выбери голос для озвучки.',undefined,true);
    return;
  }
  if (config.script.length > script.maxLength) {
    indicate('Сократи сценарий до ' + script.maxLength.toLocaleString('ru-RU') + ' символов для выбранного движка.',undefined,true);
    return;
  }
  let pieces;
  try {
    pieces = splitScript(config.script,config);
    if (!pieces.length) throw new Error('Вставь текст для озвучки.');
  } catch (error) {
    generationError(error,config);
    return;
  }
  config.generationBatch=resume&&interrupted?.generationBatch?interrupted.generationBatch:crypto.randomUUID();
  const remaining=accountState().balance?.remaining;const estimateText=get('token-estimate').dataset.tokens;
  if(!resume&&remaining!==undefined&&Number(estimateText)>remaining&&config.engine!=='expressive'){indicate('На весь сценарий нужно до '+estimateText+' токенов, доступно '+remaining+'. Сократи текст или пополни баланс.',undefined,true);return;}
  const completed = interrupted?.parts || [];
  const prefixMatches = completed.every((part,index) => {
    const next = pieces[index];
    return next && part.text === next.text && part.voice.id === next.voice.id && part.speaker === next.speaker && part.paragraph === next.paragraph;
  });
  if (resume && (interrupted?.key !== key || !prefixMatches)) {
    indicate('Готовые фрагменты или настройки изменились. Нажми «Озвучить текст», чтобы начать заново.',undefined,true);
    return;
  }
  const parts = resume ? completed : [];
  const checkpointId=resume&&interrupted?.checkpointId?interrupted.checkpointId:Date.now()+'-'+crypto.randomUUID();
  const checkpointCreated=Date.now();
  config.ownerId=accountState().user?.id||'guest';
  config.jobId=config.ownerId==='guest'?undefined:config.generationBatch;
  const storedDraft=editorDraft();
  setBusy(true);
  if(config.jobId&&!resume){try{await api('/api/jobs/'+config.jobId,{method:'POST',body:JSON.stringify({config:storedDraft,total:pieces.length,title:config.script.slice(0,80)})});}catch(error){generationError(error,config);setBusy(false);return;}}
  try{localStorage.setItem(pendingKey(),JSON.stringify({id:config.jobId,checkpointId,generationBatch:config.generationBatch,draft:storedDraft,key}));}catch{}
  const reserves=new Set(parts.filter(part=>part.fallback).map(part=>part.voice.id));
  interrupted = undefined;
  get('retry-generation').hidden = true;
  countEvent('start');
  player.pause();
  stopPreview();
  const generationStartedAt = Date.now();
  let generationPart = 'Подготовка озвучки';
  const showGenerationElapsed = () => {
    const elapsed = Math.floor((Date.now() - generationStartedAt) / 1000);
    const minutes = String(Math.floor(elapsed / 60)).padStart(2,'0');
    const seconds = String(elapsed % 60).padStart(2,'0');
    get('generation-step').textContent = generationPart + ' · прошло ' + minutes + ':' + seconds + ' · ожидание зависит от длины текста и очереди';
  };
  const generationTimer = setInterval(showGenerationElapsed,1000);
  try {
    for (let index = parts.length; index < pieces.length; index++) {
      const part = pieces[index];
      generationPart = 'Фрагмент ' + (index + 1) + ' из ' + pieces.length;
      showGenerationElapsed();
      get('generation-step').hidden = false;
      indicate('Готовим озвучку…');
      const audio = await makeSpeech(part.text,part.voice,config,indicate,reserves);
      parts.push({...part,...audio});
      try{await saveTake(archiveTake({...config,id:checkpointId,created:checkpointCreated,parts:[...parts],incomplete:index<pieces.length-1,master:config.studioMaster||'studio'}));if(config.jobId)await api('/api/jobs/'+config.jobId,{method:'PATCH',body:JSON.stringify({state:index===pieces.length-1?'ready':'running',completed:parts.length,checkpointId})});}catch(error){get('sync-status').textContent=error.message;}
    }
    const created = Date.now();
    take = {...config,music:selectedMusic,id:checkpointId,created,parts,master:config.studioMaster || 'studio'};
    if (studioBridge?.state==='ready') {
      const normalize=text=>text.trim().replace(/\s+/g,' ');
      if (normalize(config.script)===normalize(studioBridge.script)) {
        studioTake=take;
        studioTrack=undefined;
      } else {
        get('video-transfer-status').hidden=false;
        get('video-transfer-status').textContent='Сценарий изменился. Чтобы звук совпадал с видео, начни передачу заново из Studio.';
      }
    }
    montageStatus('');
    updateTrack();
    showFragments();
    indicate('');
    countEvent('ready');
    try{localStorage.removeItem(pendingKey());}catch{}
    get('resume-job-banner').hidden=true;
    storeCurrent();
    result.scrollIntoView({behavior:'instant',block:'start'});
    return take;
  } catch (error) {
    interrupted = {key,parts,generationBatch:config.generationBatch,checkpointId};
    if(config.jobId)api('/api/jobs/'+config.jobId,{method:'PATCH',body:JSON.stringify({state:error.name==='AbortError'?'paused':'failed',completed:parts.length,error:error.message})}).catch(()=>{});
    get('retry-generation').hidden = false;
    get('retry-generation').textContent=parts.length?'Продолжить с этого фрагмента':'Повторить генерацию';
    generationError(error,config);
    return null;
  } finally {
    clearInterval(generationTimer);
    get('generation-step').hidden = true;
    setBusy(false);
    refreshAccount().then(state=>{if(ownerBefore&&state.user?.id===ownerBefore&&balanceBefore?.period===state.balance?.period){const spent=Math.max(0,state.balance.used-balanceBefore.used);get('last-generation-cost').textContent='Списано / зарезервировано за этот запуск: '+spent.toLocaleString('ru-RU')+' токенов. Готовые части сохраняются; неудачные запросы возвращаются на баланс.';}}).catch(()=>{});
  }
}

generate.addEventListener('click',() => generateTrack());
get('retry-generation').addEventListener('click',() => generateTrack(true));
function showGap(id) {
  const field = get(id);
  const milliseconds = field.dataset.original ? Number(field.dataset.original) : Number(field.value);
  get(id+'-value').textContent = (milliseconds/1000).toLocaleString('ru-RU',{maximumFractionDigits:2})+' с';
}

function setGap(id,value) {
  const field = get(id);
  field.value = String(value ?? 350);
  if (value !== undefined && Number(field.value) !== Number(value)) field.dataset.original = String(value);
  else delete field.dataset.original;
  showGap(id);
}

function readGap(id) {
  const field = get(id);
  return Number(field.dataset.original ?? field.value);
}

get('track-gap').addEventListener('input',event => {
  delete event.target.dataset.original;
  showGap('track-gap');
});
get('track-gap').addEventListener('change',event => {
  if (!take || busy) return;
  delete take.subtitleCues;take.gap = Number(event.target.value);
  setGap('gap',take.gap);
  updateTrack();
  updateCount();
  saveDraft();
  storeCurrent();
});

function setPreviewButton(button, playing) {
  button.setAttribute('aria-pressed', String(playing));
  button.setAttribute('aria-label', (playing ? 'Остановить пример · ' : 'Послушать голос · ') + button.dataset.name);
}

function stopPreview() {
  ++previewRevision;
  previewController?.abort();
  previewController=undefined;
  get('listen-demo').setAttribute('aria-pressed','false');
  get('listen-demo').textContent = '▶︎ Послушать пример';
  previewAudio.pause();
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
  }
  if (activePreview) setPreviewButton(activePreview, false);
  activePreview = undefined;
}

async function playVoice(voice, button, demoGenre='classic') {
  const same = button && button === activePreview;
  stopPreview();
  for (const audio of fragmentList.querySelectorAll('audio')) audio.pause();
  if (same) return;
  const revision = previewRevision;
  player.pause();
  if (button) {
    activePreview = button;
    setPreviewButton(button, true);
  }
  try {
    if (voice.source) {
      previewUrl = URL.createObjectURL(voice.source);
      previewAudio.src = previewUrl;
    } else {
      const controller=new AbortController();
      previewController=controller;
      const synthesize=await openCloudVoice(voice,controller.signal,{demo:!voice.custom,demoGenre});
      const audio=await synthesize('Когда поезд ушёл, на платформе стало тихо.',()=>{});
      if(revision!==previewRevision)return;
      const samples=applyStyle(audio,24000);
      const mastered=await masterAudio({samples,rate:24000},voice.studioTone?'studio':'none',voice.studioTone);
      if(revision!==previewRevision)return;
      previewUrl=URL.createObjectURL(makeWav(mastered));
      previewAudio.src=previewUrl;
    }
    await previewAudio.play();countEvent('demo');
  } catch (error) {
    if (revision !== previewRevision || error.name === 'AbortError') return;
    stopPreview();
    throw error;
  }
}

function appendOption(select, voice) {
  const option = document.createElement('option');
  option.value = voice.id;
  option.textContent = voice.title;
  select.append(option);
}

function renderVoices(preferred, onlyCasting = false) {
  const engine = get('engine').value;
  const voices = voicesFor(engine);
  for (const [index,id] of ['voice-a','voice-b'].entries()) {
    const select = get(id);
    const previous = select.value;
    select.replaceChildren();
    for (const voice of voices) appendOption(select, voice);
    select.value = voices.some(voice => voice.id === previous) ? previous : voices[index % voices.length]?.id;
  }
  if (onlyCasting) return;
  const root = get('voices');
  const current = canonicalVoiceId(preferred || root.querySelector('input:checked')?.value);
  const selected = voices.find(voice => voice.id === current) || voices.find(voice => voice.id === defaultVoice) || voices[0];
  const quick = get('voice-quick');
  quick.replaceChildren();
  voices.forEach(voice => appendOption(quick,voice));
  if (selected) quick.value = selected.id;
  get('edit-selected-clone').hidden=!(selected?.custom&&selected.source&&!selected.publicId);
  root.replaceChildren();
  const visible = selected ? [selected,...voices.filter(voice => voice.id !== selected.id)].slice(0,5) : [];
  for (const voice of visible) {
    const card = document.createElement('div');
    card.className = 'voice';
    card.dataset.color=voice.color || 'violet';
    card.innerHTML = '<label class="voice-label"><input type="radio" name="voice"><span class="avatar" aria-hidden="true"></span><span><span class="voice-name"></span><span class="voice-caption"></span></span></label><button class="preview" type="button"></button>';
    const radio = card.querySelector('input');
    radio.value = voice.id;
    radio.checked = voice.id === selected.id;
    radio.disabled = busy;
    radio.addEventListener('change',() => {
      quick.value = radio.value;
      if(voice.custom&&voice.cloud){get('editor-master').value='clean';get('atmosphere').value='none';get('speed').value='1';get('volume').value='0';get('allow-reserve').checked=false;}else if(voice.studioTone)get('editor-master').value='studio';
      saveDraft();
    });
    card.querySelector('.avatar').innerHTML='<i></i><i></i><i></i><i></i><i></i>';
    card.querySelector('.voice-name').textContent = voice.title;
    card.querySelector('.voice-caption').textContent = voice.description;card.title=voiceAvailability(voice).label+' · '+voiceAvailability(voice).detail;
    const button = card.querySelector('button');
    button.dataset.name = voice.title;
    setPreviewButton(button, false);
    button.hidden = !voice.source && voice.cloud?.provider!=='edge-free';
    button.addEventListener('click', () => {
      get('preview-message').hidden = true;
      playVoice(voice, button).catch(error => {
        get('preview-message').textContent = 'Пример голоса не загрузился. Попробуй ещё раз.';
        get('preview-message').hidden = false;
      });
    });
    root.append(card);
  }
}

function updateCount() {
  get('count').textContent = script.value.length.toLocaleString('ru-RU') + ' / ' + script.maxLength.toLocaleString('ru-RU');
  const config = readConfiguration();
  get('count').dataset.nearLimit=String(script.value.length>=script.maxLength*.9);
  const estimate = get('duration-estimate');
  estimate.hidden = true;estimate.dataset.seconds='0';
  try {
    const pieces = splitScript(config.script,config);
    const rules = pronunciationRules(config.dictionary || '');
    let words = 0;
    let tokenEstimate=0;
    let explicitPauses = 0;
    for (const piece of pieces) {
      for (const part of speechParts(piece.text,350)) {
        if (part.pause) explicitPauses += part.pause;
        if (part.effect) explicitPauses += effectSeconds(part.effect);
        if (part.text) {
          const spoken = normalizedSpeech(part.text,rules);
          tokenEstimate+=Array.from(spoken).length;
          words += (spoken.match(/[\p{L}\p{N}]+(?:[-–][\p{L}\p{N}]+)*/gu)?.length || 0) / styleSpeed(part.style);
        }
      }
    }
    get('token-estimate').dataset.tokens=String(tokenEstimate*(config.quality==='hd'?3:1));
    const ownProvider=config.voices.length&&config.voices.every(voice=>voice?.custom&&!voice.publicId&&voice.cloud?.provider!=='hosted')&&config.quality!=='hd';
    get('token-estimate').textContent=config.engine==='expressive'||ownProvider&&currentCloud().provider==='zonos3'?'На устройстве · без токенов':ownProvider?'Свой провайдер · его тарифы':'≈ '+(tokenEstimate*(config.quality==='hd'?3:1)).toLocaleString('ru-RU')+' токенов';
    if (!words && !explicitPauses) return;
    const breaks = pieces.filter((piece,index) => index && piece.paragraph !== pieces[index-1].paragraph).length;
    const pauses = explicitPauses + breaks * config.gap / 1000;
    const seconds=Math.max(1,Math.round(words/(2.35*config.speed)+pauses));
    const format=seconds<=15 ? 'короткий формат' : seconds<=60 ? 'вертикальный ролик' : 'длинная история';
    const target=config.tiktok ? ' · цель '+config.target+' с' : '';
    estimate.dataset.timing=seconds<=15?'short':seconds<=60?'medium':'long';
    estimate.dataset.nearLimit=String(config.tiktok && seconds>=config.target*.9);
    estimate.dataset.seconds=String(seconds);
    window.dispatchEvent(new CustomEvent('studio-editor-updated'));
    estimate.textContent='≈ '+seconds+' с · '+format+target;
    estimate.hidden = false;
  } catch { /* Invalid scripts show an explanation when the user starts generation. */ }
}

function editorDraft() {
  const {voices,...settings} = readConfiguration();
  return {...settings,script:script.value,voiceIds:voices.map(voice => voice?.id),projectId:projects.current()};
}

function saveDraft() {
  const draft = editorDraft();
  powerTools?.commit();
  window.dispatchEvent(new CustomEvent('studio-editor-updated'));
  try { localStorage.setItem(draftKey(),JSON.stringify(draft)); } catch { /* The editor remains available. */ }
}

function loadDraft() {
  let draft;
  try { draft = JSON.parse(localStorage.getItem(draftKey())); } catch { return false; }
  if (!draft || typeof draft.script !== 'string') return false;
  applyDraft(draft);
  return true;
}

function applyDraft(draft) {
  get('allow-reserve').checked=Boolean(draft.allowReserve);
  get('generation-quality').value=draft.quality==='hd'&&accountState().hdReady?'hd':'standard';
  get('atmosphere').value=['none','dark','rain','pulse'].includes(draft.atmosphere)?draft.atmosphere:'none';get('atmosphere-level').value=String(draft.atmosphereLevel??15);get('subtitle-style').value=['dynamic','minimal','cinema'].includes(draft.subtitleStyle)?draft.subtitleStyle:'dynamic';get('vertical-preview').dataset.style=get('subtitle-style').value;
  paragraphVoices=Array.isArray(draft.paragraphVoices)?draft.paragraphVoices.map(canonicalVoiceId):[];get('paragraph-mode').checked=Boolean(draft.paragraphMode);
  script.value = draft.script;
  dictionary.value = draft.dictionary || '';
  get('editor-master').value=['studio','none','clean','podcast','horror','radio','tiktok'].includes(draft.studioMaster)?draft.studioMaster:'studio';
  projects.setCurrent(draft.projectId);
  get('engine').value = draft.engine==='expressive' && !retiredVoice(draft.voiceIds?.[0]) && voicesFor('expressive').length ? 'expressive' : 'cloud';
  get('dialogue').checked = Boolean(draft.dialogue);
  get('tiktok-mode').checked=Boolean(draft.tiktok || campaignEntry);
  if([15,30,60].includes(draft.target))get('tiktok-target').value=String(draft.target);
  setGap('gap',campaignEntry && !draft.tiktok ? 150 : draft.gap);
  for (const id of ['speed','intensity','volume']) {
    if (Array.from(get(id).options).some(option => option.value === String(draft[id]))) get(id).value = String(draft[id]);
  }
  updateMode(draft.voiceIds?.[0]);
  for (const [index,id] of ['voice-a','voice-b'].entries()) {
    const voice = canonicalVoiceId(draft.voiceIds?.[index]);
    if (Array.from(get(id).options).some(option => option.value === voice)) get(id).value = voice;
  }
  refreshParagraphs();updateCount();
}

function updateMode(voice) {
  const engine=get('engine').value;
  const expressive=engine==='expressive';
  get('engine').querySelector('[value="expressive"]').hidden=!voicesFor('expressive').length;
  if(!busy)workers.select(engine);
  get('prepare-expressive').hidden=!expressive;
  get('editor-cloud-settings').hidden=expressive;
  const tiktok=get('tiktok-mode').checked;
  document.body.classList.toggle('mode-tiktok',tiktok);
  get('tiktok-templates').hidden=!tiktok;
  script.maxLength=5000;
  get('intensity-setting').hidden=!expressive;
  get('volume-setting').hidden=false;
  get('engine-note').textContent=expressive
    ? 'Локальные клоны: лимит 25 секунд на фрагмент. Другой голос используется только с твоего разрешения.'
    : 'Пять дикторских профилей с индивидуальной подачей. Мастеринг применяется к готовой дорожке.';
  get('mobile-engine-note').textContent = get('engine-note').textContent;
  const dialogue = get('dialogue').checked;
  get('voice-choice').classList.toggle('in-dialogue',dialogue);
  get('speaker-tags').hidden = get('casting').hidden = !dialogue;
  get('editor-hint').textContent=get('paragraph-mode').checked?'Выбери диктора у каждого абзаца':dialogue?'Начни реплику с [A] или [B]':'Переносы строк сохраняются в редакторе; озвучка одним голосом будет цельной';
  refreshParagraphs();
  renderVoices(voice);
  updateCount();
}

function insertText(text, newLine = false) {
  const start = script.selectionStart;
  const end = script.selectionEnd;
  const before = script.value.slice(0,start);
  const startsAfterText = before.split('\n').at(-1).trim();
  const prefix = newLine ? (startsAfterText ? '\n' : '') : (start && !/\s/u.test(before.at(-1)) ? ' ' : '');
  if (script.value.length - (end - start) + prefix.length + text.length + 1 > script.maxLength) return;
  script.setRangeText(prefix + text + ' ', start, end, 'end');
  script.focus();
  updateCount();
  saveDraft();
}

function restoreTake(entry,project) {
  if (busy) return;
  projects.setCurrent(project?.id);
  dictionary.value = entry.dictionary || '';
  get('editor-master').value=['studio','none','clean','podcast','horror','radio','tiktok'].includes(entry.master)?entry.master:'studio';
  montageStatus('');
  take = entry;selectedMusic=entry.music;paragraphVoices=entry.paragraphVoices||[];get('paragraph-mode').checked=Boolean(entry.paragraphMode);get('music-status').textContent=entry.music?'Свой трек: '+entry.music.name:'';get('music-upload-label').hidden=entry.atmosphere!=='custom';get('subtitle-style').value=entry.subtitleStyle||'dynamic';get('vertical-preview').dataset.style=get('subtitle-style').value;
  get('engine').value = entry.engine==='expressive' && !retiredVoice(entry.voices[0].id) ? 'expressive' : 'cloud';
  get('dialogue').checked = entry.dialogue;
  get('tiktok-mode').checked=Boolean(entry.tiktok || campaignEntry);
  get('speed').value = String(entry.speed);
  setGap('gap',entry.gap);
  get('volume').value = String(entry.volume);
  get('intensity').value = String(entry.intensity || .5);
  entry.voices.forEach(rememberVoice);
  script.value = entry.script;
  updateMode(entry.voices[0].id);
  if (entry.dialogue && entry.engine !== 'fish') {
    if (findVoice(entry.voices[0].id)) get('voice-a').value = canonicalVoiceId(entry.voices[0].id);
    if (findVoice(entry.voices[1].id)) get('voice-b').value = canonicalVoiceId(entry.voices[1].id);
  }
  updateTrack();
  showFragments();
  saveDraft();
  setView('editor');
  result.scrollIntoView({block:'start'});
}

async function showHistory() {
  const list = get('history-list');
  const status = get('history-status');
  list.replaceChildren();
  status.hidden = true;
  try {
    const entries = await listTakes();
    for (const entry of entries) {
      const row = document.createElement('article');
      row.className = 'history-card';
      const details = document.createElement('div');
      const name = document.createElement('h3');
      name.textContent = entry.script.slice(0,90);
      const meta = document.createElement('p');
      const time = new Date(entry.created).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});
      meta.textContent = (entry.incomplete?'Сохранено частично · ':'') + time + ' · ' + entry.voices.map(voice => voice.title).join(' / ');
      details.append(name,meta);
      const controls = document.createElement('div');
      controls.className = 'entry-actions';
      const open = document.createElement('button');
      open.type = 'button';
      open.textContent = 'Открыть';
      open.className = 'outline-button';
      open.addEventListener('click', async () => {try{restoreTake(entry.cloudId?await cloudRead(entry.cloudId):entry);}catch(error){status.hidden=false;status.textContent=error.message;}});
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Удалить';
      remove.className = 'outline-button';
      remove.addEventListener('click', async () => {
        try {
          await deleteTake(entry.id);
          showHistory();
        } catch {
          status.hidden = false;
          status.textContent = 'Не удалось удалить озвучку.';
        }
      });
      controls.append(open,remove);
      row.append(details,controls);
      list.append(row);
    }
    if (!entries.length) {
      status.hidden = false;
      status.textContent = 'Здесь появится первая готовая дорожка.';
    }
  } catch {
    status.hidden = false;
    status.textContent = 'История недоступна в этом браузере.';
  }
}

function setView(next) {
  if(!['editor','video','library','history','projects','pricing','account','admin'].includes(next))return;
  history.replaceState(null,'',location.pathname+location.search+(next==='editor'?'':'#'+next));
  const changed = view !== next;
  view = next;
  document.body.dataset.view=next;
  const activeFlowStep = next === 'video' ? 'video' : next === 'editor' && take ? 'voice' : 'script';
  const flowOrder = ['script','voice','video','export'];
  const activeFlowIndex = flowOrder.indexOf(activeFlowStep);
  for (const step of document.querySelectorAll('[data-flow-step]')) {
    const stepIndex = flowOrder.indexOf(step.dataset.flowStep);
    step.classList.toggle('is-current', stepIndex === activeFlowIndex);
    step.classList.toggle('is-done', stepIndex >= 0 && stepIndex < activeFlowIndex);
  }
  if (changed && next === 'video') window.scrollTo(0,0);
  for (const button of document.querySelectorAll('[data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  for (const name of ['editor','video','library','history','projects','pricing','account','admin']) get(name + '-view').hidden = name !== view;
  videoWorkspace?.show(view === 'video');
  if (view === 'history') showHistory();
  if (view === 'projects') projects.refresh();
  if(view==='admin')loadDashboard();
  if(view==='pricing')countEvent('pricing');
}

function openProjectDraft(draft) {
  clearTrack();
  interrupted = undefined;
  get('retry-generation').hidden = true;
  indicate('');
  editedSinceLoad = true;
  applyDraft(draft);
  saveDraft();
  setView('editor');
  get('editor').scrollIntoView({block:'start'});
}

const projects = initializeProjects({
  busy:() => busy,
  draft:editorDraft,
  take:() => archiveTake(take),
  saveDraft,
  confirmSwitch(draft) {
    const current = editorDraft();
    if (!current.script.trim() || current.script === draft.script && current.dictionary === draft.dictionary) return true;
    return window.confirm('Открыть проект и заменить сценарий в редакторе?');
  },
  create() {
    const draft = {...editorDraft(),script:'',dictionary:'',dialogue:false,projectId:undefined};
    openProjectDraft(draft);
    script.focus();
  },
  open(project) { openProjectDraft(project.draft); },
  openAudio(project) { restoreTake(project.take,project); },
  empty() {
    setView('editor');
    indicate('Вставь сценарий, чтобы сохранить проект.',undefined,true);
    script.focus();
  },
  saved(name) {
    const message = 'Сохранено в проект «' + name + '».';
    if (view === 'editor') montageStatus(message);
    else {
      get('projects-status').textContent = message;
      get('projects-status').hidden = false;
    }
  }
});

const compareDialog = get('compare-dialog');
function compareStatus(message) {
  get('compare-status').hidden = !message;
  get('compare-status').textContent = message;
}

function clearComparison() {
  for (const id of ['compare-source','compare-audio']) {
    const audio = get(id);
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
  for (const url of comparisonUrls) URL.revokeObjectURL(url);
  comparisonUrls.clear();
  get('compare-result').hidden = true;
}

function openComparison(voice) {
  if (busy) return;
  comparisonVoice = voice;
  get('compare-reference-field').hidden=!voice.custom||Boolean(voice.publicId);
  get('compare-reference-text').value=voice.referenceText||'';
  get('compare-reference-status').textContent='';get('compare-fish-profile').hidden=!voice.cloud||Boolean(voice.publicId);get('compare-fish-status').textContent=voice.fishReference?.id?'Приватный профиль Fish Audio сохранён. Для озвучки выбери Fish Audio в настройках.':'';
  get('compare-reference-replace').hidden=!voice.cloud||Boolean(voice.publicId);
  get('compare-reference-file').value='';
  get('compare-reference-note').textContent=voice.referenceVersion===3?'Чистый референс: один канал, без компрессии и эффектов.':'Старый образец мог быть сохранён с прежней обработкой. Если он уже звучит глухо или с эхом, замени его исходным файлом: потерянные детали восстановить нельзя.';
  stopPreview();
  player.pause();
  for (const audio of fragmentList.querySelectorAll('audio')) audio.pause();
  clearComparison();
  compareStatus(voice.cloud ? currentCloud().provider==='zonos3'?'Образец и текст останутся на твоём устройстве; для генерации нужен WebGPU и загрузка весов модели.':'При озвучке очищенный образец и текст отправятся облачному сервису.' : '');
  const url = URL.createObjectURL(voice.source);
  comparisonUrls.add(url);
  get('compare-source').src = url;
  compareDialog.showModal();
}

async function saveComparisonReference(){
 if(!comparisonVoice?.custom||comparisonVoice.publicId)return;
 const value=get('compare-reference-text').value.trim();
 if(value!==(comparisonVoice.referenceText||''))await updateVoiceTranscript(comparisonVoice,value);
}
get('compare-reference-save').addEventListener('click',async()=>{
 const button=get('compare-reference-save');if(busy)return;button.disabled=true;
 try{await saveComparisonReference();get('compare-reference-status').textContent='Текст образца сохранён.';}
 catch(error){get('compare-reference-status').textContent=error.message;}
 finally{button.disabled=false;}
});
get('compare-fish-profile').addEventListener('click',async()=>{
 if(busy||!comparisonVoice)return;const voice=comparisonVoice,owner=accountState().user?.id;if(voice.fishReference?.id){get('compare-fish-status').textContent='Профиль уже сохранён. Для генерации выбери Fish Audio в настройках.';return;}const button=get('compare-fish-profile');button.disabled=true;get('compare-fish-status').textContent='Создаём приватный голосовой профиль Fish Audio…';
 setBusy(true);comparisonBusy=true;get('compare-cancel').hidden=false;
 try{await saveComparisonReference();if(owner!==accountState().user?.id||voice!==comparisonVoice||!compareDialog.open)return;if(!voice.referenceText?.trim())throw new Error('Добавь точный текст исходной записи и сохрани его.');
 const profile=await processing(cloudLimitMs,'Fish Audio не завершил создание профиля за 90 секунд.',false,signal=>createFishProfile(voice,voice.referenceText,signal));if(owner!==accountState().user?.id||voice!==comparisonVoice)return;
 await saveFishReference(voice,profile);get('compare-fish-status').textContent='Профиль сохранён в твоём Fish Audio: '+profile.state+'. Выбери Fish Audio в настройках для озвучки.';
 }catch(error){if(voice===comparisonVoice)get('compare-fish-status').textContent=error.message;}finally{comparisonBusy=false;setBusy(false);get('compare-cancel').hidden=true;button.disabled=false;}
});
get('compare-reference-file').addEventListener('change',async event=>{
 const file=event.target.files?.[0],voice=comparisonVoice,owner=accountState().user?.id;if(!file||busy||!voice)return;
 const button=get('compare-generate');button.disabled=true;get('compare-reference-save').disabled=true;
 compareStatus('Готовим новый образец без эффектов…');let source;
 try{source=await openVoiceSample(file);const prepared=await prepareVoiceSample(source,0,Math.min(currentCloud().provider==='chatterbox'?6:maxSeconds,source.duration));
  if(voice!==comparisonVoice||!compareDialog.open||owner!==accountState().user?.id)return;
  await replaceVoiceReference(voice,prepared);if(voice!==comparisonVoice||!compareDialog.open)return;
  const previous=get('compare-source').getAttribute('src');get('compare-source').pause();
  const url=URL.createObjectURL(voice.source);comparisonUrls.add(url);get('compare-source').src=url;
  if(previous&&comparisonUrls.delete(previous))URL.revokeObjectURL(previous);
  get('compare-reference-text').value='';get('compare-reference-note').textContent='Новый образец сохранён. Использован отрезок с начала записи: '+prepared.duration.toFixed(1)+' с; расшифровка прежней записи очищена.';
  get('compare-result').hidden=true;get('compare-audio').pause();compareStatus('Послушай новый образец, затем запусти проверку клона.');
 }catch(error){if(voice===comparisonVoice)compareStatus(error.message);}
 finally{source?.close();button.disabled=false;get('compare-reference-save').disabled=false;event.target.value='';}
});
get('compare-source').addEventListener('play',() => get('compare-audio').pause());
get('compare-audio').addEventListener('play',() => get('compare-source').pause());
get('compare-cancel').addEventListener('click',stopTask);
get('edit-selected-clone').addEventListener('click',()=>{const voice=findVoice(get('voice-quick').value);if(voice?.source)openComparison(voice);});
compareDialog.addEventListener('close',() => {
  comparisonRevision++;
  if (comparisonBusy) stopTask();
  clearComparison();
});
get('compare-generate').addEventListener('click',async event => {
  if (busy || !comparisonVoice) return;
  const text = get('compare-text').value.trim();
  if (!text) return compareStatus('Введи тестовую фразу.');
  const revision = ++comparisonRevision;
  const button = event.currentTarget;
  get('compare-source').pause();
  get('compare-audio').pause();
  get('compare-result').hidden = true;
  button.disabled = true;
  get('compare-cancel').hidden = false;
  setBusy(true);
  comparisonBusy = true;
  compareStatus('Готовим озвучку…');
  try {
    await saveComparisonReference();
    const audio = await makeSpeech(text,comparisonVoice,{speed:1},message => {
      if (revision === comparisonRevision) compareStatus(message);
    });
    if (revision !== comparisonRevision) return;
    const output = get('compare-audio');
    const former = output.getAttribute('src');
    if (former && comparisonUrls.delete(former)) URL.revokeObjectURL(former);
    const url = URL.createObjectURL(makeWav(audio));
    comparisonUrls.add(url);
    output.src = url;
    get('compare-result').hidden = false;
    compareStatus(audio.fallback ? 'Озвучено резервным голосом Edge с подстройкой тембра.' : '');
  } catch (error) {
    if (revision === comparisonRevision) compareStatus(error.message);
  } finally {
    comparisonBusy = false;
    setBusy(false);
    button.disabled = false;
    get('compare-cancel').hidden = true;
  }
});

initializeLibrary({
  select(voice) {
    if (busy) return;
    rememberVoice(voice);
    if(voice.custom&&voice.cloud){get('editor-master').value='clean';get('atmosphere').value='none';get('speed').value='1';get('volume').value='0';get('allow-reserve').checked=false;}else if(voice.studioTone)get('editor-master').value='studio';
    get('engine').value = voice.engine;
    updateMode(voice.id);
    if (get('dialogue').checked) get('voice-a').value = voice.id;
    saveDraft();
    setView('editor');
    get('editor').scrollIntoView({block:'start'});
  },
  preview:playVoice,
  async prepareClone(onProgress) {
    if(busy)throw new Error('Дождись завершения озвучки.');
    setBusy(true);
    cloneBusy=true;
    workers.stop();
    try {
      await processing(360_000,'Загрузка модели заняла больше 6 минут.',false,signal=>
        workers.run('expressive',{action:'prepare-clone'},{signal,onProgress:event=>workerProgress(event,onProgress)}));
    } finally {
      workers.stop();
      cloneBusy=false;
      setBusy(false);
    }
  },
  async clone(audio,onProgress) {
    if (busy) throw new Error('Дождись завершения озвучки.');
    setBusy(true);
    cloneBusy = true;
    try {
      workers.stop();
      const result = await processing(cloneLimitMs,'Локальный профиль не готов за 25 секунд. Попробуй режим «Облачный HD-клон».',false,signal =>
        workers.run('expressive',{action:'clone',audio,rate:referenceRate},{signal,onProgress:event=>workerProgress(event,onProgress)})
      );
      return result.profile;
    } finally {
      workers.stop();
      cloneBusy = false;
      setBusy(false);
    }
  },
  compare:openComparison,
  refresh() {
    const unchanged = !editedSinceLoad;
    if (!unchanged || !loadDraft()) renderVoices();
  }
});

for (const button of document.querySelectorAll('[data-view]')) {
  button.addEventListener('click', () => setView(button.dataset.view));
}
get('open-library').addEventListener('click',() => setView('library'));
get('open-library-mobile').addEventListener('click',() => setView('library'));
get('voice-quick').addEventListener('change',event => {
  const chosen=findVoice(event.target.value);if(chosen?.custom&&chosen.cloud){get('editor-master').value='clean';get('atmosphere').value='none';get('speed').value='1';get('volume').value='0';get('allow-reserve').checked=false;}else if(chosen?.studioTone)get('editor-master').value='studio';
  renderVoices(event.target.value);
  saveDraft();
});
get('editor-master').addEventListener('change',saveDraft);
get('cancel-generation').addEventListener('click',stopTask);
get('clone-dialog').addEventListener('close',() => { if (cloneBusy) stopTask(); });
get('prepare-expressive').addEventListener('click',async () => {
  if (busy) return;
  setBusy(true);
  indicate('Готовим загрузку выразительного движка…');
  try {
    await processing(360_000,'Подготовка моделей заняла слишком много времени. Попробуй ещё раз.',true,signal =>
      workers.run('expressive',{action:'prepare'},{signal,onProgress:event=>workerProgress(event,indicate)})
    );
    indicate('Движок готов. Можно озвучивать.');
  } catch (error) { indicate(error.message,undefined,true); }
  finally { setBusy(false); }
});
get('gap').addEventListener('input',event => {
  delete event.target.dataset.original;
  showGap('gap');
  updateCount();
});
get('master-preset').addEventListener('change',event => {
  if (!take) return;
  take.master = event.target.value;get('editor-master').value=event.target.value;saveDraft();
  updateTrack();
  storeCurrent();
});
get('insert-stress').addEventListener('click',() => {
  const cursor = script.selectionStart;
  const vowels = /[аеёиоуыэюяaeiouy]/i;
  const at = vowels.test(script.value[cursor-1] || '') ? cursor : vowels.test(script.value[cursor] || '') ? cursor+1 : -1;
  if (at < 0) {
    indicate('Поставь курсор на гласную или сразу после неё.',undefined,true);
    script.focus();
    return;
  }
  if (script.value[at] !== '\u0301' && script.value.length < script.maxLength) script.setRangeText('\u0301',at,at,'end');
  script.focus();
  updateCount();
  saveDraft();
});
for (const id of ['engine','dialogue']) {
  get(id).addEventListener('change',() => { updateMode(); saveDraft(); });
}
for (const id of ['speed','gap','voice-a','voice-b','intensity','volume']) {
  get(id).addEventListener('change',() => { updateCount(); saveDraft(); });
}
for (const button of document.querySelectorAll('[data-cue]')) {
  button.addEventListener('click',() => insertText(button.dataset.cue));
}
for (const button of document.querySelectorAll('[data-speaker]')) {
  button.addEventListener('click', () => insertText('[' + button.dataset.speaker + ']', true));
}
previewAudio.addEventListener('ended', stopPreview);
player.addEventListener('play',() => {
  stopPreview();
  for (const audio of fragmentList.querySelectorAll('audio')) audio.pause();
});
get('editor').addEventListener('input',() => { editedSinceLoad = true; });
script.addEventListener('input',() => { refreshParagraphs();updateCount();setResultStale(script.value.trim() !== (take?.script || '').trim()); saveDraft(); });
dictionary.addEventListener('input',saveDraft);
script.addEventListener('keydown',event => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    generateTrack();
  }
});
get('example').addEventListener('click', () => {
  script.value = get('dialogue').checked
    ? '[A] Ночной поезд уже тронулся.\n[B] [pause] Ты тоже слышал этот стук?\n[A] Не открывай дверь.'
    : example.join('\n');
  updateCount();
  editedSinceLoad = true;
  saveDraft();
  script.focus();
});
function applyTemplate(template,dialogue) {
  if (script.value.trim() && script.value !== template && !window.confirm('Заменить текущий сценарий шаблоном?')) return;
  get('dialogue').checked = dialogue;
  setGap('gap',get('tiktok-mode').checked ? 150 : 350);
  get('speed').value = '1';
  editedSinceLoad = true;
  script.value = template;
  updateMode();
  saveDraft();
  script.focus();
}
get('short-preset').addEventListener('click',() => applyTemplate(brief.join('\n'),false));
for (const button of document.querySelectorAll('[data-template]')) {
  button.addEventListener('click',() => applyTemplate(additionalTemplates[button.dataset.template],button.dataset.template === 'dialogue'));
}
const tiktokHooks={
  intrigue:['[звук: переход] Все думали, что эта история уже закончилась. [пауза] Но на записи осталось то, что никто не заметил.','[акцент] Здесь вставь деталь, которая переворачивает историю.'],
  horror:['[звук: глитч] [шёпот] На записи слышно два голоса. В комнате был один человек.','[звук: удар/бум] [обычно] Здесь раскрой, что произошло после этой записи.'],
  fact:['[акцент] Вот почему привычное объяснение не сходится. [звук: переход] Проверим одну деталь.','Разбери факт и покажи, как он меняет вывод.'],
  twist:['[A] Ты уверен, что никого не было?','[B] [звук: вдох] Да. Я запер дверь изнутри.','[A] [пауза] Тогда кто выключил свет?']
};
get('tiktok-mode').addEventListener('change',event=>{
  setGap('gap',event.target.checked ? 150 : 350);
  updateMode();
  saveDraft();
});
get('tiktok-target').addEventListener('change',()=>{updateCount();saveDraft();});
get('tiktok-hook').addEventListener('change',event=>{
  const id=event.target.value;
  if(tiktokHooks[id])applyTemplate(tiktokHooks[id].join('\n'),id==='twist');
  event.target.value='';
});
get('atmosphere').addEventListener('change',event=>{
  get('music-upload-label').hidden=event.target.value!=='custom';
  if(event.target.value==='custom'&&!selectedMusic){get('music-status').textContent='Загрузи MP3/WAV до 12 МБ, не длиннее 3 минут. Музыка остаётся на устройстве; в аккаунте сохраняется вместе с дорожкой.';return;}
  if(!take)return;
  take.music=selectedMusic;take.atmosphere=event.target.value;
  updateTrack();
  storeCurrent();
});
get('atmosphere-level').addEventListener('input',event=>{
  get('atmosphere-level-value').textContent=event.target.value+'%';
});
get('atmosphere-level').addEventListener('change',event=>{
  if(!take)return;
  take.atmosphereLevel=Number(event.target.value);
  updateTrack();
  storeCurrent();
});
get('listen-demo').addEventListener('click',async event => {
  const button = event.currentTarget;
  const playing = button.getAttribute('aria-pressed') === 'true';
  stopPreview();
  player.pause();
  for (const audio of fragmentList.querySelectorAll('audio')) audio.pause();
  get('demo-status').hidden = true;
  if (playing) return;
  try {
    button.dataset.name=findVoice(defaultVoice).title;
    await playVoice(findVoice(defaultVoice),button);
    if (button.getAttribute('aria-pressed')==='true') button.textContent = '■ Остановить пример';
  } catch {
    stopPreview();
    get('demo-status').textContent = 'Пример не загрузился. Попробуй ещё раз.';
    get('demo-status').hidden = false;
  }
});
get('download').addEventListener('click',event => { if (resultStale) { event.preventDefault(); return; } if (take) countEvent('download'); });
get('download-srt').addEventListener('click',() => {
  if (take && !resultStale) downloadFile(makeSubtitles(take),'golosovaya.srt');
});
get('download-zip').addEventListener('click',async event => {
  if (!take || resultStale || exporting || mastering) return;
  const button = event.currentTarget;
  const active = take;
  const snapshot = {...active,parts:active.parts.map(part => ({...part}))};
  const audio = renderedAudio || mergedTrack(snapshot);
  exporting = true;
  button.disabled = true;
  montageStatus('Собираем ZIP…');
  try {
    downloadFile(await buildMontageZip(snapshot,audio),'golosovaya-montage.zip');
    if (take === active) montageStatus('ZIP готов.');
  } catch {
    if (take === active) montageStatus('Не удалось собрать ZIP. Попробуй экспортировать файлы по отдельности.');
  } finally {
    exporting = false;
    button.disabled = mastering || resultStale;
  }
});

get('download-mp3').addEventListener('click', () => {
  const button = get('download-mp3');
  if (!take || resultStale || button.disabled || mastering) return;
  encodingMp3 = true;
  button.disabled = true;
  button.textContent = 'MP3…';
  const encoder = new Worker(new URL('./export-mp3.js', import.meta.url));
  const current = renderedAudio || mergedTrack(take);
  const audio = {...current,samples:current.samples.slice()};
  const finish = blob => {
    clearTimeout(timeout);
    encoder.terminate();
    encodingMp3 = false;
    button.disabled = mastering || resultStale;
    button.textContent = 'MP3 ↓';
    if (!blob?.size) {
      indicate('Не удалось подготовить MP3. Дорожка доступна в WAV.', undefined, true);
      return;
    }
    downloadFile(blob,'golosovaya.mp3');
  };
  const timeout = setTimeout(() => finish(null), 60_000);
  encoder.onmessage = ({data}) => finish(data);
  encoder.onerror = () => finish(null);
  encoder.postMessage(audio,[audio.samples.buffer]);
});

initializeGrowth();initializeMiniPlayer(player);
initializeAccount();
initializeAudition();
for(const id of ['generation-quality','allow-reserve'])get(id).addEventListener('change',()=>{updateCount();saveDraft();});
window.addEventListener('account-change',()=>{videoWorkspace?.reset();selectedMusic=undefined;paragraphVoices=[];get('paragraph-mode').checked=false;get('music-upload').value='';get('music-status').textContent='';stopTask();workers.stop();clearTrack();get('history-list').replaceChildren();interrupted=undefined;script.value='';dictionary.value='';get('import-old-draft').hidden=!(localStorage.getItem('golosovaya-draft-v2:guest')||localStorage.getItem('golosovaya-draft-v1'));if(!loadDraft())updateMode(defaultVoice);updateCount();checkPending();});
videoWorkspace = connectVideoWorkspace({
  setView,
  read: () => ({
    script: script.value.trim(),
    duration: get('tiktok-mode').checked ? Number(get('tiktok-target').value) : undefined,
    voices: readConfiguration().voices,
    take,
    audio: fileUrl && player.getAttribute('src') === fileUrl ? renderedAudio : null
  }),
  narrate(text, duration) {
    if (busy) return false;
    if (text && text !== script.value.trim()) {
      clearTrack();
      script.value = text;
      updateCount();
    }
    if (duration) {
      const goal = [15, 30, 60].find(target => target >= duration) || 60;
      get('tiktok-mode').checked = true;
      get('tiktok-target').value = String(goal);
      updateCount();
    }
    saveDraft();
    setView('editor');
    script.focus();
    indicate('Выбери голос и нажми «Озвучить». Готовая дорожка откроется в видео.');
    return true;
  },
  toWav: makeWav
});
const initialView=location.hash.slice(1);if(['editor','video','library','history','projects','pricing','account','admin'].includes(initialView))setView(initialView);
window.addEventListener('hashchange',()=>{const next=location.hash.slice(1)||'editor';if(['editor','video','library','history','projects','pricing','account','admin'].includes(next))setView(next);});
showGap('gap');
if (matchMedia('(max-width:760px)').matches) get('editor-tools').open = false;
if (campaignEntry) document.body.classList.add('campaign-entry');
if (!loadDraft()) {
  if (campaignEntry) {
    get('tiktok-mode').checked=true;
    setGap('gap',150);
    script.value=example.join('\n');
  }
  updateMode(defaultVoice);
}
studioBridge=installVoiceStudioBridge({
  setScript(text) {
    projects.setCurrent(undefined);
    script.value=text;
    editedSinceLoad=true;
    refreshParagraphs();
    updateCount();
    setView('editor');
    get('video-bridge-status').hidden=false;
    get('video-bridge-status').textContent='Сценарий из Studio открыт. Выбери голос и запусти озвучку для передачи.';
  },
  note(text) {
    get('video-transfer-status').hidden=false;
    get('video-transfer-status').textContent=text;
  }
});
get('video-bridge-retry').addEventListener('click',transferStudioTrack);
if(tiktokEntry){get('hero-title').textContent='Озвучка для TikTok, которая держит до конца';get('hero-description').textContent='Цепляй с первой фразы. Управляй ритмом, добавляй субтитры и экспортируй готовую историю в CapCut.';get('tiktok-quick-test').hidden=false;get('tiktok-mode').checked=true;get('editor-master').value='tiktok';setGap('gap',150);updateMode();}
countEvent('visit');

function drawSignal() {
  const canvas = get('signal');
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const accentRgb = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() || '254,81,1';
  const center = height / 2;
  for (let x = 0; x < width; x += 9) {
    for (let y = 0; y < height; y += 9) {
      const fade = Math.max(0, 1 - Math.hypot((x - width / 2) / (width * .69), (y - center) / (height * .62)));
      ctx.fillStyle = 'rgba(' + accentRgb + ',' + fade * .15 + ')';
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.lineWidth = 1.35;
  ctx.lineCap = 'round';
  for (let x = 7; x < width - 5; x += 5) {
    const t = x / width;
    const envelope = Math.exp(-Math.pow((t - .48) * 2.55, 2)) * Math.sin(Math.PI * t);
    const wave = Math.abs(Math.sin(t * 47) * .47 + Math.sin(t * 103) * .32 + Math.sin(t * 181) * .21);
    const amplitude = (wave * .93 + .07) * envelope * height * .68;
    ctx.strokeStyle = 'rgba(' + accentRgb + ',' + (.22 + envelope * .62) + ')';
    ctx.beginPath();
    ctx.moveTo(x, center - amplitude * .55);
    ctx.lineTo(x, center + amplitude * .55);
    ctx.stroke();
  }
}
new ResizeObserver(drawSignal).observe(get('signal'));

const beforeFit=new WeakMap();
get('fit-track').addEventListener('click',()=>{
 if(!take||busy||mastering)return;
 const target=Number(get('fit-target').value);
 const original=beforeFit.get(take)||take.parts.map(part=>({...part,samples:part.samples.slice()}));
 const base={...take,parts:original};
 const duration=mergedTrack(base).samples.length/base.parts[0].rate;
 const silence=original.slice(0,-1).reduce((sum,part,index)=>sum+fragmentGap(base,part,original[index+1])/1000,0);
 const speed=(duration-silence)/(target-silence);
 if(!Number.isFinite(speed)||speed<.85||speed>1.2){get('fit-status').textContent='Дорожка: '+formatSeconds(duration)+'. Без сильного изменения подачи доступно примерно '+Math.ceil((duration-silence)/1.2+silence)+'–'+Math.floor((duration-silence)/.85+silence)+' с. Для другой длины сократи или дополни сценарий.';return;}
 beforeFit.set(take,original);take.parts=original.map(part=>({...part,samples:stretchPcm(part.samples,part.rate,speed),cues:part.cues?.map(cue=>({...cue,start:cue.start/speed,end:cue.end/speed}))}));delete take.subtitleCues;
 updateTrack();showFragments();storeCurrent();get('reset-fit').hidden=false;get('fit-status').textContent='Готово: около '+target+' с · темп '+speed.toFixed(2)+'×. Токены не списаны.';
});
get('reset-fit').addEventListener('click',()=>{if(!take||busy)return;const original=beforeFit.get(take);if(!original)return;take.parts=original;delete take.subtitleCues;beforeFit.delete(take);get('reset-fit').hidden=true;get('fit-status').textContent='Исходный темп восстановлен.';updateTrack();showFragments();storeCurrent();});

async function checkPending(){
 const banner=get('resume-job-banner');
 try{const saved=JSON.parse(localStorage.getItem(pendingKey())||'null');let pending=saved;if(accountState().user){const {jobs}=await api('/api/jobs');const job=jobs.find(job=>job.state!=='ready');if(job&&!pending)pending={id:job.id,checkpointId:job.checkpoint_id};}banner.hidden=!pending;banner._pending=pending;if(pending)get('resume-job-label').textContent='Есть незавершённая озвучка. Готовые части можно восстановить.';}catch{banner.hidden=true;}
}
get('resume-job').addEventListener('click',async()=>{
 if(busy)return;try{const pending=get('resume-job-banner')._pending;if(!pending)return;let draft=pending.draft,checkpointId=pending.checkpointId,batch=pending.generationBatch;
 if(pending.id){const job=await api('/api/jobs/'+pending.id);draft=job.config;checkpointId=job.checkpoint_id;batch=job.id;}
 applyDraft(draft);let parts=[];
 if(checkpointId){try{const entry=accountState().user?await cloudRead(checkpointId):await getLocalTake(checkpointId);if(entry?.parts){restoreTake(entry);parts=entry.parts;}}catch(error){get('sync-status').textContent='Не удалось открыть локальную копию. Серверные ответы будут запрошены повторно без повторной оплаты.';}}
 const config=readConfiguration();interrupted={key:signature(config),parts,generationBatch:batch,checkpointId:checkpointId||Date.now()+'-'+crypto.randomUUID()};setView('editor');get('retry-generation').hidden=false;indicate('Восстановлено фрагментов: '+parts.length+'. Нажми «Продолжить».');
 }catch(error){indicate(error.message,undefined,true);}
});
get('dismiss-job').addEventListener('click',()=>{localStorage.removeItem(pendingKey());get('resume-job-banner').hidden=true;});
get('import-old-draft').hidden=!(localStorage.getItem('golosovaya-draft-v1')||(accountState().user&&localStorage.getItem('golosovaya-draft-v2:guest')));get('import-old-draft').addEventListener('click',()=>{const draft=JSON.parse(localStorage.getItem('golosovaya-draft-v2:guest')||localStorage.getItem('golosovaya-draft-v1')||'null');if(draft){applyDraft(draft);saveDraft();get('import-old-draft').hidden=true;}});
checkPending();

initializeStudioFeatures({draft:editorDraft,applyDraft,saveDraft,setView,busy:()=>busy,take:()=>take,changed:()=>{storeCurrent();},async generate(text){script.value=text;updateCount();saveDraft();return generateTrack();},async render(entry){const raw=mergedTrack(entry);return masterAudio(await (entry.atmosphere==='custom'?mixBackgroundMusic(raw,entry.music,entry.atmosphereLevel??15):atmosphere(raw,entry.atmosphere||'none',entry.atmosphereLevel??15)),entry.master||'studio',entry.voices.length===1?findVoice(entry.voices[0].id)?.studioTone:'balanced');}});

function refreshParagraphs(){
 const container=get('paragraph-casting');container.hidden=!get('paragraph-mode').checked;get('editor-hint').textContent=container.hidden?(get('dialogue').checked?'Начни реплику с [A] или [B]':'Переносы строк сохраняются в редакторе; озвучка одним голосом будет цельной'):'Выбери диктора у каждого абзаца';if(container.hidden)return;container.replaceChildren();
 const options=[...voicesFor('cloud'),...voicesFor('expressive')];const main=selectedVoices(get('engine').value)[0]?.id||defaultVoice;
 for(const [i,line] of script.value.trim().split(/\n+/).entries()){if(!line.trim())continue;const row=document.createElement('div');row.className='paragraph-voice-row';const text=document.createElement('span');text.textContent=(i+1)+'. '+line.replace(/^\[[AB]\]\s*/i,'').slice(0,90);const select=document.createElement('select');select.setAttribute('aria-label','Голос абзаца '+(i+1));for(const voice of options)select.add(new Option(voice.title,voice.id));select.value=paragraphVoices[i]||main;select.disabled=busy;select.addEventListener('change',()=>{const proposed=[...paragraphVoices];proposed[i]=select.value;const used=new Set(script.value.trim().split(/\n+/).map((_,index)=>proposed[index]||main));if(used.size>5){select.value=paragraphVoices[i]||main;get('editor-tool-status').textContent='В одной истории можно использовать до пяти персонажей.';return;}paragraphVoices=proposed;get('editor-tool-status').textContent='Диктор абзаца обновлён.';updateCount();saveDraft();});row.append(text,select);container.append(row);}
}
get('music-upload').addEventListener('change',async event=>{const file=event.target.files[0];if(!file)return;get('music-status').textContent='Подготавливаем музыку…';try{const owner=accountState().user?.id;const prepared=await loadBackgroundMusic(file);if(owner!==accountState().user?.id)return;selectedMusic=prepared;get('atmosphere').value='custom';get('music-upload-label').hidden=false;get('music-status').textContent='Свой трек: '+prepared.name+' · Auto-Ducking включён';if(take){take.music=prepared;take.atmosphere='custom';updateTrack();storeCurrent();}saveDraft();}catch(error){get('music-status').textContent=error.message;get('atmosphere').value=take?.atmosphere||'none';}});
get('tiktok-quick-test').addEventListener('click',()=>{if(busy)return;script.value='Ты тоже пропустил эту деталь?';get('paragraph-mode').checked=get('dialogue').checked=false;paragraphVoices=[];get('engine').value='cloud';get('editor-master').value='tiktok';get('tiktok-mode').checked=true;setGap('gap',150);updateMode('reels-energy');saveDraft();setView('editor');generateTrack();});
creatorTools=initializeCreatorTools({saveDraft,take:()=>take,changed:storeCurrent,busy:()=>busy,refreshParagraphs,download:downloadFile,async render(entry){const raw=mergedTrack(entry);return masterAudio(await (entry.atmosphere==='custom'?mixBackgroundMusic(raw,entry.music,entry.atmosphereLevel??15):atmosphere(raw,entry.atmosphere||'none',entry.atmosphereLevel??15)),entry.master||'none',entry.voices.length===1?findVoice(entry.voices[0].id)?.studioTone:'balanced');}});

window.addEventListener('studio-account-registered',()=>countEvent('register'));
initializeReleaseUi({setView,generate:()=>generateTrack(),applyTemplate,saveDraft});

function fragmentStudioTools(part,index,field){
 const details=document.createElement('details');details.className='fragment-edit-tools';const summary=document.createElement('summary');summary.textContent='Монтаж и замена фразы';details.append(summary);
 const status=document.createElement('p');status.className='duration-note';status.setAttribute('role','status');
 const duration=part.samples.length/part.rate,inputs={};for(const [name,label,value,max] of [['start','Начало, с',0,duration],['end','Конец, с',duration,duration],['gain','Громкость ×',1,2]]){const wrap=document.createElement('label');wrap.className='select-label';wrap.append(label);const input=document.createElement('input');input.type='number';input.min=0;input.max=max;input.step=name==='gain'?.05:.01;input.value=Number(value).toFixed(3);input.setAttribute('aria-label',label+' фрагмента '+(index+1));wrap.append(input);details.append(wrap);inputs[name]=input;}
 const trim=fragmentControl('Применить монтаж',null,()=>{if(busy)return;try{const edited=trimPart(part,Number(inputs.start.value),Number(inputs.end.value),Number(inputs.gain.value));selectVersion(part,edited,part.variants||[]);}catch(error){status.textContent=error.message;}});
 const remove=fragmentControl('Убрать фрагмент',null,()=>{if(busy)return;if(take.parts.length===1){status.textContent='В дорожке должен остаться хотя бы один фрагмент.';return;}powerTools?.commit(true);take.parts.splice(index,1);syncEditedTake();showFragments();});
 details.append(trim,remove);
 if(part.cues?.length){const select=document.createElement('select');select.setAttribute('aria-label','Озвученная фраза фрагмента '+(index+1));part.cues.forEach((cue,i)=>select.add(new Option(cue.text,i)));const replacement=document.createElement('textarea');replacement.rows=2;replacement.maxLength=280;replacement.setAttribute('aria-label','Новый текст фразы фрагмента '+(index+1));replacement.value=part.cues[0].text;select.addEventListener('change',()=>{replacement.value=part.cues[Number(select.value)].text;});const cancelReplace=fragmentControl('Остановить замену',null,stopTask);cancelReplace.hidden=true;const replace=fragmentControl('Заменить только эту фразу',null,async()=>{if(busy)return;const cue=part.cues[Number(select.value)],text=replacement.value.trim();if(!text)return;const owner=accountState().user?.id||'guest';setBusy(true);cancelReplace.hidden=false;cancelReplace.disabled=false;indicate('Заменяем одну фразу…');try{const audio=await makeSpeech(text,part.voice,{...take,speed:part.speed||take.speed,generationBatch:crypto.randomUUID()},message=>{status.textContent=message;indicate(message);});if(owner!==(accountState().user?.id||'guest'))return;const edited=splicePhrase(part,cue,audio);edited.text=edited.cues.map(c=>c.text).join(' ');selectVersion(part,edited,part.variants||[]);indicate('Заменена одна озвученная фраза. Остальной звук сохранён.');}catch(error){status.textContent=error.message;indicate(error.message,undefined,true);}finally{cancelReplace.hidden=true;setBusy(false);refreshAccount().catch(()=>{});}});details.append(select,replacement,replace,cancelReplace);const note=document.createElement('p');note.className='duration-note';note.textContent='Границы известны по запросам синтеза. Текст показан в том виде, как произнесён. Стоимость — только новая фраза.';details.append(note);}
 else{const note=document.createElement('p');note.textContent='В этой старой или локальной записи нет границ фраз. Можно обрезать края или переозвучить весь фрагмент.';note.className='duration-note';details.append(note);}
 details.append(status);return details;
}
get('split-phrases').addEventListener('click',()=>{if(!take||busy)return;const parts=[];for(const part of take.parts){if(!part.cues?.length){parts.push(part);continue;}let cursor=0;for(const [index,cue] of part.cues.entries()){const end=index===part.cues.length-1?part.samples.length:Math.round(cue.end*part.rate),offset=cursor/part.rate;const next={...part,text:cue.text,samples:part.samples.slice(cursor,end),cues:[{...cue,start:cue.start-offset,end:cue.end-offset}],variants:[]};if(index<part.cues.length-1)next.gapAfter=0;parts.push(next);cursor=end;}}if(parts.length===take.parts.length){montageStatus('Фрагменты уже разделены или границы фраз недоступны.');return;}powerTools?.commit(true);take.parts=parts;syncEditedTake();showFragments();montageStatus('Готовые фразы разделены без синтеза. Изменение можно отменить.');});
powerTools=initializePowerStudio({draft:editorDraft,take:()=>take,voice:()=>selectedVoices(get('engine').value)[0],busy:()=>busy,changed:storeCurrent,cancel:stopTask,cloudSettings:()=>get('editor-cloud-settings').click(),restore(state){clearTrack();applyDraft(state.draft);if(state.take){take=state.take;selectedMusic=take.music;updateTrack();showFragments();storeCurrent();}saveDraft();},async preview(text,report){const voice=selectedVoices(get('engine').value)[0];if(!voice)throw new Error('Выбери голос.');const owner=accountState().user?.id||'guest';setBusy(true);player.pause();stopPreview();try{const audio=await makeSpeech(text,voice,{...readConfiguration(),generationBatch:crypto.randomUUID()},report);if(owner!==(accountState().user?.id||'guest'))throw new Error('Аккаунт изменился.');return makeWav(audio);}finally{setBusy(false);refreshAccount().catch(()=>{});}}});

get('track-voice-gain').addEventListener('change',()=>{if(!take||busy)return;take.voiceGain=Number(get('track-voice-gain').value);updateTrack();storeCurrent();});

