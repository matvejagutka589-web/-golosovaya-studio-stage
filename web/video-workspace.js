const MAX_SCRIPT = 1600;
const profile = voices => (voices || []).filter(Boolean).map(({id, title}) => ({id, title}));

export function connectVideoWorkspace({setView, read, narrate, toWav}) {
  const frame = document.getElementById('video-workspace');
  const status = document.getElementById('video-workspace-status');
  let ready = false;
  let visible = false;
  let waiting = null;
  let queued = null;
  let requestId = 0;

  function note(text) {
    status.textContent = text;
    status.hidden = !text;
  }

  function post(message) {
    frame.contentWindow?.postMessage(message, location.origin);
  }

  function flush() {
    if (!ready || !queued) return;
    post(queued);
    queued = null;
  }

  function send(script, duration, voices, audio) {
    if (!script || script.length > MAX_SCRIPT) {
      note(script ? 'Для видео нужен сценарий до 1 600 символов.' : 'Добавь сценарий в редакторе озвучки.');
      return;
    }
    const seconds = audio?.samples?.length / audio?.rate;
    const wav = seconds >= 6 && seconds <= 60 ? toWav(audio) : null;
    queued = {type: 'video-import', id: ++requestId, script, duration, voices: profile(voices), wav};
    note(wav ? 'Подключаем озвучку…' : audio ? 'Для видео нужна дорожка на 6–60 секунд. Можно загрузить другой файл.' : 'Сценарий передан. Озвучку можно добавить после генерации или загрузить файлом.');
    flush();
  }

  function importCurrent(useTake = false) {
    const current = read();
    const take = current.take;
    const usable = take && current.audio && (useTake || take.script === current.script);
    setView('video');
    send(usable ? take.script : current.script, current.duration, usable ? take.voices : current.voices, usable ? current.audio : null);
  }

  document.getElementById('video-import').onclick = () => importCurrent();
  document.getElementById('create-video').onclick = () => importCurrent(true);

  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
    const message = event.data;
    if (!message || typeof message !== 'object') return;
    if (message.type === 'video-ready') {
      ready = true;
      post({type: 'video-visibility', visible});
      flush();
    }
    if (message.type === 'video-size' && Number.isFinite(message.height)) {
      frame.style.height = Math.min(12000, Math.max(480, Math.ceil(message.height))) + 'px';
    }
    if (message.type === 'video-imported' && message.id === requestId) {
      if (message.error) note(message.error);
      else if (message.audio) note('Озвучка подключена. Выбери стиль и раскадровку.');
    }
    if (message.type === 'video-narrate' && visible && typeof message.script === 'string') {
      const script = message.script.trim().slice(0, MAX_SCRIPT);
      const duration = Math.max(6, Math.min(60, Number(message.duration) || 18));
      if (script && narrate(script, duration)) waiting = {script, duration, previous: read().take?.id};
    }
  });

  return {
    show(isVisible) {
      visible = isVisible;
      if (visible && !frame.hasAttribute('src')) frame.src = '/video-editor/index.html';
      if (ready) post({type: 'video-visibility', visible});
    },
    narrationReady(take, audio) {
      if (take.script !== waiting?.script || take.id === waiting.previous) return;
      const duration = waiting.duration;
      waiting = null;
      setView('video');
      send(take.script, duration, take.voices, audio);
    },
    reset() {
      waiting = null;
      queued = null;
      requestId++;
    }
  };
}
