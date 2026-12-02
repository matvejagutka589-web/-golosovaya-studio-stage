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
  const betaRequested=new URLSearchParams(location.search).get('videoBeta')!=='0';
  const betaLink=document.getElementById('video-beta-link');
  const availability=betaLink?.dataset.betaSource!=='f7a49f5d9409481d3f5d76ead2e47d552216ceb9'?Promise.resolve(false):fetch('/video-beta/availability.json',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(5000)}).then(async r=>{
    if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))return false;
    const v=await r.json();return v.version===46&&v.source==='f7a49f5d9409481d3f5d76ead2e47d552216ceb9'&&v.profile==='experimental'&&/^[a-f0-9]{64}$/.test(v.inventorySha256||'');
  }).catch(()=>false);
  availability.then(ok=>{
    if(!betaLink||!ok)return;
    const url=new URL(location.href);
    if(betaRequested){url.searchParams.set('videoBeta','0');betaLink.textContent='Открыть обычную видеостудию';}
    else url.searchParams.set('videoBeta','1');
    betaLink.href=url.href;betaLink.hidden=false;
  });
  let opening=false;
  function openFrame(){
    if(frame.hasAttribute('src')||opening)return;
    if(!betaRequested){frame.src='/video-editor/';return;}
    opening=true;
    availability.then(ok=>{
      frame.src=ok?'/video-beta/video-editor/?araPilot=1&v=46&look45=1&fix=2':'/video-editor/';
      if(ok)frame.title='Реалистичный 3D — экспериментальная бета V46';
      else note('Экспериментальная студия пока недоступна. Открыта обычная студия.');
    }).finally(()=>{opening=false;});
  }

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

  const importButton = document.getElementById('video-import');
  const createVideoButton = document.getElementById('create-video');
  if (importButton) importButton.onclick = () => importCurrent();
  if (createVideoButton) createVideoButton.onclick = () => importCurrent(true);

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
      else if (message.audio) note('Проект синхронизирован: сценарий и озвучка уже подключены. Проверь сцены и создай MP4.');
    }
    if (message.type === 'video-narrate' && visible && typeof message.script === 'string') {
      const script = message.script.trim().slice(0, MAX_SCRIPT);
      const duration = Math.max(6, Math.min(60, Number(message.duration) || 18));
      if (script && narrate(script, duration)) waiting = {script, duration, previous: read().take?.id};
    }
  });

  let lastAutomaticProject = '';
  function syncCurrentProject() {
    const current = read();
    const currentTake = current.take;
    const usable = currentTake && current.audio && currentTake.script === current.script;
    const key = [current.script, usable ? currentTake.id : '', current.duration].join('|');
    if (!current.script || key === lastAutomaticProject) return;
    lastAutomaticProject = key;
    send(current.script, current.duration, current.voices, usable ? current.audio : null);
  }

  return {
    show(isVisible) {
      visible = isVisible;
      if (visible) {
        openFrame();
        syncCurrentProject();
      }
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
