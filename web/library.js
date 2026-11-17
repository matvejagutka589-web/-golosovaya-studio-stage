import {prepareVoiceSample} from './voice-sample.js';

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
  const form = get('clone-form');
  const input = form.elements.audio;
  const submit = form.querySelector('[type=submit]');
  const preview = get('clone-preview');
  const player = get('clone-preview-audio');
  let selection = 0;
  let sample;
  let sampleUrl;
  submit.disabled = true;

  function clearSample() {
    sample = undefined;
    preview.hidden = true;
    player.pause();
    player.removeAttribute('src');
    player.load();
    if (sampleUrl) URL.revokeObjectURL(sampleUrl);
    sampleUrl = undefined;
  }

  async function loadSample() {
    const current = ++selection;
    const file = input.files[0];
    clearSample();
    submit.disabled = true;
    if (!file) {
      status('clone-status','');
      return;
    }
    status('clone-status','Готовим звуковой фрагмент…');
    try {
      const prepared = await prepareVoiceSample(file);
      if (current !== selection) return;
      sample = prepared;
      sampleUrl = URL.createObjectURL(sample.preview);
      player.src = sampleUrl;
      preview.hidden = false;
      const duration = sample.duration.toLocaleString('ru-RU',{maximumFractionDigits:1});
      status('clone-status', (sample.video ? 'Звук из MP4 извлечён. ' : 'Аудиофайл готов. ') + duration + ' с для клонирования.');
      submit.disabled = false;
    } catch (error) {
      if (current === selection) status('clone-status',error.message);
    }
  }

  input.addEventListener('change',loadSample);
  get('clone-dialog').addEventListener('close',() => player.pause());
  form.addEventListener('submit',async event => {
    event.preventDefault();
    const title = form.elements.title.value.trim();
    if (!title) {
      status('clone-status','Добавь название голоса.');
      return;
    }
    if (!sample) return;
    submit.disabled = input.disabled = true;
    player.pause();
    status('clone-status','Готовим клон голоса…');
    try {
      const profile = await events.clone(sample.pcm.slice(),message => status('clone-status',message));
      const voice = {id:'clone-' + crypto.randomUUID(),title,description:'Мой голос · на этом устройстве',
        engine:'expressive',custom:true,source:sample.preview,profile};
      await changeSavedVoice('put',voice);
      rememberVoice(voice);
      form.reset();
      clearSample();
      get('clone-dialog').close();
      status('clone-status','');
      setCatalog('own');
      events.select(voice);
    } catch (error) {
      status('clone-status',error.message);
    } finally {
      input.disabled = false;
      submit.disabled = !sample;
    }
  });
  renderLibrary();
  ownVoices().then(entries => {
    entries.forEach(rememberVoice);
    events.refresh();
    renderLibrary();
  }).catch(() => {});
}
