import {fishModel} from '../web/fish-models.js';
import {account,requireAccount} from './accounts.js';
import {currentPlan} from './plans.js';
import {metered} from './usage.js';
import {reliableGradio} from './gradio-tts.js';
import {checkReference} from './voice-reference.js';
import {qwenConditioning} from '../web/gradio-client.js';
import {storageUsage} from './assets.js';
import {body,data,json,fail,sameOrigin,throttle} from './http.js';
const validId=id=>/^[a-f0-9-]{36}$/.test(id||'');
const consentVersion='public-voice-v1';
async function model(env,id){if(!validId(id))fail('Голос не найден.',404);const voice=await env.DB.prepare('SELECT * FROM public_voices WHERE id=?').bind(id).first();if(!voice)fail('Голос удалён или недоступен.',404);return voice;}
function metadata(row,user){return {id:row.id,title:row.title,description:row.description,referenceText:row.reference_text,language:row.language,duration:row.duration,created:row.created,users:Number(row.users||0),mine:row.owner_id===user?.id,state:row.state,reference:'/api/public-voices/'+row.id+'/reference'};}
export async function recordPublicUse(env,id,userId){await env.DB.prepare("INSERT OR IGNORE INTO public_voice_users (voice_id,user_id,first_used) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM public_voices WHERE id=? AND state='public')").bind(id,userId,Date.now(),id).run();}
export async function publicVoices(request,env,url,{proxyClone}={}){
 if(!env.DB||!env.BUCKET)fail('Каталог голосов временно недоступен.',503);
 const path=url.pathname.slice('/api/public-voices'.length).split('/').filter(Boolean);
 if(!path.length&&request.method==='GET'){
  const user=await account(request,env),mine=url.searchParams.get('mine')==='1';if(mine&&!user)fail('Войди, чтобы увидеть свои публикации.',401);
  const q=(url.searchParams.get('q')||'').trim().slice(0,80),sort=url.searchParams.get('sort')==='new'?'v.created DESC':'users DESC,v.created DESC',offset=Number(url.searchParams.get('offset')||0);if(!Number.isInteger(offset)||offset<0||offset>10000)fail('Некорректная страница каталога.');
  const where=mine?'v.owner_id=?':"v.state='public'",args=mine?[user.id]:[];const result=await env.DB.prepare('SELECT v.*, (SELECT COUNT(*) FROM public_voice_users u WHERE u.voice_id=v.id) AS users FROM public_voices v WHERE '+where+" AND (?='' OR instr(lower(v.title||' '||v.description),lower(?))>0) ORDER BY "+sort+' LIMIT 31 OFFSET ?').bind(...args,q,q,offset).all();
  return json({voices:result.results.slice(0,30).map(row=>metadata(row,user)),nextOffset:result.results.length>30?offset+30:null,ranking:'Уникальные аккаунты с успешной озвучкой. Прослушивания образцов не учитываются.'});
 }
 if(!path.length&&request.method==='POST'){
  sameOrigin(request);const user=await requireAccount(request,env);await throttle(env,'publish-voice:'+user.id,5,86400);const type=request.headers.get('content-type')||'';if(!type.startsWith('multipart/form-data'))fail('Нужен WAV и описание.');const form=await new Response(await body(request,750000),{headers:{'Content-Type':type}}).formData();
  const title=String(form.get('title')||'').trim(),description=String(form.get('description')||'').trim(),referenceText=String(form.get('referenceText')||'').trim(),sourceId=String(form.get('sourceId')||'');if(form.get('publicConsent')!==consentVersion||form.get('rightsConsent')!=='yes')fail('Подтверди права и публичное использование записи.');
  if(title.length<2||title.length>80||description.length>400||referenceText.length<3||referenceText.length>1800||!/[а-яё]/i.test(referenceText)||!/^clone-[\w-]{5,100}$/.test(sourceId))fail('Добавь название, русский текст образца и корректный профиль клона.');const audio=form.get('audio');if(!(audio instanceof Blob))fail('Нужен WAV-образец.');const bytes=new Uint8Array(await audio.arrayBuffer()),duration=checkReference(bytes);
  const duplicate=await env.DB.prepare('SELECT id FROM public_voices WHERE owner_id=? AND source_id=?').bind(user.id,sourceId).first();if(duplicate)fail('Этот голос уже публиковался. Управляй им во вкладке «Мои публикации».',409);
  const count=await env.DB.prepare('SELECT COUNT(*) AS total FROM public_voices WHERE owner_id=?').bind(user.id).first();if(count.total>=currentPlan(user).clones)fail('Достигнут лимит публикаций твоего тарифа.',403);if(await storageUsage(env,user)+bytes.length>currentPlan(user).storage)fail('Недостаточно облачного места.',413);
  const id=crypto.randomUUID(),key='public-voices/'+user.id+'/'+id;await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'audio/wav'}});
  try{const inserted=await env.DB.prepare("INSERT INTO public_voices (id,owner_id,source_id,title,description,reference_text,object_key,bytes,duration,consent_version,created,updated) SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM public_voices WHERE owner_id=?)<?").bind(id,user.id,sourceId,title,description,referenceText,key,bytes.length,duration,consentVersion,Date.now(),Date.now(),user.id,currentPlan(user).clones).run();if(!inserted.meta?.changes)fail('Достигнут лимит публикаций.',403);}catch(error){await env.BUCKET.delete(key);throw error;}
  return json({voice:metadata({...await model(env,id),users:0},user)},201);
 }
 if(path[0]==='reports'&&request.method==='GET'){const admin=await requireAccount(request,env);if(!env.ADMIN_USER_ID||admin.id!==env.ADMIN_USER_ID)fail('Только владелец сервиса.',403);const reports=await env.DB.prepare("SELECT r.voice_id,r.reason,r.created,v.title,v.state FROM public_voice_reports r JOIN public_voices v ON v.id=r.voice_id WHERE r.state='new' ORDER BY r.created DESC LIMIT 50").all();return json({reports:reports.results});}
 const voice=await model(env,path[0]),user=await account(request,env),owner=voice.owner_id===user?.id,admin=Boolean(env.ADMIN_USER_ID&&user?.id===env.ADMIN_USER_ID);
 if(voice.state!=='public'&&!owner&&!admin)fail('Автор снял голос с публикации.',410);
 if(path.length===1&&request.method==='GET')return json({voice:metadata({...voice,users:(await env.DB.prepare('SELECT COUNT(*) AS total FROM public_voice_users WHERE voice_id=?').bind(voice.id).first()).total},user)});
 if(path[1]==='reference'&&request.method==='GET'){
  const audio=await env.BUCKET.get(voice.object_key);if(!audio)fail('Образец недоступен.',410);return new Response(audio.body,{headers:{'Content-Type':'audio/wav','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Content-Disposition':'inline; filename="voice-reference.wav"'}});
 }
 if(path.length===1&&request.method==='PATCH'){
  sameOrigin(request);if(!owner&&!admin)fail('Этим голосом управляет его автор.',403);const input=await data(request);
  if(Object.hasOwn(input,'referenceText')){
   const transcript=String(input.referenceText||'').trim();if(transcript.length<3||transcript.length>1800||!/[а-яё]/i.test(transcript))fail('Напиши точный русский текст записи: от 3 до 1 800 символов.');
   await env.DB.prepare('UPDATE public_voices SET reference_text=?,updated=? WHERE id=?').bind(transcript,Date.now(),voice.id).run();return json({ok:true,referenceText:transcript});
  }
  if(!['public','unlisted','blocked'].includes(input.state)||input.state==='blocked'&&!admin||voice.state==='blocked'&&!admin)fail('Это действие недоступно.',403);await env.DB.prepare('UPDATE public_voices SET state=?,updated=? WHERE id=?').bind(input.state,Date.now(),voice.id).run();return json({ok:true,state:input.state});
 }
 if(path[1]==='reference'&&request.method==='PUT'){
  sameOrigin(request);if(!owner)fail('Заменить образец может только автор голоса.',403);
  const type=request.headers.get('content-type')||'';if(!type.startsWith('multipart/form-data'))fail('Нужен WAV и текст записи.');
  const form=await new Response(await body(request,750000),{headers:{'Content-Type':type}}).formData();
  const transcript=String(form.get('referenceText')||'').trim(),file=form.get('audio');
  if(transcript.length<3||transcript.length>1800||!/[а-яё]/i.test(transcript)||!(file instanceof Blob))fail('Загрузи чистый WAV и точный русский текст записи.');
  const bytes=new Uint8Array(await file.arrayBuffer()),duration=checkReference(bytes);
  if(await storageUsage(env,user)-voice.bytes+bytes.length>currentPlan(user).storage)fail('Недостаточно облачного места.',413);
  const key='public-voices/'+voice.owner_id+'/'+voice.id+'/'+crypto.randomUUID();
  await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'audio/wav'}});
  try{await env.DB.prepare('UPDATE public_voices SET object_key=?,bytes=?,duration=?,reference_text=?,updated=? WHERE id=?').bind(key,bytes.length,duration,transcript,Date.now(),voice.id).run();}
  catch(error){await env.BUCKET.delete(key);throw error;}
  await env.BUCKET.delete(voice.object_key).catch(()=>{});
  return json({ok:true,duration,referenceText:transcript});
 }
 if(path[1]==='report'&&request.method==='POST'){
  sameOrigin(request);const reporter=await requireAccount(request,env);await throttle(env,'report-voice:'+reporter.id,5,86400);const input=await data(request);const reason=String(input.reason||'').trim();if(reason.length<5||reason.length>1000)fail('Опиши причину жалобы: 5–1 000 символов.');await env.DB.prepare('INSERT INTO public_voice_reports (voice_id,user_id,reason,created) VALUES (?,?,?,?) ON CONFLICT(voice_id,user_id) DO UPDATE SET reason=excluded.reason,created=excluded.created').bind(voice.id,reporter.id,reason,Date.now()).run();return json({ok:true,message:'Жалоба сохранена для проверки.'});
 }
 if(path[1]==='tts'&&request.method==='POST'){
  sameOrigin(request);const listener=await requireAccount(request,env);await throttle(env,'public-tts:'+listener.id,60,3600);const input=await data(request);if(typeof input.text!=='string'||!input.text.trim()||input.text.length>500)fail('Текст фрагмента — от 1 до 500 символов.');const fish=input.provider==='fish'||input.provider==='hosted'&&Boolean(env.FISH_API_KEY);if(!fish&&input.provider!=='chatterbox'&&qwenConditioning(voice.reference_text,voice.duration).xvectorOnly)fail('Текст образца не соответствует его длительности. Qwen может выдать набор слогов: автору голоса нужно открыть «Библиотека → Мои публикации → Исправить текст» и записать дословно всё, что звучит в образце. Токены не списаны.',422);const sample=await env.BUCKET.get(voice.object_key);if(!sample)fail('Авторский образец недоступен.',410);const reference=new Uint8Array(await new Response(sample.body).arrayBuffer());checkReference(reference);
  const form=new FormData();form.append('audio',new Blob([reference],{type:'audio/wav'}),'reference.wav');form.append('referenceText',voice.reference_text);form.append('text',input.text);form.append('preset',input.provider==='chatterbox'?'chatterbox-v3':'qwen-official');form.append('allowPool','yes');form.append('publicVoiceId',voice.id);
  if(input.provider==='fish')form.append('fishModel',fishModel(input.model));const headers=new Headers(request.headers);headers.delete('Content-Type');const prepared=new Request(request.url,{method:'POST',headers,body:form,signal:request.signal});
  const result=await metered(prepared,env,async bounded=>{if(fish){const proxyHeaders=new Headers(bounded.headers);if(input.provider!=='fish')proxyHeaders.set('Authorization','Bearer '+env.FISH_API_KEY);const target=new URL(url);target.pathname='/api/clone/fish';return proxyClone(new Request(bounded,{headers:proxyHeaders}),target);}return reliableGradio(await bounded.formData(),env,request.signal);},{reference:true,hd:Boolean(fish&&input.provider!=='fish')});
  if(result.ok&&/^audio\//i.test(result.headers.get('content-type')||''))await recordPublicUse(env,voice.id,listener.id).catch(()=>{});return result;
 }
 fail('Метод каталога не найден.',405);
}
