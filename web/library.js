const get = id => document.getElementById(id);
const localVoices = [
  { id: 'dmitri', title: 'Дмитрий', description: 'Ровный дикторский голос', engine:'local' },
  { id: 'denis', title: 'Денис', description: 'Мягкий разговорный голос', engine:'local' }
];
const featured = { id: '933563129e564b19a115bedd57b7406a', title:'Sarah', description:'Голос Fish Audio для первого теста', engine:'fish' };
const favoritesKey = 'golosovaya-favorites';
let favorites = [];
try { favorites = JSON.parse(localStorage.getItem(favoritesKey) || '[]'); } catch { /* Storage may be unavailable. */ }
let fishKey = '';
let catalog = 'local';
let result = [];
let page = 1;
let query = '';
let hasMore = false;
let revision = 0;
let onConnect;
let onSelect;
let onPreview;
let onRefresh;
const observed = new Map([...localVoices, featured].map(voice => [voice.id, voice]));

export function rememberVoice(voice) {
  if (voice?.id) observed.set(voice.id, voice);
  return voice;
}

export const isConnected = () => Boolean(fishKey);
export const voicesFor = engine => Array.from(observed.values()).filter(voice => voice.engine === engine &&
  !['failed','training','queued'].includes(voice.state));

export async function fishRequest(path, init = {}, signal) {
  if (!fishKey) throw new Error('Сначала подключи API-ключ Fish Audio.');
  const response = await fetch('./api/fish/' + path, {
    ...init,
    headers: { ...init.headers, 'X-Fish-Key': fishKey },
    cache:'no-store', signal
  });
  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    throw new Error(details.error || 'Fish Audio не ответил. Попробуй ещё раз.');
  }
  return response;
}

export function openConnection() {
  if (!get('fish-dialog').open) get('fish-dialog').showModal();
}

function status(id, message) {
  const element = get(id);
  element.hidden = !message;
  element.textContent = message;
}

function control(title, action, className = 'outline-button') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = title;
  button.addEventListener('click', action);
  return button;
}

function paintList() {
  const list = get('library-list');
  list.replaceChildren();
  for (const voice of result) {
    const card = document.createElement('article');
    card.className = 'library-card';
    const title = document.createElement('h3');
    title.textContent = voice.title;
    const description = document.createElement('p');
    description.textContent = voice.description || (voice.engine === 'fish' ? 'Fish Audio' : 'На устройстве');
    const actions = document.createElement('div');
    actions.className = 'entry-actions';
    actions.append(control('Послушать', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await onPreview(voice);
      } catch (error) {
        status('library-status', error.message);
      } finally {
        button.disabled = false;
      }
    }), control('Выбрать', () => onSelect(voice)));
    const saved = favorites.some(item => item.id === voice.id);
    const star = control(saved ? '★' : '☆', () => {
      favorites = saved ? favorites.filter(item => item.id !== voice.id) : [...favorites, voice];
      try { localStorage.setItem(favoritesKey, JSON.stringify(favorites)); } catch { /* Available for this visit. */ }
      if (catalog === 'favorites') result = result.filter(item => item.id !== voice.id);
      paintList();
      if (!result.length) status('library-status', 'Здесь появятся голоса, отмеченные звёздочкой.');
    }, 'outline-button star');
    star.setAttribute('aria-label', (saved ? 'Убрать из избранного · ' : 'В избранное · ') + voice.title);
    star.setAttribute('aria-pressed', String(saved));
    actions.append(star);
    card.append(title, description, actions);
    list.append(card);
  }
  get('library-more').hidden = !hasMore;
}

async function loadCatalog(append = false) {
  const requestRevision = ++revision;
  if (!append) {
    result = [];
    page = 1;
    hasMore = false;
    paintList();
  }
  get('voice-language').hidden = catalog !== 'catalog';
  if (catalog === 'local' || catalog === 'favorites') {
    const options = catalog === 'local' ? localVoices : favorites;
    result = options.filter(voice => voice.title.toLowerCase().includes(query.toLowerCase()));
    status('library-status', result.length ? '' : 'Голоса не найдены.');
    paintList();
    return;
  }
  if (!isConnected()) {
    status('library-status', 'Подключи Fish Audio, чтобы открыть голоса.');
    get('library-list').append(control('Подключить Fish Audio', openConnection));
    return;
  }
  status('library-status', 'Загружаем голоса…');
  get('library-more').disabled = true;
  try {
    const params = new URLSearchParams({
      q: query, page:String(page), own:catalog === 'own' ? '1' : '0', lang:get('voice-language').value
    });
    const response = await fishRequest('voices?' + params);
    const data = await response.json();
    if (requestRevision !== revision) return;
    result = [...result, ...data.voices.map(voice => rememberVoice({ ...voice, engine:'fish' }))];
    hasMore = data.more;
    paintList();
    onRefresh();
    status('library-status', result.length ? '' : 'Голоса не найдены.');
  } catch (error) {
    if (requestRevision !== revision) return;
    if (append) page--;
    status('library-status', error.message);
  } finally {
    get('library-more').disabled = false;
  }
}

function changeCatalog(next) {
  catalog = next;
  for (const item of document.querySelectorAll('[data-catalog]')) {
    item.setAttribute('aria-pressed', String(item.dataset.catalog === catalog));
  }
  loadCatalog();
}

function updateConnection() {
  get('fish-label').textContent = fishKey ? 'Fish Audio подключён' : 'Подключить Fish Audio';
  get('open-fish').dataset.connected = String(isConnected());
  get('disconnect-fish').hidden = !fishKey;
  onConnect(isConnected());
  if (!get('library-view').hidden) loadCatalog();
}

export function initializeLibrary({select, preview, connection, refresh}) {
  onSelect = select;
  onPreview = preview;
  onConnect = connection;
  onRefresh = refresh;
  get('open-fish').addEventListener('click', openConnection);
  for (const button of document.querySelectorAll('[data-close]')) {
    button.addEventListener('click', () => button.closest('dialog').close());
  }
  get('fish-dialog').addEventListener('close', () => {
    get('fish-key').value = '';
    status('fish-status','');
  });
  get('fish-form').addEventListener('submit', async event => {
    event.preventDefault();
    const candidate = get('fish-key').value.trim();
    const previous = fishKey;
    const button = event.submitter;
    if (!/^[!-~]{8,300}$/.test(candidate)) {
      status('fish-status','Проверь формат ключа.');
      return;
    }
    fishKey = candidate;
    button.disabled = true;
    get('disconnect-fish').disabled = true;
    status('fish-status','Подключаемся к Fish Audio…');
    try {
      await fishRequest('voices?own=1', {}, AbortSignal.timeout(16_000));
      get('fish-dialog').close();
      updateConnection();
    } catch (error) {
      fishKey = previous;
      status('fish-status', error.message);
    } finally {
      button.disabled = false;
      get('disconnect-fish').disabled = false;
    }
  });
  get('disconnect-fish').addEventListener('click', () => {
    fishKey = '';
    for (const voice of observed.values()) {
      if (voice.engine === 'fish' && voice.id !== featured.id) observed.delete(voice.id);
    }
    get('fish-dialog').close();
    updateConnection();
  });
  for (const button of document.querySelectorAll('[data-catalog]')) {
    button.addEventListener('click', () => changeCatalog(button.dataset.catalog));
  }
  get('library-search').addEventListener('submit', event => {
    event.preventDefault();
    query = get('voice-search').value.trim();
    loadCatalog();
  });
  get('voice-language').addEventListener('change', () => loadCatalog());
  get('library-more').addEventListener('click', () => { page++; loadCatalog(true); });
  get('open-clone').addEventListener('click', () => {
    if (!isConnected()) return openConnection();
    get('clone-dialog').showModal();
  });
  get('clone-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = event.submitter;
    const body = new FormData(form);
    if (body.get('audio').size > 10 * 1024 * 1024) {
      status('clone-status', 'Выбери запись размером до 10 МБ.');
      return;
    }
    button.disabled = true;
    status('clone-status', 'Отправляем образец и создаём голос…');
    try {
      const response = await fishRequest('clone', { method:'POST', body });
      const voice = rememberVoice({ ...await response.json(), engine:'fish' });
      get('clone-dialog').close();
      form.reset();
      status('clone-status','');
      changeCatalog('own');
      onSelect(voice);
    } catch (error) {
      status('clone-status', error.message);
    } finally {
      button.disabled = false;
    }
  });
  loadCatalog();
}
