import {signedIn,cloudList,cloudRead,cloudSave,cloudDelete,cloudVersions} from './account.js';
const get = id => document.getElementById(id);
let database;

function openDatabase() {
  if (!database) {
    database = new Promise((resolve,reject) => {
      const request = indexedDB.open('golosovaya-projects',1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('projects',{keyPath:'id'});
        request.result.createObjectStore('audio');
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close();
          database = undefined;
        };
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
    }).catch(error => {
      database = undefined;
      throw error;
    });
  }
  return database;
}

async function readProjects() {
  if(signedIn())return (await cloudList('project')).map(file=>({...file.metadata,_cloudRevision:file.revision,folder:file.folder}));
  const db = await openDatabase();
  return new Promise((resolve,reject) => {
    const request = db.transaction('projects').objectStore('projects').getAll();
    request.onsuccess = () => resolve(request.result.sort((a,b) => b.updated-a.updated));
    request.onerror = () => reject(request.error);
  });
}

async function readAudio(id) {
  if(signedIn())return (await cloudRead(id)).audio;
  const db = await openDatabase();
  return new Promise((resolve,reject) => {
    const request = db.transaction('audio').objectStore('audio').get(id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function writeProject(project,{audio,remove} = {}) {
  if(signedIn()){
    if(remove)return cloudDelete(project.id);
    if(!audio&&project.hasAudio)audio=(await cloudRead(project.id)).audio;
    return cloudSave(project.id,'project',project.name,{project,audio},{expectedRevision:project._expectedRevision,folder:project.folder||''});
  }
  const db = await openDatabase();
  return new Promise((resolve,reject) => {
    const tx = db.transaction(['projects','audio'],'readwrite');
    if (remove) {
      tx.objectStore('projects').delete(project.id);
      tx.objectStore('audio').delete(project.id);
    } else {
      tx.objectStore('projects').put(project);
      if (audio) tx.objectStore('audio').put(audio,project.id);
    }
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}

function status(id,message) {
  const element = get(id);
  element.textContent = message;
  element.hidden = !message;
}

function button(text,click) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'outline-button';
  element.textContent = text;
  element.addEventListener('click',click);
  return element;
}

export function initializeProjects(editor) {
  const dialog = get('project-dialog');
  let current;
  let openedRevision;
  let listed = [];
  let listing = 0;
  let saving = false;
  let opening = false;
  let snapshot;

  function canSwitch(draft) {
    if (editor.busy() || opening) return false;
    const active = listed.find(project => project.id === current);
    const currentDraft = editor.draft();
    const unchanged = active && JSON.stringify(currentDraft) === JSON.stringify(active.draft);
    return unchanged || editor.confirmSwitch(draft);
  }

  async function refresh() {
    const revision = ++listing;
    const list = get('projects-list');
    try {
      const projects = await readProjects();
      if (revision !== listing) return;
      listed = projects;
      const query=get('project-search').value.trim().toLowerCase();const folder=get('project-folder-filter').value.trim().toLowerCase();
      const children = projects.filter(project=>(!query||(project.name+' '+project.draft.script).toLowerCase().includes(query))&&(!folder||(project.folder||'').toLowerCase().includes(folder))).map(project => {
        const row = document.createElement('article');
        row.className = 'history-card';
        const header = document.createElement('div');
        const name = document.createElement('h3');
        name.textContent = project.name;
        const detail = document.createElement('p');
        detail.textContent = new Date(project.updated).toLocaleDateString('ru-RU') +
          (project.hasAudio ? ' · Сценарий и дорожка' : ' · Сценарий')+(project.folder?' · '+project.folder:'');
        header.append(name,detail);
        const actions = document.createElement('div');
        actions.className = 'entry-actions';
        actions.append(button('Открыть',() => {
          if (!canSwitch(project.draft)) return;
          current = project.id;openedRevision=project._cloudRevision;
          editor.open(project);
        }));
        if (project.hasAudio) actions.append(button('Открыть дорожку',async event => {
          if (!canSwitch(project.draft)) return;
          const control = event.currentTarget;
          opening = control.disabled = true;
          try {
            const take = await readAudio(project.id);
            if (!take) throw new Error('missing-audio');
            if (editor.busy()) return;
            current = project.id;openedRevision=project._cloudRevision;
            editor.openAudio({...project,take});
          } catch { status('projects-status','Не удалось открыть дорожку проекта.'); }
          finally { opening = control.disabled = false; }
        }));
        if(signedIn())actions.append(button('Версии',async()=>{try{const result=await cloudVersions(project.id);const list=get('project-versions-list');list.replaceChildren();if(!result.versions.length)list.textContent='Предыдущих версий пока нет.';for(const version of result.versions){const control=button('Версия '+version.revision+' · открыть как копию',async()=>{try{const saved=await cloudRead(project.id,{version:version.revision});current=undefined;openedRevision=undefined;const copy={...saved.project,id:undefined,draft:{...saved.project.draft,projectId:undefined}};get('project-versions-dialog').close();if(saved.audio)editor.openAudio({...copy,take:saved.audio});else editor.open(copy);}catch(error){list.textContent=error.message;}});list.append(control);}get('project-versions-dialog').showModal();}catch(error){status('projects-status',error.message);}}));
        actions.append(button('Удалить',async () => {
          if (!window.confirm('Удалить сохранённый проект «' + project.name + '»?')) return;
          try {
            await writeProject(project,{remove:true});
            if (current === project.id) {
              current = undefined;
              editor.saveDraft();
            }
            await refresh();
          } catch { status('projects-status','Не удалось удалить проект.'); }
        }));
        row.append(header,actions);
        return row;
      });
      list.replaceChildren(...children);
      status('projects-status',children.length ? '' : 'Здесь появятся сохранённые сценарии.');
    } catch {
      if (revision === listing) status('projects-status','Хранилище проектов недоступно в этом браузере.');
    }
  }

  async function openDialog(includeAudio) {
    if (editor.busy() || saving || dialog.open) return;
    const draft = editor.draft();
    if (!draft.script.trim()) {
      editor.empty();
      return;
    }
    await refresh();
    if (editor.busy() || saving || dialog.open) return;
    const active = listed.find(project => project.id === current);
    snapshot = {draft:editor.draft(),take:editor.take(),active};
    get('project-name').value = active?.name || '';get('project-folder').value=active?.folder||'';
    get('project-audio-field').hidden = !snapshot.take;
    get('project-audio').checked = includeAudio && Boolean(snapshot.take);
    get('project-copy').hidden = !active;
    status('project-dialog-status','');
    dialog.showModal();
  }

  async function save(copy) {
    if (saving || !snapshot || !get('project-form').reportValidity()) return;
    const name = get('project-name').value.trim();
    if (!name) return status('project-dialog-status','Введи название проекта.');
    const active = copy ? undefined : snapshot.active;
    const id = active?.id || crypto.randomUUID();
    const audio = get('project-audio').checked ? snapshot.take : undefined;
    const hasAudio = Boolean(audio || active?.hasAudio);
    const project = {id,name,folder:get('project-folder').value.trim(),_expectedRevision:active?(openedRevision??active._cloudRevision):0,updated:Date.now(),hasAudio,draft:{...snapshot.draft,projectId:id}};
    saving = true;
    get('project-submit').disabled = get('project-copy').disabled = true;
    try {
      const response=await writeProject(project,{audio});openedRevision=response?.revision;
      current = id;
      editor.saveDraft();
      dialog.close();
      await refresh();
      editor.saved(name);
    } catch(error) { status('project-dialog-status',error.message||'Не удалось сохранить проект.'); }
    finally {
      saving = false;
      get('project-submit').disabled = get('project-copy').disabled = false;
    }
  }

  window.addEventListener('account-change',()=>{current=undefined;openedRevision=undefined;get('projects-list').replaceChildren();get('project-search').value='';get('project-folder-filter').value='';refresh();});
  get('project-search').addEventListener('input',refresh);get('project-folder-filter').addEventListener('input',refresh);
  get('new-project').addEventListener('click',() => {
    if (!canSwitch({script:'',dictionary:''})) return;
    current = undefined;
    editor.create();
  });
  get('save-project').addEventListener('click',() => openDialog(false));
  get('save-project-result').addEventListener('click',() => openDialog(true));
  get('project-form').addEventListener('submit',event => {
    event.preventDefault();
    save(false);
  });
  get('project-copy').addEventListener('click',() => save(true));
  dialog.addEventListener('cancel',event => { if (saving) event.preventDefault(); });
  return {
    refresh,
    setCurrent:id => { current = typeof id === 'string' ? id : undefined; },
    current:() => current
  };
}
