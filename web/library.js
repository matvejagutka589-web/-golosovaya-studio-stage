const get = id => document.getElementById(id);
const voices = [
  {id:'dmitri',title:'Дмитрий',description:'Ровный дикторский голос',engine:'local',group:'Дикторские'},
  {id:'denis',title:'Денис',description:'Мягкий разговорный голос',engine:'local',group:'Разговорные'},
  {id:'narrator',title:'Диктор',description:'Профиль для историй и документальных роликов',engine:'expressive',group:'Дикторские'},
  {id:'conversational',title:'Рассказчик',description:'Профиль для живой разговорной подачи',engine:'expressive',group:'Разговорные'},
  {id:'low',title:'Низкий тембр',description:'Более низкий вариант дикторского профиля',engine:'expressive',group:'Дикторские'},
  {id:'bright',title:'Светлый тембр',description:'Более высокий вариант разговорного профиля',engine:'expressive',group:'Диалоги'},
  {id:'studio',title:'Студийный',description:'Универсальный голос выразительного движка',engine:'expressive',group:'Диалоги'}
];
const favoritesKey = 'golosovaya-voice-favorites-v2';
const registry = new Map(voices.map(voice => [voice.id,voice]));
let favorites = [];
try {
  const saved = localStorage.getItem(favoritesKey);
  favorites = saved ? JSON.parse(saved)
    : JSON.parse(localStorage.getItem('golosovaya-favorites') || '[]').map(voice => voice.id);
  if (!Array.isArray(favorites)) favorites = [];
} catch { /* Storage can be unavailable. */ }
let database;
let catalog = 'all';
let events;

export function rememberVoice(voice) {
  if (voice?.id && ['local','expressive'].includes(voice.engine) && !registry.has(voice.id) && (!voice.custom || voice.profile)) {
    registry.set(voice.id,voice);
  }
  return voice;
}

export const findVoice = id => registry.get(id);
export const voicesFor = engine => Array.from(registry.values()).filter(voice => voice.engine === engine);

function openDatabase() {
  if (!database) database = new Promise((resolve,reject) => {
    const request = indexedDB.open('golosovaya-own-voices',1);
    request.onupgradeneeded = () => request.result.createObjectStore('voices',{keyPath:'id'});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

async function ownVoices() {
  const db = await openDatabase();
  return new Promise((resolve,reject) => {
    const request = db.transaction('voices').objectStore('voices').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function changeSavedVoice(action, input) {
  const db = await openDatabase();
  return new Promise((resolve,reject) => {
    const tx = db.transaction('voices','readwrite');
    tx.objectStore('voices')[action](input);
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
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
  button.addEventListener('click',action);
  return button;
}

function renderLibrary() {
  const list = get('library-list');
  const text = get('voice-search').value.trim().toLowerCase();
  const group = get('voice-group').value;
  const entries = Array.from(registry.values()).filter(voice =>
    (catalog === 'all' ? !voice.custom : catalog === 'own' ? voice.custom : favorites.includes(voice.id)) &&
    (!group || group === voice.group) && (voice.title + ' ' + voice.description).toLowerCase().includes(text));
  list.replaceChildren();
  status('library-status', entries.length ? '' :
    catalog === 'own' && !text ? 'Здесь появятся голоса, созданные из твоих записей.' : 'Голоса не найдены.');
  for (const voice of entries) {
    const card = document.createElement('article');
    card.className = 'library-card';
    const title = document.createElement('h3');
    title.textContent = voice.title;
    const description = document.createElement('p');
    description.textContent = voice.description;
    const actions = document.createElement('div');
    actions.className = 'entry-actions';
    actions.append(control('Послушать', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try { await events.preview(voice); }
      catch (error) { status('library-status',error.message); }
      finally { button.disabled = false; }
    }),control('Выбрать',() => events.select(voice)));
    const saved = favorites.includes(voice.id);
    const star = control(saved ? '★' : '☆',() => {
      favorites = saved ? favorites.filter(id => id !== voice.id) : [...favorites,voice.id];
      try { localStorage.setItem(favoritesKey,JSON.stringify(favorites)); } catch { /* Available for this visit. */ }
      renderLibrary();
    },'outline-button star');
    star.setAttribute('aria-label',(saved ? 'Убрать из избранного · ' : 'В избранное · ') + voice.title);
    star.setAttribute('aria-pressed',String(saved));
    actions.append(star);
    if (voice.custom) actions.append(control('Удалить', async () => {
      if (!window.confirm('Удалить голос «' + voice.title + '» с этого устройства?')) return;
      try {
        await changeSavedVoice('delete',voice.id);
        registry.delete(voice.id);
        favorites = favorites.filter(id => id !== voice.id);
        try { localStorage.setItem(favoritesKey,JSON.stringify(favorites)); } catch { /* Available for this visit. */ }
        events.refresh();
        renderLibrary();
      } catch {
        status('library-status','Не удалось удалить голос.');
      }
    }));
    card.append(title,description,actions);
    list.append(card);
  }
}

function setCatalog(next) {
  catalog = next;
  get('voice-group').value = '';
  for (const item of document.querySelectorAll('[data-catalog]')) {
    item.setAttribute('aria-pressed',String(item.dataset.catalog === catalog));
  }
  renderLibrary();
}

async function prepareSample(file) {
  const context = new OfflineAudioContext(1,24000,24000);
  let decoded;
  try { decoded = await context.decodeAudioData(await file.arrayBuffer()); }
  catch { throw new Error('Браузер не смог открыть запись. Попробуй WAV или MP3.'); }
  if (decoded.duration < 4) throw new Error('Нужна запись хотя бы на 4 секунды.');
  const frames = Math.min(decoded.length,Math.round(decoded.sampleRate * 15));
  const audio = new OfflineAudioContext(1,Math.round(frames / decoded.sampleRate * 24000),24000);
  const source = audio.createBufferSource();
  source.buffer = decoded;
  source.connect(audio.destination);
  source.start(0,0,frames / decoded.sampleRate);
  const pcm = (await audio.startRendering()).getChannelData(0);
  const peak = pcm.reduce((max,sample) => Math.max(max,Math.abs(sample)),0);
  if (peak < .008) throw new Error('Запись слишком тихая. Выбери образец с разборчивой речью.');
  return pcm;
}

export function initializeLibrary(handlers) {
  events = handlers;
  for (const button of document.querySelectorAll('[data-catalog]')) {
    button.addEventListener('click',() => setCatalog(button.dataset.catalog));
  }
  get('library-search').addEventListener('submit',event => {
    event.preventDefault();
    renderLibrary();
  });
  get('voice-search').addEventListener('input',renderLibrary);
  get('voice-group').addEventListener('change',renderLibrary);
  for (const button of document.querySelectorAll('[data-close]')) {
    button.addEventListener('click',() => button.closest('dialog').close());
  }
  get('open-clone').addEventListener('click',() => get('clone-dialog').showModal());
  get('clone-form').addEventListener('submit',async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = event.submitter;
    const input = new FormData(form);
    const title = input.get('title').trim();
    const file = input.get('audio');
    if (!title || !file?.size || file.size > 12 * 1024 * 1024) {
      status('clone-status','Добавь название и запись размером до 12 МБ.');
      return;
    }
    button.disabled = true;
    status('clone-status','Проверяем запись…');
    try {
      const audio = await prepareSample(file);
      const profile = await events.clone(audio,message => status('clone-status',message));
      const voice = {id:'clone-' + crypto.randomUUID(),title,description:'Мой голос · на этом устройстве',
        engine:'expressive',custom:true,source:file,profile};
      await changeSavedVoice('put',voice);
      rememberVoice(voice);
      form.reset();
      get('clone-dialog').close();
      status('clone-status','');
      setCatalog('own');
      events.select(voice);
    } catch (error) {
      status('clone-status',error.message);
    } finally {
      button.disabled = false;
    }
  });
  renderLibrary();
  ownVoices().then(entries => {
    entries.forEach(rememberVoice);
    events.refresh();
    renderLibrary();
  }).catch(() => {});
}
