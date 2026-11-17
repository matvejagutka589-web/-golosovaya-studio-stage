import {deleteTake, listTakes, saveTake} from './history.js';
import {fishRequest, initializeLibrary, isConnected, openConnection, rememberVoice, voicesFor} from './library.js';

const get = id => document.getElementById(id);
const script = get('script');
const generate = get('generate');
const result = get('results');
const fragmentList = get('fragments');
const player = get('player');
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
let view = 'editor';

function indicate(message, percent, error = false) {
  get('feedback').hidden = !message;
  get('feedback').dataset.error = String(error);
  get('status').textContent = message;
  get('progress').hidden = percent === undefined;
  if (percent !== undefined) get('progress').value = percent;
}

function setBusy(value) {
  busy = value;
  for (const control of document.querySelectorAll('#generate, #speed, #gap, #volume, #engine, #dialogue, #fish-model, #voice-a, #voice-b, .fragment button, #voices input, #open-fish')) {
    control.disabled = value;
  }
}

function handleStage({stage, value}) {
  if (stage === 'loading') indicate('Подключаем голосовую модель…');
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
    worker.onerror = () => failWorker(new Error('worker'));
  }
  return worker;
}

function localSpeech(text, voice, speed) {
  const id = ++requestId;
  return new Promise((resolve, reject) => {
    pending = { id, resolve, reject };
    timer = setTimeout(() => failWorker(new Error('timeout')), 200_000);
    getWorker().postMessage({ id, text, voice, speed });
  }).finally(() => {
    clearTimeout(timer);
    pending = undefined;
  });
}

function decodeWav(buffer) {
  const data = new DataView(buffer);
  if (data.byteLength < 44 || data.getUint32(0) !== 0x52494646 || data.getUint32(8) !== 0x57415645) {
    throw new Error('Fish Audio вернул дорожку в неожиданном формате.');
  }
  let rate = 0;
  for (let offset = 12; offset + 8 <= data.byteLength;) {
    const type = data.getUint32(offset);
    const length = data.getUint32(offset + 4, true);
    const start = offset + 8;
    if (type === 0x666d7420 && length >= 16 && start + 16 <= data.byteLength) {
      const pcm = data.getUint16(start, true) === 1 && data.getUint16(start + 2, true) === 1 &&
        data.getUint16(start + 14, true) === 16;
      if (!pcm) break;
      rate = data.getUint32(start + 4, true);
    } else if (type === 0x64617461 && rate) {
      const available = data.byteLength - start;
      const size = Math.min(length || available, available);
      if (size < 2) break;
      return { rate, samples: new Int16Array(buffer, start, Math.floor(size / 2)) };
    }
    offset = start + length + (length % 2);
  }
  throw new Error('Fish Audio вернул повреждённую или пустую дорожку.');
}

async function cloudSpeech(text, voice, options) {
  const response = await fishRequest('speech', {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({text, id:voice.id, speed:options.speed, model:options.model, volume:options.volume})
  }, AbortSignal.timeout(100_000));
  return decodeWav(await response.arrayBuffer());
}

function concatPcm(buffers) {
  const size = buffers.reduce((total, array) => total + array.length, 0);
  const output = new Int16Array(size);
  let index = 0;
  for (const buffer of buffers) {
    output.set(buffer, index);
    index += buffer.length;
  }
  return output;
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

async function makeSpeech(text, voice, options) {
  if (voice.engine === 'fish') return cloudSpeech(text, voice, options);
  if (/\[(?!pause\]|long pause\])[^\]\n]+\]/i.test(text)) {
    throw new Error('Эмоции в квадратных скобках доступны в режиме Fish Audio.');
  }
  const buffers = [];
  let rate = 22050;
  for (const item of text.split(/(\[(?:long )?pause\])/ig)) {
    if (/^\[(?:long )?pause\]$/i.test(item)) {
      buffers.push(new Int16Array(Math.round(rate * (item.toLowerCase() === '[pause]' ? .35 : .8))));
      continue;
    }
    for (const chunk of splitLong(item.trim(), 350)) {
      const audio = await localSpeech(chunk, voice.id, options.speed);
      rate = audio.rate;
      buffers.push(audio.samples);
    }
  }
  return {rate, samples:concatPcm(buffers)};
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
    for (const text of splitLong(line, config.engine === 'fish' ? 3000 : 350)) {
      pieces.push({text, voice:config.voices[voiceIndex], speaker:voiceIndex ? 'B' : 'A'});
    }
  }
  if (pieces.length > 36) throw new Error('В одном сценарии можно озвучить до 36 фрагментов.');
  return pieces;
}

function mergedTrack(take) {
  const rate = take.parts[0].rate;
  const gap = new Int16Array(Math.round(rate * take.gap / 1000));
  return {rate, samples:concatPcm(take.parts.flatMap((part,index) => index ? [gap,part.samples] : [part.samples]))};
}

function makeWav({samples, rate}) {
  const header = new DataView(new ArrayBuffer(44));
  header.setUint32(0, 0x52494646);
  header.setUint32(4, 36 + samples.byteLength, true);
  header.setUint32(8, 0x57415645);
  header.setUint32(12, 0x666d7420);
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, rate, true);
  header.setUint32(28, rate * 2, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  header.setUint32(36, 0x64617461);
  header.setUint32(40, samples.byteLength, true);
  return new Blob([header,samples], {type:'audio/wav'});
}

function updateTrack() {
  const previous = fileUrl;
  fileUrl = URL.createObjectURL(makeWav(mergedTrack(take)));
  player.src = fileUrl;
  get('download').href = fileUrl;
  if (previous) URL.revokeObjectURL(previous);
  result.hidden = false;
}

function generationError(error, config) {
  const message = config?.engine === 'fish' || /Эмоции|голоса|фрагмент|Вставь/.test(error.message)
    ? error.message : 'Озвучка прервалась. Проверь подключение и попробуй ещё раз.';
  indicate(message, undefined, true);
  return message;
}

function storeCurrent() {
  saveTake(take).catch(() => indicate('Дорожка готова. История недоступна в этом браузере.'));
}

function showFragments() {
  fragmentList.replaceChildren();
  for (const [index, part] of take.parts.entries()) {
    const row = document.createElement('div');
    row.className = 'fragment';
    const voice = document.createElement('span');
    voice.className = 'fragment-label';
    voice.textContent = part.voice.title;
    const field = document.createElement('textarea');
    field.rows = 2;
    field.maxLength = take.engine === 'fish' ? 3000 : 350;
    field.setAttribute('aria-label', 'Фрагмент ' + (index + 1));
    field.value = part.text;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Переозвучить';
    button.addEventListener('click', async () => {
      const text = field.value.trim();
      if (!text || busy) return;
      if (take.engine === 'fish' && !isConnected()) return openConnection();
      if (!confirmModel(take)) return;
      const currentTake = take;
      setBusy(true);
      button.textContent = 'Озвучиваем…';
      player.pause();
      indicate('Переозвучиваем фрагмент ' + (index + 1) + '…');
      try {
        const audio = await makeSpeech(text, part.voice, currentTake);
        currentTake.parts[index] = {...part, text, ...audio};
        const before = currentTake.script;
        currentTake.script = currentTake.parts.map(item =>
          currentTake.dialogue ? '[' + item.speaker + '] ' + item.text : item.text).join('\n');
        if (script.value.trim() === before) {
          script.value = currentTake.script;
          updateCount();
        }
        updateTrack();
        indicate('');
        storeCurrent();
        button.textContent = 'Готово ✓';
      } catch (error) {
        button.title = generationError(error, currentTake);
        button.textContent = 'Повторить';
      } finally {
        setBusy(false);
      }
    });
    field.addEventListener('input', () => {
      if (!busy) button.textContent = 'Переозвучить';
    });
    row.append(voice, field, button);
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

function confirmModel(config) {
  return config.engine !== 'fish' || config.model === 's2.1-pro-free' ||
    window.confirm('Эта генерация использует платную модель из твоего аккаунта Fish Audio. Продолжить?');
}

generate.addEventListener('click', async () => {
  if (busy) return;
  const engine = get('engine').value;
  if (engine === 'fish' && !isConnected()) return openConnection();
  const config = {
    engine, model:get('fish-model').value, volume:Number(get('volume').value),
    speed:Number(get('speed').value), gap:Number(get('gap').value),
    dialogue:get('dialogue').checked, voices:selectedVoices(engine), script:script.value.trim()
  };
  if (!config.script) {
    indicate('Вставь текст для озвучки.', undefined, true);
    script.focus();
    return;
  }
  if (config.voices.some(voice => !voice)) {
    indicate('Выбери голос для озвучки.', undefined, true);
    return;
  }
  if (config.script.length > script.maxLength) {
    indicate('Сократи сценарий до ' + script.maxLength.toLocaleString('ru-RU') + ' символов для выбранного движка.', undefined, true);
    return;
  }
  if (!confirmModel(config)) return;
  setBusy(true);
  player.pause();
  stopPreview();
  const parts = [];
  try {
    const pieces = splitScript(config.script, config);
    if (!pieces.length) throw new Error('Вставь текст для озвучки.');
    for (const [index, part] of pieces.entries()) {
      indicate('Озвучиваем фрагмент ' + (index + 1) + ' из ' + pieces.length + '…');
      const audio = await makeSpeech(part.text, part.voice, config);
      parts.push({...part, ...audio});
    }
    const created = Date.now();
    take = {...config, id:created + '-' + crypto.randomUUID(), created, parts};
    updateTrack();
    showFragments();
    indicate('');
    storeCurrent();
    result.scrollIntoView({behavior:'instant', block:'start'});
  } catch (error) {
    generationError(error, config);
  } finally {
    setBusy(false);
  }
});

function setPreviewButton(button, playing) {
  button.setAttribute('aria-pressed', String(playing));
  button.setAttribute('aria-label', (playing ? 'Остановить пример · ' : 'Послушать голос · ') + button.dataset.name);
}

function stopPreview() {
  ++previewRevision;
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
  if (same) return;
  const revision = previewRevision;
  player.pause();
  if (button) {
    activePreview = button;
    setPreviewButton(button, true);
  }
  try {
    if (voice.engine === 'local') previewAudio.src = './demos/' + voice.id + '.mp3';
    else {
      if (!isConnected()) {
        openConnection();
        return stopPreview();
      }
      const audio = await cloudSpeech('Так звучит этот голос. Попробуй озвучить свой сценарий.', voice, {
        speed:1, model:'s2.1-pro-free', volume:0
      });
      if (revision !== previewRevision) return;
      previewUrl = URL.createObjectURL(makeWav(audio));
      previewAudio.src = previewUrl;
    }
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
  const selected = voices.find(voice => voice.id === current) || voices[0];
  root.replaceChildren();
  const visible = selected ? [selected, ...voices.filter(voice => voice.id !== selected.id)].slice(0,2) : [];
  for (const voice of visible) {
    const card = document.createElement('div');
    card.className = 'voice';
    card.innerHTML = '<label class="voice-label"><input type="radio" name="voice"><span class="avatar" aria-hidden="true"></span><span><span class="voice-name"></span><span class="voice-caption"></span></span></label><button class="preview" type="button"></button>';
    const radio = card.querySelector('input');
    radio.value = voice.id;
    radio.checked = voice.id === selected.id;
    card.querySelector('.avatar').textContent = voice.title[0];
    card.querySelector('.voice-name').textContent = voice.title;
    card.querySelector('.voice-caption').textContent = voice.description || 'Fish Audio';
    const button = card.querySelector('button');
    button.dataset.name = voice.title;
    setPreviewButton(button, false);
    button.addEventListener('click', () => {
      get('preview-message').hidden = true;
      playVoice(voice, button).catch(error => {
        get('preview-message').textContent = voice.engine === 'fish' ? error.message : 'Пример голоса не загрузился. Попробуй ещё раз.';
        get('preview-message').hidden = false;
      });
    });
    root.append(card);
  }
}

function updateCount() {
  get('count').textContent = script.value.length.toLocaleString('ru-RU') + ' / ' + script.maxLength.toLocaleString('ru-RU');
}

function updateMode(voice) {
  const cloud = get('engine').value === 'fish';
  script.maxLength = cloud ? 6000 : 1800;
  get('model-setting').hidden = get('volume-setting').hidden = !cloud;
  get('engine-note').textContent = cloud
    ? 'Для генерации текст отправляется в Fish Audio.'
    : 'При первой озвучке каждым голосом браузер скачает около 63 МБ. Текст обрабатывается на устройстве.';
  const dialogue = get('dialogue').checked;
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
}

function restoreTake(entry) {
  if (busy) return;
  take = entry;
  get('engine').value = entry.engine;
  get('dialogue').checked = entry.dialogue;
  get('speed').value = String(entry.speed);
  get('gap').value = String(entry.gap);
  get('volume').value = String(entry.volume);
  get('fish-model').value = entry.model;
  entry.voices.forEach(rememberVoice);
  script.value = entry.script;
  updateMode(entry.voices[0].id);
  if (entry.dialogue) {
    get('voice-a').value = entry.voices[0].id;
    get('voice-b').value = entry.voices[1].id;
  }
  updateTrack();
  showFragments();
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
  for (const name of ['editor','library','history']) get(name + '-view').hidden = name !== view;
  if (view === 'history') showHistory();
}

initializeLibrary({
  select(voice) {
    if (busy) return;
    rememberVoice(voice);
    get('engine').value = voice.engine;
    updateMode(voice.id);
    if (get('dialogue').checked) get('voice-a').value = voice.id;
    setView('editor');
    get('editor').scrollIntoView({block:'start'});
  },
  preview: playVoice,
  connection(connected) {
    if (connected) get('engine').value = 'fish';
    else get('engine').value = 'local';
    updateMode();
  },
  refresh() { renderVoices(undefined, true); }
});

for (const button of document.querySelectorAll('[data-view]')) {
  button.addEventListener('click', () => setView(button.dataset.view));
}
get('open-library').addEventListener('click', () => {
  setView('library');
  if (get('engine').value === 'fish') document.querySelector('[data-catalog=catalog]').click();
});
get('engine').addEventListener('change', () => {
  updateMode();
  if (get('engine').value === 'fish' && !isConnected()) openConnection();
});
get('dialogue').addEventListener('change', () => updateMode());
for (const button of document.querySelectorAll('[data-cue]')) {
  button.addEventListener('click', () => {
    if (button.hasAttribute('data-fish') && get('engine').value !== 'fish') {
      get('engine').value = 'fish';
      updateMode();
      if (!isConnected()) openConnection();
    }
    insertText(button.dataset.cue);
  });
}
for (const button of document.querySelectorAll('[data-speaker]')) {
  button.addEventListener('click', () => insertText('[' + button.dataset.speaker + ']', true));
}
previewAudio.addEventListener('ended', stopPreview);
player.addEventListener('play', stopPreview);
script.addEventListener('input', updateCount);
get('example').addEventListener('click', () => {
  script.value = get('dialogue').checked
    ? '[A] Ночной поезд уже тронулся.\n[B] [pause] Ты тоже слышал этот стук?\n[A] Не открывай дверь.'
    : example.join('\n');
  updateCount();
  script.focus();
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
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'golosovaya.mp3';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };
  const timeout = setTimeout(() => finish(null), 60_000);
  encoder.onmessage = ({data}) => finish(data);
  encoder.onerror = () => finish(null);
  encoder.postMessage(audio,[audio.samples.buffer]);
});

updateMode();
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
