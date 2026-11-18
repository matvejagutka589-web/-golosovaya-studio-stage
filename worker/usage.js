import {account,requireAccount} from './accounts.js';
import {currentPlan,periodFor} from './plans.js';
import {json,fail,hash,random,ipKey,changed,body,sameOrigin} from './http.js';
export async function refund(env,id){await env.DB.batch([env.DB.prepare("UPDATE token_buckets SET used=MAX(0,used-(SELECT tokens FROM generation_usage WHERE id=?)) WHERE (user_id,period) IN (SELECT user_id,period FROM generation_usage WHERE id=? AND state='pending')").bind(id,id),env.DB.prepare("UPDATE generation_usage SET state='failed' WHERE id=? AND state='pending'").bind(id)]);}
export async function clearStale(env,owner){const stale=await env.DB.prepare("SELECT id FROM generation_usage WHERE user_id=? AND state='pending' AND created<? LIMIT 12").bind(owner,Date.now()-240000).all();for(const row of stale.results)await refund(env,row.id);}
export async function metered(request,env,run,{hd=false}={}){
 sameOrigin(request);if(!env.DB)fail('Учёт генераций временно недоступен.',503);
 let text,bytes,referenceForm;
 if(hd){const copy=request.clone();const type=copy.headers.get('content-type');const form=await new Response(await body(copy,600000),{headers:{'Content-Type':type||''}}).formData();text=form.get('text');referenceForm=form;}
 else{text=(await request.clone().json()).text;}
 if(typeof text!=='string'||!text.trim()||text.length>600)fail('Проверь текст фрагмента.');
 const user=await account(request,env);if(hd&&!user)fail('Войди в аккаунт для HD-клона.',401);if(hd&&currentPlan(user).id==='free')fail('HD-клон доступен на тарифах Автор и Pro.',403);
 const owner=user?.id||'guest:'+await ipKey(request);const period=user?periodFor(user):'trial:'+new Date().toISOString().slice(0,10);const quota=user?currentPlan(user).tokens:600;
 const key=request.headers.get('x-generation-id');if(!/^[a-zA-Z0-9_-]{8,100}$/.test(key||''))fail('Не указан идентификатор генерации. Обнови страницу.');
 const fingerprint=hd?await hash(JSON.stringify({text,referenceText:referenceForm.get('referenceText'),audio:await hash(await referenceForm.get('audio').arrayBuffer())})):await hash(await request.clone().text());
 const previous=await env.DB.prepare('SELECT * FROM generation_usage WHERE user_id=? AND request_key=?').bind(owner,key).first();
 if(previous){if(previous.fingerprint!==fingerprint)fail('Параметры повторного запроса изменились.',409);if(previous.state==='ready'&&previous.audio_key&&env.BUCKET){const cached=await env.BUCKET.get(previous.audio_key);if(cached)return new Response(cached.body,{headers:{'Content-Type':previous.content_type,'Cache-Control':'no-store','X-Generation-Id':previous.id,'X-Token-Cost':'0'}});}if(previous.state==='pending')fail('Этот фрагмент ещё генерируется. Подожди или открой кабинет.',409);if(previous.state==='failed')await env.DB.prepare('UPDATE generation_usage SET request_key=request_key||? WHERE id=? AND state=?').bind('-'+previous.id,previous.id,'failed').run();else fail('Сохранённый фрагмент больше недоступен. Начни новую генерацию.',409);}
 await clearStale(env,owner);
 const tokens=Array.from(text).length*(hd?3:1),id=crypto.randomUUID();
 await env.DB.prepare('INSERT OR IGNORE INTO token_buckets (user_id,period) VALUES (?,?)').bind(owner,period).run();
 const batch=await env.DB.batch([
 env.DB.prepare("INSERT INTO generation_usage (id,user_id,request_key,fingerprint,period,tokens,created,title) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT used+?<=?+bonus FROM token_buckets WHERE user_id=? AND period=?) AND (SELECT COUNT(*) FROM generation_usage WHERE user_id=? AND state='pending')<2").bind(id,owner,key,fingerprint,period,tokens,Date.now(),text.slice(0,80),tokens,quota,owner,period,owner),
 env.DB.prepare('UPDATE token_buckets SET used=used+? WHERE user_id=? AND period=? AND EXISTS (SELECT 1 FROM generation_usage WHERE id=?)').bind(tokens,owner,period,id)
 ]);
 if(!changed(batch[0])){const active=await env.DB.prepare("SELECT COUNT(*) AS count FROM generation_usage WHERE user_id=? AND state='pending'").bind(owner).first();if(active.count>=2)fail('Дождись завершения текущей озвучки.',429);fail(user?'Токены закончились. Выбери тариф или дождись обновления баланса.':'Пробные 600 токенов на сегодня закончились. Создай аккаунт и получи 5 000 токенов в месяц.',402);}
 try{
  const response=await run();if(!response.ok){await refund(env,id);return response;}
  if(!/^audio\//.test(response.headers.get('content-type')||'')){await refund(env,id);return response;}
  bytes=await body(response,16000000);if(bytes.length<44)throw new Error('Движок вернул пустое аудио.');
  const type=response.headers.get('content-type');let audioKey=null;
  if(env.BUCKET){audioKey='generations/'+owner+'/'+id;await env.BUCKET.put(audioKey,bytes,{httpMetadata:{contentType:type}});}
  await env.DB.prepare("UPDATE generation_usage SET state='ready',audio_key=?,content_type=? WHERE id=? AND state='pending'").bind(audioKey,type,id).run();
  if(env.BUCKET){const older=await env.DB.prepare("SELECT id,audio_key FROM generation_usage WHERE user_id=? AND audio_key IS NOT NULL ORDER BY created DESC LIMIT 12 OFFSET 20").bind(owner).all();for(const old of older.results){await env.BUCKET.delete(old.audio_key);await env.DB.prepare('UPDATE generation_usage SET audio_key=NULL WHERE id=?').bind(old.id).run();}}
  const headers=new Headers(response.headers);headers.set('X-Generation-Id',id);headers.set('X-Token-Cost',String(tokens));return new Response(bytes,{headers});
 }catch(error){await refund(env,id);throw error;}
}
export async function accountAudio(request,env,url){const user=await requireAccount(request,env);const id=url.pathname.split('/').at(-1);const row=await env.DB.prepare("SELECT audio_key,content_type FROM generation_usage WHERE id=? AND user_id=? AND state='ready'").bind(id,user.id).first();if(!row?.audio_key||!env.BUCKET)fail('Запись не найдена.',404);const file=await env.BUCKET.get(row.audio_key);if(!file)fail('Запись не найдена.',404);return new Response(file.body,{headers:{'Content-Type':row.content_type,'Cache-Control':'private, no-store'}});}
