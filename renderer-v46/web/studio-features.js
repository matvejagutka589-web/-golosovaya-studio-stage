import {initializeBatchTools} from './batch-tools.js';
import {findVoice} from './library.js';
import {api,accountState,cloudList,cloudRead,cloudSave} from './account.js';
import {cloudVersions} from './cloud-storage.js';
import {normalizeRussian} from './russian-text.js';
import {stripSpeechTags} from './speech-effects.js';
import {captionCues,makeAss,buildMontageZip,pronunciationRules,normalizedSpeech,speakerText} from './montage.js';
import {makeWav} from './wav.js';
const get=id=>document.getElementById(id);
const setMessage=(id,message)=>{get(id).textContent=message;};
const download=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);};
export function parseBatch(text){
 text=text.replace(/^\ufeff/,'');const csv=/^\s*"?(title|название)"?\s*[,;]/i.test(text);
 if(!csv)return text.split(/\r?\n---+\s*\r?\n/).map((script,index)=>({name:'История '+(index+1),script:script.trim()})).filter(item=>item.script);
 const delimiter=text.split(/\r?\n/)[0].includes(';')?';':',';const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(c===delimiter&&!quoted){row.push(cell);cell='';}else if(c==='\n'&&!quoted){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';}else cell+=c;}
 if(cell||row.length){row.push(cell);rows.push(row);}if(quoted)throw new Error('В CSV не закрыты кавычки.');if(rows[0]?.length!==2||!/^text$|^текст$/i.test(rows[0][1].trim()))throw new Error('CSV должен содержать две колонки: title,text или название;текст.');
 return rows.slice(1).filter(row=>row.some(cell=>cell.trim())).map((row,index)=>{if(row.length!==2)throw new Error('Проверь количество колонок CSV в строке '+(index+2)+'.');return {name:(row[0]||'История '+(index+1)).trim().slice(0,80),script:(row[1]||'').trim()};});
}

export async function loadDashboard(){
 const status=get('admin-status');status.textContent='Обновляем цифры…';
 try{
  const result=await api('/api/admin?days='+get('admin-days').value),cards=get('admin-stats');cards.replaceChildren();
  for(const [title,value,description] of [
   ['Посетители',result.overview.visits,'Открыли сайт с этого устройства'],
   ['Попробовали озвучку',result.overview.tried,'Получили готовое аудио'],
   ['Создали аккаунт',result.overview.signups,'Зарегистрировались'],
   ['Заявки на тариф',result.overview.leads,'Оставили почту']
  ]){const article=document.createElement('article'),label=document.createElement('p'),number=document.createElement('strong'),hint=document.createElement('small');article.className='card';label.textContent=title;number.textContent=Number(value).toLocaleString('ru-RU');hint.textContent=description;article.append(label,number,hint);cards.append(article);}
  const funnel=get('admin-funnel');funnel.replaceChildren();const entries=[...result.funnel].sort((a,b)=>(b.lead||0)-(a.lead||0)||(b.visit||0)-(a.visit||0));
  for(const row of entries){const line=document.createElement('div'),name=document.createElement('strong'),values=document.createElement('span');line.className='admin-source-row';name.textContent=row.campaign==='direct'?'Без рекламной метки':row.campaign==='tiktok'?'TikTok без названия ролика':row.campaign;values.textContent='Посетители '+(row.visit||0)+' · проба '+(row.ready||0)+' · заявки '+(row.lead||0);line.append(name,values);funnel.append(line);}if(!entries.length){const empty=document.createElement('p');empty.textContent='Пока нет данных за выбранный период. Скопируй ссылку выше и добавь в рекламу.';funnel.append(empty);}
  const rows=get('admin-providers');rows.replaceChildren();for(const row of result.providers){const p=document.createElement('p');p.textContent=row.provider+' · '+row.state+' · '+row.total+' запросов · '+(row.cost||0).toFixed(3)+' $ ориентировочных расходов';rows.append(p);}
  const events=get('admin-events');events.replaceChildren();for(const row of result.events){const p=document.createElement('p');p.textContent=row.campaign+' · '+row.event+' · '+row.total;events.append(p);}
  status.textContent='Данные за '+result.days+' дней. Посетители и пробы считаются по устройству, поэтому цифры примерные. Заявки и регистрации — по сохранённым записям.';
  await loadWaitlist();window.dispatchEvent(new CustomEvent('admin-loaded'));
 }catch(error){status.textContent=error.message;}
}
function campaignUrl(){const input=get('admin-campaign-name');const clean=input.value.trim().replace(/[^a-zA-Z0-9_-]/g,'_').replace(/_+/g,'_').slice(0,60)||'video_1';const url=new URL('/tiktok',location.origin);url.searchParams.set('utm_source','tiktok');url.searchParams.set('utm_campaign',clean);get('admin-campaign-link').value=url.href;return url.href;}

let waitlistNext=null;
async function loadWaitlist(append=false){
 const status=get('waitlist-admin-status');try{
  const offset=append?waitlistNext:0;if(append&&offset===null)return;
  const data=await api('/api/admin/waitlist?offset='+offset);
  const total=data.counts.reduce((sum,row)=>sum+row.total,0),newCount=data.counts.filter(row=>row.status==='new').reduce((sum,row)=>sum+row.total,0);
  const byPlan=Object.fromEntries(['creator','pro'].map(plan=>[plan,data.counts.filter(row=>row.plan===plan).reduce((sum,row)=>sum+row.total,0)]));
  get('waitlist-summary').textContent='Всего '+total+' · Новых '+newCount+' · Автор '+byPlan.creator+' · Pro '+byPlan.pro;
  const inbox=get('waitlist-inbox');if(!append)inbox.replaceChildren();
  for(const row of data.rows){const item=document.createElement('div');item.className='waitlist-row';const details=document.createElement('div'),email=document.createElement('strong'),meta=document.createElement('span'),button=document.createElement('button');email.textContent=row.email;meta.textContent=(row.plan==='pro'?'Pro':'Автор')+' · '+new Date(row.created).toLocaleString('ru-RU')+' · '+(row.campaign||'direct')+' · '+row.currency;details.append(email,meta);button.type='button';button.textContent=row.status==='contacted'?'Связался ✓':'Отметить: связался';button.addEventListener('click',async()=>{button.disabled=true;try{await api('/api/admin/waitlist/status',{method:'POST',body:JSON.stringify({email:row.email,plan:row.plan,status:row.status==='contacted'?'new':'contacted'})});await loadWaitlist();}catch(error){status.textContent=error.message;}finally{button.disabled=false;}});item.append(details,button);inbox.append(item);}
  waitlistNext=data.nextOffset;get('waitlist-more').hidden=waitlistNext===null;status.textContent=total?'Заявки сохранены в базе. Повторные заявки на тот же тариф не считаются дважды.':'Заявок пока нет.';
 }catch(error){status.textContent=error.message;}
}
export function initializeStudioFeatures(editor){
 let recipes=[],batch=[],stopped=false,running=false;
 const localKey=()=> 'golosovaya-recipes:'+(accountState().user?.id||'guest');
 async function refreshRecipes(){try{recipes=accountState().user?(await cloudList('recipe')).map(file=>({id:file.id,name:file.name,settings:file.metadata.settings})):JSON.parse(localStorage.getItem(localKey())||'[]');get('recipe-select').replaceChildren(new Option('Мой стиль канала',''));for(const recipe of recipes)get('recipe-select').add(new Option(recipe.name,recipe.id));}catch(error){setMessage('recipe-status',error.message);}}
 get('recipe-save').addEventListener('click',()=>get('recipe-dialog').showModal());
 get('recipe-form').addEventListener('submit',async event=>{event.preventDefault();const name=get('recipe-name').value.trim();if(!name)return;const {script,projectId,...settings}=editor.draft();const recipe={id:'recipe-'+crypto.randomUUID(),name,settings};try{if(accountState().user)await cloudSave(recipe.id,'recipe',name,settings);else{const current=JSON.parse(localStorage.getItem(localKey())||'[]');current.push(recipe);localStorage.setItem(localKey(),JSON.stringify(current.slice(-20)));}get('recipe-dialog').close();await refreshRecipes();setMessage('recipe-status','Стиль канала сохранён.');}catch(error){setMessage('recipe-dialog-status',error.message);}});
 get('recipe-select').addEventListener('change',()=>{const recipe=recipes.find(item=>item.id===get('recipe-select').value);if(!recipe)return;if(recipe.settings.voiceIds?.some(id=>!findVoice(id))){setMessage('recipe-status','Голос из этого стиля недоступен. Выбери актуальный голос и сохрани новый стиль.');return;}editor.applyDraft({...editor.draft(),...recipe.settings,script:editor.draft().script,projectId:editor.draft().projectId});editor.saveDraft();setMessage('recipe-status','Применён стиль «'+recipe.name+'».');});
 get('pronunciation-preview').addEventListener('click',()=>{get('normalization-text').textContent=normalizedSpeech(stripSpeechTags(editor.draft().script),pronunciationRules(editor.draft().dictionary||''));get('normalization-dialog').showModal();});
 initializeBatchTools(editor,parseBatch,download);
 const player=get('player');player.addEventListener('timeupdate',()=>{const take=editor.take();if(!take)return;const cue=captionCues(take).find(cue=>player.currentTime>=cue.from&&player.currentTime<=cue.to);get('subtitle-live-text').textContent=cue?.text||' ';});
 get('subtitle-style').addEventListener('change',()=>{get('vertical-preview').dataset.style=get('subtitle-style').value;const take=editor.take();if(take){take.subtitleStyle=get('subtitle-style').value;editor.changed();}editor.saveDraft();});
 get('download-ass').addEventListener('click',()=>{const take=editor.take();if(take)download(makeAss(take,get('subtitle-style').value),'golosovaya.ass');});
 get('edit-subtitles').addEventListener('click',()=>{const take=editor.take();if(!take)return;const list=get('subtitle-rows');list.replaceChildren();for(const [i,cue] of captionCues(take).entries()){const row=document.createElement('div');row.className='subtitle-row';for(const [field,value] of [['from',cue.from],['to',cue.to],['text',cue.text]]){const input=document.createElement('input');input.dataset.field=field;input.type=field==='text'?'text':'number';input.value=field==='text'?value:value.toFixed(3);input.setAttribute('aria-label',(field==='from'?'Начало':field==='to'?'Конец':'Текст')+' субтитра '+(i+1));if(field!=='text'){input.min=0;input.step=.001;}else input.maxLength=160;row.append(input);}list.append(row);}get('subtitle-dialog').showModal();});
 get('subtitle-form').addEventListener('submit',event=>{event.preventDefault();const take=editor.take();if(!take)return;const rows=[...get('subtitle-rows').children].map(row=>({from:Number(row.querySelector('[data-field=from]').value),to:Number(row.querySelector('[data-field=to]').value),text:row.querySelector('[data-field=text]').value.trim()}));let last=0;for(const row of rows){if(row.from<last||row.to<=row.from||row.to>player.duration+.2||!row.text){setMessage('subtitle-status','Проверь порядок, текст и длительность субтитров.');return;}last=row.to;}take.subtitleCues=rows;editor.changed();get('subtitle-dialog').close();});
 get('align-subtitles').addEventListener('click',async()=>{const take=editor.take();if(!take)return;if(!accountState().alignmentReady){setMessage('subtitle-tools-status','Точное выравнивание ещё не подключено. Доступен ручной редактор.');return;}get('align-subtitles').disabled=true;try{const audio=await editor.render(take);const form=new FormData();form.append('file',makeWav(audio),'track.wav');form.append('text',stripSpeechTags(take.script));form.append('language','ru');const result=await api('/api/align',{method:'POST',body:form});const groups=[];for(let i=0;i<result.words.length;i+=6){const words=result.words.slice(i,i+6);groups.push({from:words[0].start,to:words.at(-1).end,text:words.map(word=>word.word).join(' ')});}take.subtitleCues=groups;editor.changed();setMessage('subtitle-tools-status','Слова выровнены по готовому аудио.');}catch(error){setMessage('subtitle-tools-status',error.message);}finally{get('align-subtitles').disabled=false;}});
 get('admin-refresh').addEventListener('click',loadDashboard);get('admin-days').addEventListener('change',loadDashboard);get('admin-campaign-name').addEventListener('input',campaignUrl);get('admin-campaign-copy').addEventListener('click',async()=>{const link=campaignUrl();try{await navigator.clipboard.writeText(link);get('admin-campaign-status').textContent='Ссылка скопирована. Добавь её в описание профиля или рекламный пост.';}catch{get('admin-campaign-link').select();get('admin-campaign-status').textContent='Ссылка выделена — скопируй её вручную.';}});campaignUrl();get('waitlist-more').addEventListener('click',()=>loadWaitlist(true));
 window.addEventListener('account-change',()=>{stopped=true;refreshRecipes();});refreshRecipes();
}
