import {applyStyle,concatPcm,styleSpeed} from './speech-effects.js';
import {makeWav} from './wav.js';
import {buildMontageZip,fragmentGap,makeSubtitles,pronunciationRules,speakerText} from './montage.js';
import {initializeProjects} from './projects.js';
import {setupTrackView} from './track-view.js';
import {countEvent, campaignEntry} from './metrics.js';
import {deleteTake, listTakes, saveTake} from './history.js';
import {findVoice, initializeLibrary, rememberVoice, voicesFor} from './library.js';

const get = id => document.getElementById(id);
const script = get('script');
const generate = get('generate');
const result = get('results');
const fragmentList = get('fragments');
const player = get('player');
const dictionary = get('pronunciation');
const showTrack = setupTrackView(player,get('track-wave'),get('track-seek'),get('scene-nav'));
const fragmentEdits = new WeakMap();
const previewAudio = new Audio();
const example = [
  'Ночной поезд уже тронулся, когда проводник нашёл в пустом купе чужой билет.',
  'На обороте билета кто-то написал: «Не открывай дверь на следующей станции».',
  'Через минуту за дверью раздался стук.'
];
let worker;
let pending;
let timer;
let requestId = 0;
let previewRevision = 0;
let previewUrl;
let busy = false;
let take;
let fileUrl;
let activePreview;
let expressiveWorker;
let expressiveRequest = 0;
let cancelExpressive;
let view = 'editor';
let interrupted;
let comparisonVoice;
let comparisonBusy = false;
let comparisonRevision = 0;
let fragmentUrls = [];
let exporting = false;
const draftKey = 'golosovaya-draft-v1';
const comparisonUrls = new Set();
let editedSinceLoad = false;
let cloneBusy = false;
const brief = [
  'Проводник уже собирался закрыть пустое купе, когда заметил билет под сиденьем. На обороте была короткая просьба: [whisper] Не открывай дверь на следующей станции.',
  '[normal] Он решил, что это чья-то шутка, и убрал билет в карман. Но перед самой остановкой за дверью постучали три раза. [pause] Поезд ещё шёл, а в коридоре никого не было.',
  'Тогда проводник посмотрел в окно. На платформе стоял человек в такой же форме и держал в руке вторую половину того самого билета. Через стекло было видно лицо. [pause] Это был он сам.'
];

const additionalTemplates = {
  dialogue: '[A] Ты слышал, как остановились часы?\n[B] [calm] Они не остановились. Это поезд больше не идёт.\n[A] [pause] Тогда почему за окном всё ещё движутся огни?',
  recap: 'Всё началось с маленькой детали, которую никто не заметил.\n[calm] Чтобы понять, почему это произошло, вернёмся к тому, что знали очевидцы.\n[pause] А вот здесь версии расходятся. Посмотрим, что подтверждают документы, и что осталось только в воспоминаниях.',
  promo: 'Эта история начинается с одного вопроса. [pause] Что происходит, когда самый обычный выбор меняет всё?\nЧерез несколько секунд ты поймёшь, почему этот эпизод запомнили надолго.'
};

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
  get('status').textContent = message;
  get('progress').hidden = percent === undefined;
  if (percent !== undefined) get('progress').value = percent;
}

function setBusy(value) {
  busy = value;
  for (const control of document.querySelectorAll('#generate, #speed, #gap, #volume, #engine, #dialogue, #intensity, #voice-a, #voice-b, #voice-quick, #track-gap, #new-project, #save-project, #save-project-result, .fragment button, .fragment select, #voices input, #open-clone')) {
    control.disabled = value;
  }
}

function handleStage({stage, value}) {
  if (stage === 'compatibility') indicate('Переходим на обычную модель Дмитрия…');
  if (stage === 'loading') indicate('Подключаем голосовую модель…');
  if (stage === 'synthesizing') indicate('Синтезируем речь…');
  if (stage === 'initializing') indicate('Модель загружена. Запускаем озвучку…');
  if (stage === 'download') indicate('Загружаем голосовую модель · ' + value + '%', value);
}

function failWorker(error) {
  worker?.terminate();
  worker = undefined;
  pending?.reject(error);
}

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./synth.js', import.meta.url), {type:'module'});
    worker.onmessage = ({data}) => {
      if (!pending) return;
      if (data.stage) return handleStage(data);
      if (data.id !== pending.id) return;
      if (data.error) pending.reject(new Error(data.error));
      else pending.resolve({ samples: data.samples, rate: data.rate });
    };
    worker.onerror = worker.onmessageerror = () => failWorker(new Error('worker'));
  }
  return worker;
}

function localSpeech(text, voice, speed) {
  const id = ++requestId;
  return new Promise((resolve, reject) => {
    pending = { id, resolve, reject };
    timer = setTimeout(() => failWorker(new Error('timeout')), 200_000);
    get('cancel-generation').hidden = false;
    getWorker().postMessage({ id, text, voice, speed });
  }).finally(() => {
    clearTimeout(timer);
    get('cancel-generation').hidden = true;
    pending = undefined;
  });
}

function stopExpressiveWorker() {
  expressiveWorker?.terminate();
  expressiveWorker = undefined;
}

function runExpressive(payload,onProgress,wasmOnly) {
  const cloning = payload.action === 'clone';
  let current = expressiveWorker;
  if (cloning || !current) {
    const url = new URL('./expressive-worker.js', import.meta.url);
    if (wasmOnly) url.searchParams.set('backend','wasm');
    current = new Worker(url,{type:'module'});
    if (!cloning) expressiveWorker = current;
  }
  const id = ++expressiveRequest;
  return new Promise((resolve,reject) => {
    let idleDeadline;
    let totalDeadline;
    const cleanup = dispose => {
      clearTimeout(idleDeadline);
      clearTimeout(totalDeadline);
      cancelExpressive = undefined;
      get('cancel-generation').hidden = true;
      current.removeEventListener('message',onMessage);
      current.removeEventListener('error',onError);
      current.removeEventListener('messageerror',onError);
      if (dispose || cloning) {
        current.terminate();
        if (expressiveWorker === current) expressiveWorker = undefined;
      }
    };
    const fail = (message,retryable = false) => {
      cleanup(true);
      const failure = new Error(message);
      failure.retryable = retryable;
      reject(failure);
    };
    cancelExpressive = () => fail('Обработка остановлена.');
    if (!cloning && !comparisonBusy) get('cancel-generation').hidden = false;
    const onError = () => fail(cloning
      ? 'Браузер остановил клонирование. Освободи память и попробуй снова.'
      : 'Браузер остановил озвучку. Закрой другие вкладки и попробуй одну короткую фразу.',
      !cloning);
    let phase = 'запуск движка';
    const resetIdleDeadline = () => {
      clearTimeout(idleDeadline);
      idleDeadline = setTimeout(() => fail(
        'Браузер не завершил обработку на этапе «' + phase + '». Попробуй короткий текст и оставь вкладку открытой.'
      ),600_000);
    };
    const onMessage = ({data}) => {
      if (data.stage) {
        const phases = {
          'expressive-download':'загрузка модели',
          'expressive-load':'подготовка модели',
          'expressive-cache':'сохранение модели',
          'expressive-generate':'синтез речи',
          'expressive-decode':'сборка звуковой дорожки'
        };
        phase = phases[data.stage] || phase;
        resetIdleDeadline();
      }
      if (data.stage === 'expressive-download') onProgress('Загрузка: ' + data.file + ' · ' + data.value + '%',data.value);
      if (data.stage === 'expressive-load') onProgress('Подготовка: ' + data.file + '…');
      if (data.stage === 'expressive-cache') onProgress('Сохраняем модель в браузере…');
      if (data.stage === 'expressive-generate') onProgress('Синтезируем речь…',data.value);
      if (data.stage === 'expressive-decode') onProgress('Собираем звуковую дорожку…');
      if (data.id !== id) return;
      if (data.error) {
        fail(data.error,data.retryable);
        return;
      }
      cleanup(false);
      resolve(data);
    };
    resetIdleDeadline();
    totalDeadline = setTimeout(() => fail(cloning
      ? 'Создание клона заняло слишком много времени. Попробуй более короткий образец.'
      : 'Озвучка заняла слишком много времени. Попробуй одну короткую фразу на этом голосе.'),1_800_000);
    current.addEventListener('message',onMessage);
    current.addEventListener('error',onError);
    current.addEventListener('messageerror',onError);
    try {
      current.postMessage({...payload,id},payload.audio ? [payload.audio.buffer] : []);
    } catch {
      onError();
    }
  });
}

async function expressiveCall(payload,onProgress) {
  if (payload.action === 'clone') {
    stopExpressiveWorker();
    return runExpressive(payload,onProgress,false);
  }
  try {
    return await runExpressive(payload,onProgress,false);
  } catch (error) {
    if (!error.retryable) throw error;
    onProgress('Перезапускаем озвучку в режиме совместимости…');
    return runExpressive(payload,onProgress,true);
  }
}

function splitLong(text, maxLength) {
  const pieces = [];
  while (text.length > maxLength) {
    const head = text.slice(0, maxLength);
    const sentence = [...head.matchAll(/[.!?…](?=\s)/g)].at(-1);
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
  const marker = /\[(long pause|pause|calm|emphasis|dramatic|energetic|whisper|whispering|normal)\]|<(\/?(?:calm|emphasis|dramatic|energetic|whisper|whispering|normal))>/ig;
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
  for (const match of text.matchAll(marker)) {
    appendText(text.slice(offset,match.index));
    const cue = (match[1] || match[2]).toLowerCase();
    if (cue === 'pause' || cue === 'long pause') parts.push({pause:cue === 'pause' ? .35 : .8});
    else if (cue.startsWith('/') || cue === 'normal') style = undefined;
    else style = cue === 'whispering' ? 'whisper' : cue;
    offset = match.index + match[0].length;
  }
  appendText(text.slice(offset));
  return parts;
}

async function makeSpeech(text,voice,options,onProgress = indicate) {
  if (voice.engine === 'fish') throw new Error('Это архивная дорожка Fish Audio. Выбери голос из новой библиотеки.');
  if (voice.custom && !findVoice(voice.id)) throw new Error('Профиль этого голоса удалён из библиотеки.');
  const expressive = voice.engine === 'expressive';
  const rules = pronunciationRules(options.dictionary || '');
  const parts = speechParts(text,expressive ? 115 : 350).flatMap(part => {
    if (!part.text || !rules.size) return [part];
    const spoken = speakerText(part.text,rules);
    return splitLong(spoken,expressive ? 115 : 350).map(text => ({...part,text}));
  });
  if (!parts.some(part=>part.text)) throw new Error('Вставь текст для озвучки.');
  if (expressive) {
    worker?.terminate();
    worker = undefined;
    const {rate,samples} = await expressiveCall({
      action:'speech',parts,voice:voice.id,profile:(findVoice(voice.id) || voice).profile,
      intensity:options.intensity || .5,speed:options.speed,volume:options.volume || 0
    },onProgress);
    return {rate,samples};
  }
  stopExpressiveWorker();
  const rate = 22050;
  const buffers = [];
  for (const part of parts) {
    if (part.text) {
      const audio = await localSpeech(part.text,voice.id,options.speed * styleSpeed(part.style));
      buffers.push(applyStyle(audio.samples,rate,part.style));
    } else buffers.push(new Int16Array(Math.round(rate*part.pause)));
  }
  return {rate,samples:concatPcm(buffers)};
}

function splitScript(text, config) {
  const pieces = [];
  let voiceIndex = 0;
  for (let line of text.trim().split(/\n+/)) {
    line = line.trim();
    if (!line) continue;
    const speaker = line.match(/^\[([AB])\]\s*/i);
    if (speaker) {
      if (!config.dialogue) throw new Error('Включи «Два голоса», чтобы использовать реплики A и B.');
      voiceIndex = speaker[1].toUpperCase() === 'A' ? 0 : 1;
      line = line.slice(speaker[0].length).trim();
    }
    for (const text of splitLong(line, config.engine === 'expressive' ? 300 : 350)) {
      pieces.push({text, voice:config.voices[voiceIndex], speaker:voiceIndex ? 'B' : 'A'});
    }
  }
  if (pieces.length > 36) throw new Error('В одном сценарии можно озвучить до 36 фрагментов.');
  return pieces;
}

function mergedTrack(take) {
  const rate = take.parts[0].rate;
  const samples = concatPcm(take.parts.flatMap((part,index) => {
    if (index === take.parts.length - 1) return [part.samples];
    const gap = fragmentGap(take,part);
    return [part.samples,new Int16Array(Math.round(rate * gap / 1000))];
  }));
  return {rate,samples};
}

function updateTrack() {
  const previous = fileUrl;
  const audio = mergedTrack(take);
  fileUrl = URL.createObjectURL(makeWav(audio));
  player.src = fileUrl;
  get('actual-duration').textContent = 'Длительность: ' + formatSeconds(audio.samples.length / audio.rate);
  get('track-gap').value = String(take.gap);
  get('download').href = fileUrl;
  if (previous) URL.revokeObjectURL(previous);
  result.hidden = false;
  showTrack(audio,take);
}

function generationError(error, config) {
  const message = config?.engine === 'expressive' || /голоса|фрагмент|Вставь|остановлена/.test(error.message)
    ? error.message : 'Озвучка прервалась. Проверь подключение и попробуй ещё раз.';
  indicate(message, undefined, true);
  return message;
}

function archiveTake(entry) {
  if (!entry) return;
  const voiceInfo = ({id,title,description,engine,custom}) => ({id,title,description,engine,custom});
  return {...entry,voices:entry.voices.map(voiceInfo),
    parts:entry.parts.map(part => ({...part,voice:voiceInfo(part.voice)}))};
}

function storeCurrent() {
  saveTake(archiveTake(take)).catch(() => indicate('Дорожка готова. История недоступна в этом браузере.'));
}

function clearTrack() {
  player.pause();
  player.removeAttribute('src');
  player.load();
  get('download').removeAttribute('href');
  if (fileUrl) URL.revokeObjectURL(fileUrl);
  fileUrl = undefined;
  take = undefined;
  for (const url of fragmentUrls) URL.revokeObjectURL(url);
  fragmentUrls = [];
  fragmentList.replaceChildren();
  result.hidden = true;
  montageStatus('');
  showTrack();
}

function syncEditedTake() {
  const before = take.script;
  take.script = take.parts.map(item => take.dialogue ? '[' + item.speaker + '] ' + item.text : item.text).join('\n');
  if (script.value.trim() === before) {
    script.value = take.script;
    updateCount();
    saveDraft();
  }
  updateTrack();
  storeCurrent();
}

function selectVersion(part,version,remaining) {
  const {text,samples,rate} = part;
  const variants = [{text,samples,rate},...remaining].slice(0,2);
  Object.assign(part,version,{variants});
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
    details.addEventListener('toggle',() => {
      if (details.open && !audio.getAttribute('src')) audio.src = fragmentWav(version);
      if (!details.open) audio.pause();
    });
    const apply = fragmentControl('Вернуть дубль',null,() => {
      if (busy) return;
      if (fragmentEdits.has(part) && !window.confirm('Заменить текст фрагмента текстом из этого дубля?')) return;
      selectVersion(part,version,part.variants.filter(item => item !== version));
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
    const voice = document.createElement('span');
    voice.className = 'fragment-label';
    voice.textContent = (index + 1) + ' · ' + part.voice.title + ' · ' + formatSeconds(part.samples.length / part.rate);
    const field = document.createElement('textarea');
    field.rows = 2;
    field.maxLength = take.engine === 'expressive' ? 300 : 350;
    field.setAttribute('aria-label', 'Фрагмент ' + (index + 1));
    field.value = fragmentEdits.get(part) ?? part.text;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Переозвучить';
    button.dataset.regenerate = '';
    if (take.engine === 'fish') {
      button.hidden = true;
      field.readOnly = true;
    }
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
        const audio = await makeSpeech(text, part.voice, currentTake);
        selectVersion(part,{text,...audio},part.variants || []);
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
    controls.append(actions,audioPlayer);
    const versions = versionsPanel(part,index);
    if (versions) controls.append(versions);
    if (index < take.parts.length - 1) {
      const label = document.createElement('label');
      label.className = 'select-label fragment-options';
      label.append('Пауза после');
      const gap = get('track-gap').cloneNode(true);
      gap.removeAttribute('id');
      const defaultGap = new Option('Как во всей дорожке','');
      gap.prepend(defaultGap);
      gap.value = part.gapAfter === undefined ? '' : String(part.gapAfter);
      gap.addEventListener('change',() => {
        if (gap.value === '') delete take.parts[index].gapAfter;
        else take.parts[index].gapAfter = Number(gap.value);
        updateTrack();
        storeCurrent();
      });
      label.append(gap);
      controls.append(label);
    }
    row.append(voice,field,controls);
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
  return {
    engine,intensity:Number(get('intensity').value),volume:Number(get('volume').value),
    speed:Number(get('speed').value),gap:Number(get('gap').value),
    dialogue:get('dialogue').checked,voices:selectedVoices(engine),script:script.value.trim(),dictionary:dictionary.value
  };
}

function signature(config) {
  const {voices,script,...settings} = config;
  return JSON.stringify({...settings,voices:voices.map(voice => voice?.id)});
}

async function generateTrack(resume = false) {
  if (busy) return;
  const config = readConfiguration();
  const key = signature(config);
  if (!config.script) {
    indicate('Вставь текст для озвучки.',undefined,true);
    script.focus();
    return;
  }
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
  const completed = interrupted?.parts || [];
  const prefixMatches = completed.every((part,index) => {
    const next = pieces[index];
    return next && part.text === next.text && part.voice.id === next.voice.id && part.speaker === next.speaker;
  });
  if (resume && (interrupted?.key !== key || !prefixMatches)) {
    indicate('Готовые фрагменты или настройки изменились. Нажми «Озвучить текст», чтобы начать заново.',undefined,true);
    return;
  }
  const parts = resume ? completed : [];
  interrupted = undefined;
  get('retry-generation').hidden = true;
  setBusy(true);
  countEvent('start');
  player.pause();
  stopPreview();
  try {
    for (let index = parts.length; index < pieces.length; index++) {
      const part = pieces[index];
      get('generation-step').textContent = 'Фрагмент ' + (index + 1) + ' из ' + pieces.length;
      get('generation-step').hidden = false;
      indicate('Готовим озвучку…');
      const audio = await makeSpeech(part.text,part.voice,config);
      parts.push({...part,...audio});
    }
    const created = Date.now();
    take = {...config,id:created + '-' + crypto.randomUUID(),created,parts};
    montageStatus('');
    updateTrack();
    showFragments();
    indicate('');
    countEvent('ready');
    storeCurrent();
    result.scrollIntoView({behavior:'instant',block:'start'});
  } catch (error) {
    interrupted = {key,parts};
    get('retry-generation').hidden = false;
    generationError(error,config);
  } finally {
    get('generation-step').hidden = true;
    setBusy(false);
  }
}

generate.addEventListener('click',() => generateTrack());
get('retry-generation').addEventListener('click',() => generateTrack(true));
get('track-gap').addEventListener('change',event => {
  if (!take || busy) return;
  take.gap = Number(event.target.value);
  get('gap').value = event.target.value;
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
  get('listen-demo').setAttribute('aria-pressed','false');
  get('listen-demo').textContent = '▶ Послушать пример';
  previewAudio.pause();
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
  }
  if (activePreview) setPreviewButton(activePreview, false);
  activePreview = undefined;
}

async function playVoice(voice, button) {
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
    } else previewAudio.src = './demos/' + (voice.demo || voice.id) + '.mp3';
    await previewAudio.play();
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
  const current = preferred || root.querySelector('input:checked')?.value;
  const selected = voices.find(voice => voice.id === current) || voices.find(voice => voice.id === 'dmitri') || voices[0];
  const quick = get('voice-quick');
  quick.replaceChildren();
  voices.forEach(voice => appendOption(quick,voice));
  if (selected) quick.value = selected.id;
  root.replaceChildren();
  const visible = selected ? [selected,...voices.filter(voice => voice.id !== selected.id)].slice(0,3) : [];
  for (const voice of visible) {
    const card = document.createElement('div');
    card.className = 'voice';
    card.innerHTML = '<label class="voice-label"><input type="radio" name="voice"><span class="avatar" aria-hidden="true"></span><span><span class="voice-name"></span><span class="voice-caption"></span></span></label><button class="preview" type="button"></button>';
    const radio = card.querySelector('input');
    radio.value = voice.id;
    radio.checked = voice.id === selected.id;
    radio.disabled = busy;
    radio.addEventListener('change',() => {
      quick.value = radio.value;
      saveDraft();
    });
    card.querySelector('.avatar').textContent = voice.title[0];
    card.querySelector('.voice-name').textContent = voice.title;
    card.querySelector('.voice-caption').textContent = voice.description;
    const button = card.querySelector('button');
    button.dataset.name = voice.title;
    setPreviewButton(button, false);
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
  const estimate = get('duration-estimate');
  estimate.hidden = true;
  try {
    const pieces = splitScript(config.script,config);
    let words = 0;
    let explicitPauses = 0;
    for (const piece of pieces) {
      for (const part of speechParts(piece.text,350)) {
        if (part.pause) explicitPauses += part.pause;
        if (part.text) words += (part.text.match(/[\p{L}\p{N}]+(?:[-–][\p{L}\p{N}]+)*/gu)?.length || 0) / styleSpeed(part.style);
      }
    }
    if (!words) return;
    const pauses = explicitPauses + Math.max(0,pieces.length-1) * config.gap / 1000;
    const minimum = Math.max(1,Math.round(words / (2.65 * config.speed) + pauses));
    const maximum = Math.max(minimum + 1,Math.round(words / (2.05 * config.speed) + pauses));
    estimate.textContent = 'Примерная длительность: ' + minimum + '–' + maximum + ' с';
    estimate.hidden = false;
  } catch { /* Invalid scripts show an explanation when the user starts generation. */ }
}

function editorDraft() {
  const {voices,...settings} = readConfiguration();
  return {...settings,script:script.value,voiceIds:voices.map(voice => voice?.id),projectId:projects.current()};
}

function saveDraft() {
  const draft = editorDraft();
  try { localStorage.setItem(draftKey,JSON.stringify(draft)); } catch { /* The editor remains available. */ }
}

function loadDraft() {
  let draft;
  try { draft = JSON.parse(localStorage.getItem(draftKey)); } catch { return false; }
  if (!draft || typeof draft.script !== 'string') return false;
  applyDraft(draft);
  return true;
}

function applyDraft(draft) {
  script.value = draft.script;
  dictionary.value = draft.dictionary || '';
  projects.setCurrent(draft.projectId);
  get('engine').value = ['local','expressive'].includes(draft.engine) ? draft.engine : 'local';
  get('dialogue').checked = Boolean(draft.dialogue);
  for (const id of ['speed','gap','intensity','volume']) {
    if (Array.from(get(id).options).some(option => option.value === String(draft[id]))) get(id).value = String(draft[id]);
  }
  updateMode(draft.voiceIds?.[0]);
  for (const [index,id] of ['voice-a','voice-b'].entries()) {
    const voice = draft.voiceIds?.[index];
    if (Array.from(get(id).options).some(option => option.value === voice)) get(id).value = voice;
  }
  updateCount();
}

function updateMode(voice) {
  const expressive = get('engine').value === 'expressive';
  script.maxLength = expressive ? 4200 : 1800;
  get('intensity-setting').hidden = get('volume-setting').hidden = !expressive;
  get('engine-note').textContent = expressive
    ? 'Первая озвучка скачает около 600 МБ и может занять несколько минут. Держи вкладку открытой до появления дорожки.'
    : 'Первая озвучка скачает 32 МБ для экономной модели Дмитрия или около 63 МБ для других быстрых голосов.';
  get('mobile-engine-note').textContent = get('engine-note').textContent;
  const dialogue = get('dialogue').checked;
  get('voice-choice').classList.toggle('in-dialogue',dialogue);
  get('speaker-tags').hidden = get('casting').hidden = !dialogue;
  get('editor-hint').textContent = dialogue ? 'Начни реплику с [A] или [B]' : 'Новый абзац — отдельный фрагмент';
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
  montageStatus('');
  take = entry;
  get('engine').value = entry.engine === 'fish' ? 'local' : entry.engine;
  get('dialogue').checked = entry.dialogue;
  get('speed').value = String(entry.speed);
  get('gap').value = String(entry.gap);
  get('volume').value = String(entry.volume);
  get('intensity').value = String(entry.intensity || .5);
  entry.voices.forEach(rememberVoice);
  script.value = entry.script;
  updateMode(entry.voices[0].id);
  if (entry.dialogue && entry.engine !== 'fish') {
    if (findVoice(entry.voices[0].id)) get('voice-a').value = entry.voices[0].id;
    if (findVoice(entry.voices[1].id)) get('voice-b').value = entry.voices[1].id;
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
      meta.textContent = time + ' · ' + entry.voices.map(voice => voice.title).join(' / ');
      details.append(name,meta);
      const controls = document.createElement('div');
      controls.className = 'entry-actions';
      const open = document.createElement('button');
      open.type = 'button';
      open.textContent = 'Открыть';
      open.className = 'outline-button';
      open.addEventListener('click', () => restoreTake(entry));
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
  view = next;
  for (const button of document.querySelectorAll('[data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  for (const name of ['editor','library','history','projects']) get(name + '-view').hidden = name !== view;
  if (view === 'history') showHistory();
  if (view === 'projects') projects.refresh();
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
  stopPreview();
  player.pause();
  for (const audio of fragmentList.querySelectorAll('audio')) audio.pause();
  clearComparison();
  compareStatus('');
  const url = URL.createObjectURL(voice.source);
  comparisonUrls.add(url);
  get('compare-source').src = url;
  compareDialog.showModal();
}

get('compare-source').addEventListener('play',() => get('compare-audio').pause());
get('compare-audio').addEventListener('play',() => get('compare-source').pause());
get('compare-cancel').addEventListener('click',() => cancelExpressive?.());
compareDialog.addEventListener('close',() => {
  comparisonRevision++;
  if (comparisonBusy) cancelExpressive?.();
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
    compareStatus('');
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
    get('engine').value = voice.engine;
    updateMode(voice.id);
    if (get('dialogue').checked) get('voice-a').value = voice.id;
    saveDraft();
    setView('editor');
    get('editor').scrollIntoView({block:'start'});
  },
  preview:playVoice,
  async clone(audio,onProgress) {
    if (busy) throw new Error('Дождись завершения озвучки.');
    setBusy(true);
    cloneBusy = true;
    try {
      worker?.terminate();
      worker = undefined;
      const result = await expressiveCall({action:'clone',audio},onProgress);
      return result.profile;
    } finally {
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
  renderVoices(event.target.value);
  saveDraft();
});
get('cancel-generation').addEventListener('click',() => {
  if (pending) failWorker(new Error('Обработка остановлена.'));
  else cancelExpressive?.();
});
get('clone-dialog').addEventListener('close',() => { if (cloneBusy) cancelExpressive?.(); });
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
script.addEventListener('input',() => { updateCount(); saveDraft(); });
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
  get('gap').value = '250';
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
get('listen-demo').addEventListener('click',async event => {
  const button = event.currentTarget;
  const playing = button.getAttribute('aria-pressed') === 'true';
  stopPreview();
  player.pause();
  for (const audio of fragmentList.querySelectorAll('audio')) audio.pause();
  get('demo-status').hidden = true;
  if (playing) return;
  const revision = previewRevision;
  try {
    previewAudio.src = './demos/narrator.mp3';
    button.setAttribute('aria-pressed','true');
    button.textContent = '■ Остановить пример';
    await previewAudio.play();
  } catch (error) {
    if (revision !== previewRevision || error.name === 'AbortError') return;
    stopPreview();
    get('demo-status').textContent = 'Пример не загрузился. Попробуй ещё раз.';
    get('demo-status').hidden = false;
  }
});
get('download').addEventListener('click',() => { if (take) countEvent('download'); });
get('download-srt').addEventListener('click',() => {
  if (take) downloadFile(makeSubtitles(take),'golosovaya.srt');
});
get('download-zip').addEventListener('click',async event => {
  if (!take || exporting) return;
  const button = event.currentTarget;
  const active = take;
  const snapshot = {...active,parts:active.parts.map(part => ({...part}))};
  const audio = mergedTrack(snapshot);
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
    button.disabled = false;
  }
});

get('download-mp3').addEventListener('click', () => {
  const button = get('download-mp3');
  if (!take || button.disabled) return;
  button.disabled = true;
  button.textContent = 'MP3…';
  const encoder = new Worker(new URL('./export-mp3.js', import.meta.url));
  const audio = mergedTrack(take);
  const finish = blob => {
    clearTimeout(timeout);
    encoder.terminate();
    button.disabled = false;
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

if (matchMedia('(max-width:760px)').matches) get('editor-tools').open = false;
if (campaignEntry) document.body.classList.add('campaign-entry');
if (!loadDraft()) {
  if (campaignEntry) script.value = example.join('\n');
  updateMode(campaignEntry || matchMedia('(max-width:760px)').matches ? 'dmitri-compact' : 'dmitri');
}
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
  const center = height / 2;
  for (let x = 0; x < width; x += 9) {
    for (let y = 0; y < height; y += 9) {
      const fade = Math.max(0, 1 - Math.hypot((x - width / 2) / (width * .69), (y - center) / (height * .62)));
      ctx.fillStyle = 'rgba(184,215,157,' + fade * .22 + ')';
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
    const color = t < .48 ? '211,250,137,' : '202,184,253,';
    ctx.strokeStyle = 'rgba(' + color + (.25 + envelope * .70) + ')';
    ctx.beginPath();
    ctx.moveTo(x, center - amplitude * .55);
    ctx.lineTo(x, center + amplitude * .55);
    ctx.stroke();
  }
}
new ResizeObserver(drawSignal).observe(get('signal'));
