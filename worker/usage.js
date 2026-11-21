import {operationalAlert} from './release.js';
import {grantReferral} from './rewards.js';
import {account,requireAccount} from './accounts.js';
import {currentPlan,periodFor} from './plans.js';
import {json,fail,hash,random,ipKey,changed,body,sameOrigin,data} from './http.js';
export async function refund(env,id){await env.DB.batch([env.DB.prepare("UPDATE token_buckets SET used=MAX(0,used-(SELECT tokens FROM generation_usage WHERE id=?)) WHERE (user_id,period) IN (SELECT user_id,period FROM generation_usage WHERE id=? AND state='pending')").bind(id,id),env.DB.prepare("UPDATE generation_usage SET state='failed' WHERE id=? AND state='pending'").bind(id)]);}
export async function clearStale(env,owner){const now=Date.now();const stale=await env.DB.prepare("SELECT id FROM generation_usage WHERE user_id=? AND state='pending' AND (created<? OR (provider='qwen' AND created<?)) LIMIT 12").bind(owner,now-240000,now-120000).all();for(const row of stale.results)await refund(env,row.id);}
export async function metered(request,env,run,{hd=false,reference=false}={}){
 reference=reference||hd;
 sameOrigin(request);if(!env.DB)fail('Учёт генераций временно недоступен.',503);
 let text,bytes,referenceForm;const raw=await body(request,reference?750000:8192);const prepared=new Request(request.url,{method:request.method,headers:request.headers,body:raw,signal:request.signal});
 if(reference){try{referenceForm=await new Response(raw,{headers:{'Content-Type':request.headers.get('content-type')||''}}).formData();text=referenceForm.get('text');}catch{fail('Некорректный WAV-запрос.');}}
 else{try{text=JSON.parse(new TextDecoder().decode(raw)).text;}catch{fail('Некорректный запрос генерации.');}}
 if(typeof text!=='string'||!text.trim()||text.length>600)fail('Проверь текст фрагмента.');
 const user=await account(request,env);if(hd&&!user)fail('Войди в аккаунт для HD-клона.',401);if(hd&&currentPlan(user).id==='free')fail('HD-клон доступен на тарифах Автор и Pro.',403);
 const expectedOwner=request.headers.get('x-account-id');if(expectedOwner&&expectedOwner!==(user?.id||'guest'))fail('Аккаунт изменился. Генерация остановлена.',409);
 const owner=user?.id||'guest:'+await ipKey(request);const period=user?periodFor(user):'trial:'+new Date().toISOString().slice(0,10);const quota=user?currentPlan(user).tokens:600;
 const key=request.headers.get('x-generation-id');if(!/^[a-zA-Z0-9_-]{8,100}$/.test(key||''))fail('Не указан идентификатор генерации. Обнови страницу.');
 const fingerprint=reference?await hash(JSON.stringify({text,...(referenceForm.get('fishModel')?{fishModel:referenceForm.get('fishModel')}:{}),...(referenceForm.get('publicVoiceId')?{publicVoiceId:referenceForm.get('publicVoiceId')}:{}),referenceText:referenceForm.get('referenceText'),audio:await hash(await referenceForm.get('audio').arrayBuffer())})):await hash(new TextDecoder().decode(raw));
 const orphaned=await env.DB.prepare("SELECT id FROM generation_usage WHERE state='pending' AND created<? LIMIT 10").bind(Date.now()-240000).all();for(const row of orphaned.results)await refund(env,row.id);
 await clearStale(env,owner);
 const previous=await env.DB.prepare('SELECT * FROM generation_usage WHERE user_id=? AND request_key=?').bind(owner,key).first();
 if(previous){if(previous.fingerprint!==fingerprint)fail('Параметры повторного запроса изменились.',409);if(previous.state==='ready'&&previous.audio_key&&env.BUCKET){const cached=await env.BUCKET.get(previous.audio_key);if(cached)return new Response(cached.body,{headers:{'Content-Type':previous.content_type,'Cache-Control':'no-store','X-Generation-Id':previous.id,'X-Token-Cost':'0'}});}if(previous.state==='pending')fail('Этот фрагмент ещё генерируется. Подожди или открой кабинет.',409);if(previous.state==='failed')await env.DB.prepare('UPDATE generation_usage SET request_key=request_key||? WHERE id=? AND state=?').bind('-'+previous.id,previous.id,'failed').run();else fail('Сохранённый фрагмент больше недоступен. Начни новую генерацию.',409);}
 const jobId=request.headers.get('x-job-id')||null;const segmentId=request.headers.get('x-segment-id')||key;
 if(jobId&&(!user||!await env.DB.prepare('SELECT id FROM studio_jobs WHERE user_id=? AND id=?').bind(owner,jobId).first()))fail('Задание не принадлежит аккаунту.',403);
 const tokens=Array.from(text).length*(hd?3:1),id=crypto.randomUUID();
 const startOfDay=Math.floor(Date.now()/86400000)*86400000;const usdLimit=Math.min(10000,Math.max(.01,Number(env.DAILY_TTS_BUDGET_USD)||5));const charLimit=Math.min(100000000,Math.max(1000,Number(env.DAILY_TTS_CHARACTER_LIMIT)||1000000));const concurrent=Math.min(100,Math.max(1,Number(env.GLOBAL_TTS_CONCURRENCY)||20));const projected=(hd?new TextEncoder().encode(text).length*(Number(env.FISH_USD_PER_MILLION_BYTES)||15):env.AZURE_SPEECH_KEY?Array.from(text).length*(Number(env.AZURE_USD_PER_MILLION_CHARS)||16):0)/1000000;
 await env.DB.prepare('INSERT OR IGNORE INTO token_buckets (user_id,period) VALUES (?,?)').bind(owner,period).run();
 const batch=await env.DB.batch([
 env.DB.prepare("INSERT INTO generation_usage (id,user_id,request_key,fingerprint,period,tokens,created,title,estimated_cost) SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT used+?<=?+bonus FROM token_buckets WHERE user_id=? AND period=?) AND (SELECT COUNT(*) FROM generation_usage WHERE user_id=? AND state='pending')<2 AND (SELECT COUNT(*) FROM generation_usage WHERE state='pending')<? AND (SELECT COALESCE(SUM(estimated_cost),0) FROM generation_usage WHERE created>=? )+?<=? AND (SELECT COALESCE(SUM(tokens),0) FROM generation_usage WHERE created>=? )+?<=?").bind(id,owner,key,fingerprint,period,tokens,Date.now(),text.slice(0,80),projected,tokens,quota,owner,period,owner,concurrent,startOfDay,projected,usdLimit,startOfDay,tokens,charLimit),
 env.DB.prepare('UPDATE token_buckets SET used=used+? WHERE user_id=? AND period=? AND EXISTS (SELECT 1 FROM generation_usage WHERE id=?)').bind(tokens,owner,period,id)
 ]);
 if(!changed(batch[0])){const active=await env.DB.prepare("SELECT COUNT(*) AS count FROM generation_usage WHERE user_id=? AND state='pending'").bind(owner).first();if(active.count>=2)fail('Дождись завершения текущей озвучки.',429);const global=await env.DB.prepare("SELECT COALESCE(SUM(estimated_cost),0) AS cost,COALESCE(SUM(tokens),0) AS tokens FROM generation_usage WHERE created>=? ").bind(startOfDay).first();if(global.cost+projected>usdLimit||global.tokens+tokens>charLimit){await operationalAlert(env,'daily-budget','Достигнут суточный лимит оценки расходов или токенов студии.');fail('Достигнут суточный лимит студии. Попробуй позже; баланс не списан.',503);}const total=await env.DB.prepare("SELECT COUNT(*) AS count FROM generation_usage WHERE state='pending'").first();if(total.count>=concurrent)fail('Студия загружена. Попробуй через минуту; баланс не списан.',429);fail(user?'Токены закончились. Выбери тариф или дождись обновления баланса.':'Пробные 600 токенов на сегодня закончились. Создай аккаунт и получи 5 000 токенов в месяц.',402);}
 const provider=hd?'fish':referenceForm?.get('preset')==='qwen-official'?'qwen':referenceForm?.get('preset')?'chatterbox':reference?'clone':(env.AZURE_SPEECH_KEY?'azure':'edge');
 await env.DB.prepare('UPDATE generation_usage SET job_id=?,segment_id=?,provider=? WHERE id=?').bind(jobId,segmentId,provider,id).run();
 if(jobId)await env.DB.prepare("INSERT INTO job_segments (user_id,job_id,id,state,generation_id) VALUES (?,?,?,'running',?) ON CONFLICT(user_id,job_id,id) DO UPDATE SET state='running',generation_id=excluded.generation_id").bind(owner,jobId,segmentId,id).run();
 const started=Date.now();
 try{
  const response=await run(prepared);if(!response.ok){await refund(env,id);return response;}
  if(!/^audio\//.test(response.headers.get('content-type')||'')){await refund(env,id);return response;}
  bytes=await body(response,16000000);if(bytes.length<44)throw new Error('Движок вернул пустое аудио.');
  const type=response.headers.get('content-type');let audioKey=null;
  if(env.BUCKET){audioKey='generations/'+owner+'/'+id;await env.BUCKET.put(audioKey,bytes,{httpMetadata:{contentType:type}});}
  await env.DB.prepare("UPDATE generation_usage SET state='ready',audio_key=?,content_type=? WHERE id=? AND state='pending'").bind(audioKey,type,id).run();
  await env.DB.prepare('UPDATE generation_usage SET elapsed=?,estimated_cost=? WHERE id=?').bind(Date.now()-started,(hd?new TextEncoder().encode(text).length*Number(env.FISH_USD_PER_MILLION_BYTES||15):env.AZURE_SPEECH_KEY?Array.from(text).length*Number(env.AZURE_USD_PER_MILLION_CHARS||16):0)/1000000,id).run();
  if(jobId)await env.DB.prepare("UPDATE job_segments SET state='ready' WHERE user_id=? AND job_id=? AND id=?").bind(owner,jobId,segmentId).run();
  if(env.BUCKET){const older=await env.DB.prepare("SELECT id,audio_key FROM generation_usage WHERE user_id=? AND audio_key IS NOT NULL AND (job_id IS NULL OR created<?) ORDER BY created DESC LIMIT 12 OFFSET 20").bind(owner,Date.now()-30*86400000).all();for(const old of older.results){await env.BUCKET.delete(old.audio_key);await env.DB.prepare('UPDATE generation_usage SET audio_key=NULL WHERE id=?').bind(old.id).run();}}
  if(user)await grantReferral(env,user.id);
  const headers=new Headers(response.headers);headers.set('X-Generation-Id',id);headers.set('X-Token-Cost',String(tokens));return new Response(bytes,{headers});
 }catch(error){await refund(env,id);if(jobId)await env.DB.prepare("UPDATE job_segments SET state='failed' WHERE user_id=? AND job_id=? AND id=? AND state!='ready'").bind(owner,jobId,segmentId).run();throw error;}
}
export async function accountAudio(request,env,url){const user=await requireAccount(request,env);const id=url.pathname.split('/').at(-1);const row=await env.DB.prepare("SELECT audio_key,content_type FROM generation_usage WHERE id=? AND user_id=? AND state='ready'").bind(id,user.id).first();if(!row?.audio_key||!env.BUCKET)fail('Запись не найдена.',404);const file=await env.BUCKET.get(row.audio_key);if(!file)fail('Запись не найдена.',404);return new Response(file.body,{headers:{'Content-Type':row.content_type,'Cache-Control':'private, no-store'}});}
