import {initializeCommunity,publicVoice} from './community.js';
import {demoPhrases} from './demo-text.js';
import {signedIn,accountState,cloudList,cloudRead,cloudSave,cloudDelete} from './account.js';
import {openVoiceSample,prepareVoiceSample,maxSeconds} from './voice-sample.js';
import {transcribeReference} from './transcribe.js';
import {voiceAvailability,checkCloudAvailability,cloudNames,configuredCloud,currentCloud,initializeCloudSettings} from './cloud-clone.js';

const get = id => document.getElementById(id);
export const defaultVoice='podcast-pro';
const voices=[
  {id:'cinema-trailer',title:'Громкий Трейлер · Кино',description:'Раскатистый бас, размеренная подача',group:'Дикторские',speaker:'en-US-BrianMultilingualNeural',base:'Брайан',pitch:'-12Hz',rate:'-8%',tone:'cinema',color:'amber'},
  {id:'podcast-pro',title:'Профессиональный Подкастер',description:'Плотный голос, спокойная живая динамика',group:'Разговорные',speaker:'en-US-AndrewMultilingualNeural',base:'Эндрю',pitch:'-3Hz',rate:'+0%',tone:'podcast',color:'lime'},
  {id:'reels-energy',title:'Энергичный Reels / TikTok',description:'Яркая дикция, быстрый уверенный ритм',group:'Разговорные',speaker:'fr-FR-RemyMultilingualNeural',base:'Реми',pitch:'+3Hz',rate:'+12%',tone:'energy',color:'blue'},
  {id:'studio-premium',title:'Студийная Озвучка · Премиум',description:'Мягкий женский тембр, чистый фокус на словах',group:'Дикторские',speaker:'en-US-AvaMultilingualNeural',base:'Ава',pitch:'-2Hz',rate:'-3%',tone:'silk',color:'violet'},
  {id:'lifestyle-girl',title:'Живой Лайфстайл · Девушка',description:'Тёплая разговорная интонация от первого лица',group:'Диалоги',speaker:'en-US-EmmaMultilingualNeural',base:'Эмма',pitch:'+2Hz',rate:'+5%',tone:'natural',color:'rose'}
].map(({speaker,pitch,rate,tone,...voice})=>({
  ...voice,engine:'cloud',studioTone:tone,cloud:{provider:'edge-free',voice:speaker,pitch,rate}
}));
const previousVoiceIds=new Set(['dmitri','dmitri-compact','denis','narrator','conversational','low','bright','studio','azure-dmitry','azure-svetlana']);
export const retiredVoice=id=>previousVoiceIds.has(id);
const previousProfiles={
  'mark-tiktok':'reels-energy','artur-cinema':'cinema-trailer','alex-blogger':'reels-energy',
  'viktor-crime':'cinema-trailer','maksim-story':'podcast-pro','alina-vlog':'lifestyle-girl',
  'eva-drama':'studio-premium','dasha-tiktok':'lifestyle-girl','dasha-trend':'lifestyle-girl'
};
export const canonicalVoiceId=id=>previousProfiles[id] || id;
const favoritesKey = 'golosovaya-voice-favorites-v2';
const registry = new Map(voices.map(voice => [voice.id,voice]));
let favorites = [];
try {
  const saved = localStorage.getItem(favoritesKey);
  favorites = saved ? JSON.parse(saved)
    : JSON.parse(localStorage.getItem('golosovaya-favorites') || '[]').map(voice => voice.id);
  favorites = Array.isArray(favorites) ? [...new Set(favorites.map(canonicalVoiceId))] : [];
} catch { /* Storage can be unavailable. */ }
let database;
let catalog = 'community';
let community;
let events;

export function rememberVoice(voice) {
  if (voice?.id && !retiredVoice(voice.id) && ['expressive','cloud'].includes(voice.engine) && !registry.has(canonicalVoiceId(voice.id)) && (!voice.custom || voice.publicId&&voice.cloud?.provider==='community' || voice.profile || (voice.cloud && voice.source && (voice.referenceText || voice.cloud.provider==='chatterbox')))) {
    registry.set(voice.id,voice);
  }
  return voice;
}

export const findVoice = id => registry.get(canonicalVoiceId(id));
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
  if(signedIn())return Promise.all((await cloudList('clone')).map(file=>cloudRead(file.id)));
  const db = await openDatabase();
  return new Promise((resolve,reject) => {
    const request = db.transaction('voices').objectStore('voices').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function changeSavedVoice(action, input) {
  if(signedIn())return action==='put'?cloudSave(input.id,'clone',input.title,input):cloudDelete(input);
  const db = await openDatabase();
  return new Promise((resolve,reject) => {
    const tx = db.transaction('voices','readwrite');
    tx.objectStore('voices')[action](input);
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}

export async function updateVoiceTranscript(voice,text){
 if(!voice?.custom||voice.publicId||!voice.source)throw new Error('Изменить можно только свой клон.');
 const referenceText=text.trim();if(referenceText.length>1800)throw new Error('Максимум 1800 символов.');
 const owner=accountState().user?.id;const updated={...voice,referenceText};delete updated.fishReference;await changeSavedVoice('put',updated);
 if(owner!==accountState().user?.id)throw new Error('Аккаунт изменился. Открой голос заново.');
 delete voice.fishReference;Object.assign(voice,updated);registry.set(voice.id,voice);events?.refresh();return voice;
}

export async function replaceVoiceReference(voice,prepared){
 if(!voice?.custom||voice.publicId||!voice.cloud)throw new Error('Замена доступна для своего облачного клона.');
 const owner=accountState().user?.id;
 const updated={...voice,source:prepared.preview,referenceVersion:3,referenceText:'',match:prepared.match};delete updated.fishReference;
 await changeSavedVoice('put',updated);
 if(owner!==accountState().user?.id)throw new Error('Аккаунт изменился. Открой голос заново.');
 delete voice.fishReference;Object.assign(voice,updated);registry.set(voice.id,voice);events?.refresh();return voice;
}

export async function saveFishReference(voice,profile){
 if(!voice?.custom||voice.publicId||!voice.source)throw new Error('Выбери свой клон.');
 const owner=accountState().user?.id,updated={...voice,fishReference:{id:profile.referenceId,state:profile.state}};
 await changeSavedVoice('put',updated);if(owner!==accountState().user?.id)throw new Error('Аккаунт изменился.');
 Object.assign(voice,updated);registry.set(voice.id,voice);events?.refresh();return voice;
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
  if(['community','published'].includes(catalog)&&community){community.load(catalog);return;}community?.stop();
  const list = get('library-list');
  const text = get('voice-search').value.trim().toLowerCase();
  const group = get('voice-group').value;
  const entries = Array.from(registry.values()).filter(voice =>
    (catalog === 'all' ? !voice.custom : catalog === 'own' ? voice.custom&&!voice.publicId : favorites.includes(voice.id)) &&
    (!group || group === voice.group) && (voice.title + ' ' + voice.description).toLowerCase().includes(text));
  list.replaceChildren();
  status('library-status', entries.length ? '' :
    catalog === 'own' && !text ? 'Здесь появятся голоса, созданные из твоих записей.' : 'Голоса не найдены.');
  for (const voice of entries) {
    const card = document.createElement('article');
    card.className = 'library-card';
    card.dataset.color=voice.color || 'violet';
    const title = document.createElement('h3');
    title.textContent = voice.title;
    const description = document.createElement('p');
    const availability=voiceAvailability(voice);description.textContent = voice.description+' · '+availability.label;description.title=availability.detail;
    const actions = document.createElement('div');
    actions.className = 'entry-actions';
    if (voice.source || voice.cloud?.provider==='edge-free') actions.append(control('Послушать', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try { await events.preview(voice,undefined,get('demo-genre').value); }
      catch (error) { status('library-status',error.message); }
      finally { button.disabled = false; }
    }));
    actions.append(control('Выбрать',() => events.select(voice)));
    const saved = favorites.includes(voice.id);
    const star = control(saved ? '★' : '☆',() => {
      favorites = saved ? favorites.filter(id => id !== voice.id) : [...favorites,voice.id];
      try { localStorage.setItem(favoritesKey,JSON.stringify(favorites)); } catch { /* Available for this visit. */ }
      renderLibrary();
    },'outline-button star');
    star.setAttribute('aria-label',(saved ? 'Убрать из избранного · ' : 'В избранное · ') + voice.title);
    star.setAttribute('aria-pressed',String(saved));
    actions.append(star);
    if (voice.custom && voice.source) actions.append(control('Опубликовать',()=>community.openPublish(voice)),control('Проверить голос',() => events.compare(voice)));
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
    const avatar=document.createElement('span');
    avatar.className='avatar library-avatar';
    avatar.setAttribute('aria-hidden','true');
    avatar.innerHTML='<i></i><i></i><i></i><i></i><i></i>';
    card.append(avatar,title,description,actions);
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
  community=initializeCommunity({select:events.select,remember:rememberVoice,onPublished:()=>setCatalog('published')});
  const demoGenre=get('demo-genre');const showPhrase=()=>{get('demo-phrase').textContent='«'+demoPhrases[demoGenre.value]+'»';};demoGenre.addEventListener('change',showPhrase);showPhrase();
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
  const range = get('clone-range');
  const sourcePlayer = get('clone-source');
  const applyRange = get('prepare-clone-range');
  const startField = form.elements.start;
  const lengthField = form.elements.namedItem('length');
  const mode = form.elements.mode;
  const transcript = form.elements.transcript;
  const autoTranscript=get('clone-auto-transcript');
  get('use-record-prompt').addEventListener('click',()=>{
    transcript.value=get('record-prompt-text').textContent;
    transcript.focus();
  });
  const record = get('record-clone');
  const modal = get('clone-dialog');
  const prepareClone = get('prepare-clone');
  const openCloud = initializeCloudSettings(()=>{
    form.elements.cloudConsent.checked=false;
    updateMode();
  });
  let microphone;
  let recordingRevision = 0;
  let building = false;
  let selection = 0;
  let preparation = 0;
  let source;
  let sourceUrl;
  let sample;
  let sampleUrl;
  submit.disabled = true;

  function updateMode() {
    const cloud = mode.value==='cloud';
    get('clone-cloud-consent').hidden = !cloud;
    prepareClone.hidden=cloud;
    form.elements.cloudConsent.required = cloud;
    const config=currentCloud();
    get('clone-reference-advice').textContent=config.provider==='chatterbox'?'Chatterbox использует до 6 секунд речи. Выбери чистый отрезок с русской речью без музыки, шума и эха; расшифровка необязательна. Модель не гарантирует точного повторения тембра и произношения.':config.provider==='zonos3'?'Выбери 6–15 секунд чистой русской речи одного человека без музыки. Лёгкий режим обрабатывает образец в браузере и не требует расшифровки.':config.provider==='own'?'Выбери 6–15 секунд чистой русской речи одного человека и впиши точный текст именно этого отрезка. Собственная модель использует звук и фонемы вместе.':'Выбери русскую речь одного человека без музыки. Для Fish Audio / F5-TTS добавь точную расшифровку выбранного отрезка.';
    transcript.required=cloud&&['fish','replicate','hosted','own'].includes(config.provider);get('clone-reference-advice').hidden=!cloud;
    const destination=(config.provider==='chatterbox'&&config.pool?'ResembleAI Chatterbox V3 и Multilingual · Hugging Face':cloudNames[config.provider])+(config.url ? ' · '+new URL(config.url).hostname : '');
    if(get('clone-cloud-destination').textContent !== destination+' получит данные при синтезе.') {
      form.elements.cloudConsent.checked = false;
    }
    get('clone-cloud-destination').textContent = destination+' получит данные при синтезе.';
    get('clone-consent-details').textContent = config.provider==='chatterbox' ? 'очищенный WAV и сценарий' : 'очищенный WAV, его расшифровку и сценарий';
    get('clone-engine-note').textContent = cloud ? (signedIn()?'Профиль сохранится в аккаунте. Облачный запрос начнётся при озвучке.':'Профиль сохранится на устройстве. Войди, чтобы хранить новые клоны в аккаунте.')
      : 'Подготовка скачивает около 592 МБ. На создание локального профиля после запуска отводится 25 секунд.';
  }
  prepareClone.addEventListener('click',async ()=>{
    if(building || microphone)return;
    building=true;
    prepareClone.disabled=submit.disabled=mode.disabled=true;
    status('clone-status','Начинаем загрузку модели клонирования…');
    try {
      await events.prepareClone(message=>status('clone-status',message));
      if(modal.open)status('clone-status','Модель загружена. Можно создавать голос.');
    } catch(error){
      if(modal.open)status('clone-status',error.message);
    } finally {
      building=false;
      prepareClone.disabled=mode.disabled=false;
      submit.disabled=!sample;
    }
  });
  mode.addEventListener('change',updateMode);
  get('clone-cloud-settings').addEventListener('click',openCloud);
  get('compare-cloud-settings').addEventListener('click',openCloud);
  get('editor-cloud-settings').addEventListener('click',openCloud);
  updateMode();

  function showQuality(quality) {
    const entries = [
      [quality.speech.toLocaleString('ru-RU',{maximumFractionDigits:1})+' с речи'+(quality.speech<6 ? ' · мало' : ''),quality.speech<6],
      [quality.noise===null ? 'Шум: нет тихого участка' : 'Шум ≈ '+Math.round(quality.noise)+' дБFS',quality.noise!==null && quality.noise>-40],
      [quality.clipping>.001 ? 'Перегруз '+(quality.clipping*100).toFixed(1)+'%' : 'Перегруз не обнаружен',quality.clipping>.001]
    ];
    const badges = entries.map(([name,warning])=>{
      const badge=document.createElement('span');
      badge.textContent=name;
      badge.dataset.warning=String(warning);
      return badge;
    });
    get('clone-quality').replaceChildren(...badges);
  }

  function clearSample() {
    sample = undefined;
    submit.disabled = true;
    preview.hidden = true;
    player.pause();
    player.removeAttribute('src');
    player.load();
    if (sampleUrl) URL.revokeObjectURL(sampleUrl);
    sampleUrl = undefined;
  }

  function clearSource() {
    ++preparation;
    clearSample();
    range.hidden = true;
    sourcePlayer.pause();
    sourcePlayer.removeAttribute('src');
    sourcePlayer.load();
    source?.close();
    source = undefined;
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceUrl = undefined;
  }

  async function prepareRange() {
    if (!source) return;
    const current = ++preparation;
    clearSample();
    transcript.value='';
    status('clone-status','Готовим выбранный отрезок…');
    try {
      const prepared = await prepareVoiceSample(source,startField.valueAsNumber,lengthField.valueAsNumber);
      if (current !== preparation) return;
      sample = prepared;
      get('clone-preparation-note').textContent='WAV 24 кГц · один канал без смешивания · PCM16 · срез ниже 60 Гц · края с плавным затуханием 20 мс · без компрессии и нарезки пауз.';
      showQuality(prepared.quality);
      sampleUrl = URL.createObjectURL(sample.preview);
      player.src = sampleUrl;
      preview.hidden = false;
      const duration = sample.duration.toLocaleString('ru-RU',{maximumFractionDigits:1});
      status('clone-status',(source.video ? 'Звук из MP4: ' : 'Образец готов: ') + duration + ' с.');
      submit.disabled = false;
      if(autoTranscript.checked){
        status('clone-transcript-status','Распознаём слова выбранного отрезка…');
        transcribeReference(prepared.preview,AbortSignal.timeout(90000)).then(text=>{
          if(current!==preparation||!modal.open)return;
          if(!transcript.value.trim())transcript.value=text;
          status('clone-transcript-status','Расшифровка готова. Прослушай образец и при необходимости поправь слова.');
        }).catch(error=>{if(current===preparation&&modal.open)status('clone-transcript-status',error.message+' Можно попробовать ещё раз или вписать текст вручную.');});
      }
    } catch (error) {
      if (current === preparation) status('clone-status',error.message);
    }
  }

  async function loadSample(file) {
    const current = ++selection;
    clearSource();
    if (!file) return status('clone-status','');
    status('clone-status','Открываем запись…');
    try {
      const opened = await openVoiceSample(file);
      if (current !== selection) return opened.close();
      source = opened;
      sourceUrl = URL.createObjectURL(file);
      sourcePlayer.src = sourceUrl;
      range.hidden = false;
      startField.value = '0';
      startField.max = String(Math.floor((source.duration-4)*10)/10);
      lengthField.value = String(Math.min(currentCloud().provider==='chatterbox'?6:maxSeconds,Math.floor(source.duration*10)/10));
      get('clone-source-duration').textContent = 'Длительность записи: ' + source.duration.toLocaleString('ru-RU',{maximumFractionDigits:1}) + ' с.';
      await prepareRange();
    } catch (error) {
      if (current === selection) status('clone-status',error.message);
    }
  }

  input.addEventListener('change',() => loadSample(input.files[0]));
  get('clone-transcribe-again').addEventListener('click',async()=>{
    if(!sample)return;
    const current=preparation;
    status('clone-transcript-status','Распознаём слова выбранного отрезка…');
    try{const text=await transcribeReference(sample.preview,AbortSignal.timeout(90000));if(current===preparation&&modal.open){transcript.value=text;status('clone-transcript-status','Расшифровка готова. Сверь слова с записью.');}}
    catch(error){if(current===preparation&&modal.open)status('clone-transcript-status',error.message);}
  });
  get('play-clean-sample').addEventListener('click',() => player.play().catch(()=>{}));
  function stopMicrophone(discard = false) {
    if(discard) recordingRevision++;
    const active=microphone;
    if(!active) return;
    clearTimeout(active.limit);
    if(active.recorder.state!=='inactive') active.recorder.stop();
    if(discard) active.stream.getTracks().forEach(track=>track.stop());
  }
  record.addEventListener('click',async () => {
    if(building)return;
    if(microphone){stopMicrophone();return;}
    if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      status('clone-status','Микрофон недоступен в этом браузере. Загрузи запись файлом.');
      return;
    }
    const revision=++recordingRevision;
    record.disabled=true;
    let stream;
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:{
        channelCount:1,sampleRate:24000,autoGainControl:false,noiseSuppression:false,echoCancellation:false
      }});
      if(revision!==recordingRevision || !modal.open){
        stream.getTracks().forEach(track=>track.stop());
        return;
      }
      const media=new MediaRecorder(stream);
      const segments=[];
      const started=performance.now();
      media.addEventListener('dataavailable',event=>{if(event.data.size)segments.push(event.data);});
      media.addEventListener('error',()=>{
        stopMicrophone(true);
        status('clone-status','Запись с микрофона прервалась.');
      });
      media.addEventListener('stop',async ()=>{
        if(microphone?.recorder===media){
          clearTimeout(microphone.limit);
          microphone=undefined;
        }
        stream.getTracks().forEach(track=>track.stop());
        record.textContent='Записать с микрофона (15 сек)';
        record.disabled=input.disabled=false;
        if(revision!==recordingRevision || !modal.open)return;
        if(performance.now()-started<4000 || !segments.length){
          status('clone-status','Запиши хотя бы 4 секунды речи.');
          return;
        }
        input.value='';
        const type=media.mimeType || segments[0].type;
        const suffix=type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        await loadSample(new File(segments,'microphone.'+suffix,{type}));
      },{once:true});
      media.start();
      microphone={recorder:media,stream,limit:setTimeout(()=>stopMicrophone(),15_000)};
      input.disabled=true;
      record.textContent='Остановить запись';
      record.disabled=false;
      status('clone-status','Идёт запись. Прочитай текст подсказки. Автостоп через 15 секунд.');
    }catch(error){
      stream?.getTracks().forEach(track=>track.stop());
      if(revision===recordingRevision) status('clone-status',error.name==='NotAllowedError'
        ? 'Доступ к микрофону закрыт. Разреши его в браузере или загрузи файл.'
        : 'Не удалось открыть микрофон.');
    }finally{if(!microphone)record.disabled=false;}
  });
  for (const field of [startField,lengthField]) field.addEventListener('input',() => {
    preparation++;
    clearSample();
    status('clone-status','Примени новый отрезок, чтобы прослушать его.');
  });
  applyRange.addEventListener('click',prepareRange);
  get('use-playhead').addEventListener('click',() => {
    if (!source) return;
    const start = Math.max(0,Math.min(Number(startField.max),sourcePlayer.currentTime-source.first));
    startField.value = String(Math.floor(start*10)/10);
    prepareRange();
  });
  player.addEventListener('play',() => sourcePlayer.pause());
  sourcePlayer.addEventListener('play',() => player.pause());
  get('clone-dialog').addEventListener('close',() => {
    selection++;
    stopMicrophone(true);
    clearSource();
    form.reset();
    updateMode();
    status('clone-status','');
  });
  form.addEventListener('submit',async event => {
    event.preventDefault();
    const title = form.elements.title.value.trim();
    if (!title) {
      status('clone-status','Добавь название голоса.');
      return;
    }
    if (!sample || building || microphone || !form.elements.consent.checked) return;
    let cloud;
    const referenceText=transcript.value.trim();if(mode.value==='cloud'&&transcript.required&&!/[а-яё]/i.test(referenceText)){status('clone-status','Добавь точный русский текст образца. Для русского сценария нужен референс с русской речью.');return;}
    if(mode.value==='cloud'){
      if((transcript.required && !referenceText) || !form.elements.cloudConsent.checked)return;
      try{
        const config=configuredCloud();
        if(config.provider==='azure') throw new Error('Для HD-клона выбери Fish Audio, Replicate или Gradio. Azure доступен для готовых нейроголосов.');
        cloud={provider:config.provider,...(config.pool?{poolConsent:true}:{}),...(config.url ? {url:config.url} : {})};
      }catch(error){status('clone-status',error.message);return;}
    }
    building=true;
    const selectedSample = sample;
    submit.disabled = input.disabled = record.disabled = mode.disabled = startField.disabled = lengthField.disabled = applyRange.disabled = get('use-playhead').disabled = true;
    player.pause();
    status('clone-status','Готовим клон голоса…');
    try {
      if(cloud&&currentCloud().provider!=='chatterbox'){status('clone-status','Проверяем API выбранного сервера…');await checkCloudAvailability(currentCloud());if(!modal.open)return;}
      const profile = cloud ? undefined : await events.clone(selectedSample.pcm.slice(),message => status('clone-status',message));
      if(!modal.open)return;
      const voice = {id:'clone-' + crypto.randomUUID(),title,
        description:cloud ? 'HD-клон · '+cloudNames[cloud.provider] : 'Мой голос · на этом устройстве',
        engine:cloud ? 'cloud' : 'expressive',custom:true,source:selectedSample.preview,referenceVersion:3,profile,cloud,referenceText,match:selectedSample.match};
      await changeSavedVoice('put',voice);
      rememberVoice(voice);
      const publishRequested=get('publish-new-clone').checked;
      get('clone-dialog').close();
      setCatalog('own');
      events.select(voice);
      if(publishRequested)community.openPublish(voice);else events.compare(voice);
    } catch (error) {
      status('clone-status',error.message);
    } finally {
      building=false;
      input.disabled = record.disabled = mode.disabled = startField.disabled = lengthField.disabled = applyRange.disabled = get('use-playhead').disabled = false;
      submit.disabled = !sample;
    }
  });
  renderLibrary();
  window.addEventListener('account-change',async()=>{for(const [id,voice] of registry)if(voice.custom)registry.delete(id);try{(await ownVoices()).forEach(rememberVoice);}catch{}events.refresh();renderLibrary();});
  const initialOwner=accountState().user?.id;
  ownVoices().then(entries => {
    if(initialOwner!==accountState().user?.id)return;
    entries.forEach(rememberVoice);
    events.refresh();
    renderLibrary();
  }).catch(() => {});
}
