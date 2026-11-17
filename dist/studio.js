const get = id => document.getElementById(id);
const script = get('script');
const generate = get('generate');
const result = get('results');
const fragmentList = get('fragments');
const player = get('player');
const previewAudio = new Audio();
const voiceOptions = [
  { id: 'dmitri', name: 'Дмитрий', caption: 'Ровный дикторский голос' },
  { id: 'denis', name: 'Денис', caption: 'Мягкий разговорный голос' }
];
const exampleText = [
  'Ночной поезд уже тронулся, когда проводник нашёл в пустом купе чужой билет.',
  'На обороте билета кто-то написал: «Не открывай дверь на следующей станции».',
  'Через минуту за дверью раздался стук.'
].join('\n');
let activePreview;
let worker;
let pending;
let timer;
let requestId = 0;
let busy = false;
let take;
let fileUrl;

function indicate(message, percent, error = false) {
  get('feedback').hidden = !message;
  get('feedback').dataset.error = String(error);
  get('status').textContent = message;
  get('progress').hidden = percent === undefined;
  if (percent !== undefined) get('progress').value = percent;
}

function setBusy(value) {
  busy = value;
  for (const control of document.querySelectorAll('#generate, #speed, #gap, .fragment button, input[name=voice]')) {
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

function makeSpeech(text, voice, speed) {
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

function generationError(error) {
  console.error(error);
  indicate('Озвучка прервалась. Проверь подключение и попробуй ещё раз.', undefined, true);
}

function splitScript(text) {
  const pieces = [];
  for (let line of text.trim().split(/\n+/)) {
    line = line.trim();
    while (line.length > 350) {
      const head = line.slice(0, 350);
      const sentenceEnds = [...head.matchAll(/[.!?…](?=\s)/g)];
      const lastSentence = sentenceEnds.at(-1);
      let splitAt = lastSentence && lastSentence.index >= 90 ? lastSentence.index + 1 : head.lastIndexOf(' ');
      if (splitAt < 1) splitAt = 350;
      pieces.push(line.slice(0, splitAt).trim());
      line = line.slice(splitAt).trim();
    }
    if (line) pieces.push(line);
  }
  return pieces;
}

function makeWav(parts, gapMs) {
  const rate = parts[0].rate;
  const gap = Math.round(rate * gapMs / 1000);
  const length = parts.reduce((total, part) => total + part.samples.length, 0) + gap * (parts.length - 1);
  const header = new DataView(new ArrayBuffer(44));
  header.setUint32(0, 0x52494646);
  header.setUint32(4, 36 + length * 2, true);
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
  header.setUint32(40, length * 2, true);
  const silence = new Int16Array(gap);
  const chunks = [header];
  for (const [index, part] of parts.entries()) {
    if (index) chunks.push(silence);
    chunks.push(part.samples);
  }
  return new Blob(chunks, {type: 'audio/wav'});
}

function updateTrack() {
  const previous = fileUrl;
  const file = makeWav(take.parts, take.gap);
  fileUrl = URL.createObjectURL(file);
  player.src = fileUrl;
  get('download').href = fileUrl;
  if (previous) URL.revokeObjectURL(previous);
  result.hidden = false;
}

function showFragments() {
  fragmentList.replaceChildren();
  for (const [index, part] of take.parts.entries()) {
    const row = document.createElement('div');
    row.className = 'fragment';
    const field = document.createElement('textarea');
    field.rows = 2;
    field.maxLength = 350;
    field.setAttribute('aria-label', 'Фрагмент ' + (index + 1));
    field.value = part.text;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Переозвучить';
    button.addEventListener('click', async () => {
      const text = field.value.trim();
      if (!text || busy) return;
      setBusy(true);
      button.textContent = 'Озвучиваем…';
      player.pause();
      indicate('Переозвучиваем фрагмент ' + (index + 1) + '…');
      try {
        const audio = await makeSpeech(text, take.voice, take.speed);
        take.parts[index] = { text, ...audio };
        updateTrack();
        indicate('');
        button.textContent = 'Готово ✓';
      } catch (error) {
        generationError(error);
        button.textContent = 'Повторить';
      } finally {
        setBusy(false);
      }
    });
    field.addEventListener('input', () => {
      if (!busy) button.textContent = 'Переозвучить';
    });
    row.append(field, button);
    fragmentList.append(row);
  }
}

generate.addEventListener('click', async () => {
  if (busy) return;
  const pieces = splitScript(script.value);
  if (!pieces.length) {
    indicate('Вставь текст для озвучки.', undefined, true);
    script.focus();
    return;
  }
  setBusy(true);
  player.pause();
  previewAudio.pause();
  stopPreview();
  const voice = document.querySelector('input[name=voice]:checked').value;
  const speed = Number(get('speed').value);
  const gap = Number(get('gap').value);
  const parts = [];
  try {
    for (const [index, text] of pieces.entries()) {
      indicate('Озвучиваем фрагмент ' + (index + 1) + ' из ' + pieces.length + '…');
      const audio = await makeSpeech(text, voice, speed);
      parts.push({ text, ...audio });
    }
    take = { voice, speed, gap, parts };
    updateTrack();
    showFragments();
    indicate('');
    result.scrollIntoView({behavior: 'instant', block: 'start'});
  } catch (error) {
    generationError(error);
  } finally {
    setBusy(false);
  }
});

function setPreviewButton(button, playing) {
  button.setAttribute('aria-pressed', String(playing));
  button.setAttribute('aria-label', (playing ? 'Остановить пример · ' : 'Послушать голос · ') + button.dataset.name);
}

function stopPreview() {
  if (activePreview) {
    setPreviewButton(activePreview, false);
    activePreview = undefined;
  }
}

for (const [index, voice] of voiceOptions.entries()) {
  const card = document.createElement('div');
  card.className = 'voice';
  card.innerHTML = '<label class="voice-label"><input type="radio" name="voice"><span class="avatar" aria-hidden="true"></span><span><span class="voice-name"></span><span class="voice-caption"></span></span></label><button class="preview" type="button"></button>';
  const radio = card.querySelector('input');
  radio.value = voice.id;
  radio.checked = index === 0;
  card.querySelector('.avatar').textContent = voice.name[0];
  card.querySelector('.voice-name').textContent = voice.name;
  card.querySelector('.voice-caption').textContent = voice.caption;
  const button = card.querySelector('button');
  button.dataset.name = voice.name;
  setPreviewButton(button, false);
  button.addEventListener('click', async () => {
    const same = activePreview === button;
    previewAudio.pause();
    stopPreview();
    get('preview-message').hidden = true;
    if (same) return;
    player.pause();
    activePreview = button;
    setPreviewButton(button, true);
    previewAudio.src = './demos/' + voice.id + '.mp3';
    try {
      await previewAudio.play();
    } catch (error) {
      if (activePreview !== button || error.name === 'AbortError') return;
      stopPreview();
      get('preview-message').textContent = 'Пример голоса не загрузился. Попробуй ещё раз.';
      get('preview-message').hidden = false;
    }
  });
  get('voices').append(card);
}
previewAudio.addEventListener('ended', stopPreview);
player.addEventListener('play', () => {
  previewAudio.pause();
  stopPreview();
});

function updateCount() {
  get('count').textContent = script.value.length.toLocaleString('ru-RU') + ' / 1 800';
}
script.addEventListener('input', updateCount);
get('example').addEventListener('click', () => {
  script.value = exampleText;
  updateCount();
  script.focus();
});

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
    ctx.strokeStyle = 'rgba(211,250,137,' + (.25 + envelope * .70) + ')';
    ctx.beginPath();
    ctx.moveTo(x, center - amplitude * .55);
    ctx.lineTo(x, center + amplitude * .55);
    ctx.stroke();
  }
}
new ResizeObserver(drawSignal).observe(get('signal'));
