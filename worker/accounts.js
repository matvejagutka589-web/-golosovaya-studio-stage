import {json,fail,data,sameOrigin,random,hash,throttle,ipKey} from './http.js';
import {currentPlan,periodFor,billingReady,plans,topup} from './plans.js';
const cookie=(value,request,max=2592000)=>`golos_session=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${max}${new URL(request.url).protocol==='https:'?'; Secure':''}`;
async function passwordHash(password,salt){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);const value=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},key,256);return Array.from(new Uint8Array(value),b=>b.toString(16).padStart(2,'0')).join('');}
const validPassword=value=>typeof value==='string'&&value.length>=12&&value.length<=128;
export async function account(request,env){const token=/\bgolos_session=([a-f0-9]{64})\b/.exec(request.headers.get('cookie')||'')?.[1];if(!token)return null;return env.DB.prepare('SELECT a.* FROM accounts a JOIN sessions s ON s.user_id=a.id WHERE s.token=? AND s.expires>?').bind(await hash(token),Date.now()).first();}
export async function requireAccount(request,env){const user=await account(request,env);if(!user)fail('Войди в аккаунт, чтобы продолжить.',401);return user;}
async function session(request,env,user,extra={}){const token=random();await env.DB.prepare('INSERT INTO sessions (token,user_id,expires) VALUES (?,?,?)').bind(await hash(token),user.id,Date.now()+2592000000).run();return json({ok:true,...extra},200,{'Set-Cookie':cookie(token,request)});}
export async function accountSummary(request,env){const user=await account(request,env);const publicInfo={billingReady:billingReady(env),hdReady:Boolean(env.FISH_API_KEY),officialReady:Boolean(env.AZURE_SPEECH_KEY&&env.AZURE_SPEECH_REGION),plans,topup};if(!user)return json({...publicInfo,user:null});const stale=await env.DB.prepare("SELECT id FROM generation_usage WHERE user_id=? AND state='pending' AND created<? LIMIT 12").bind(user.id,Date.now()-240000).all();for(const row of stale.results){await env.DB.batch([env.DB.prepare("UPDATE token_buckets SET used=MAX(0,used-(SELECT tokens FROM generation_usage WHERE id=?)) WHERE (user_id,period) IN (SELECT user_id,period FROM generation_usage WHERE id=? AND state='pending')").bind(row.id,row.id),env.DB.prepare("UPDATE generation_usage SET state='failed' WHERE id=? AND state='pending'").bind(row.id)]);}const plan=currentPlan(user);const period=periodFor(user);const bucket=await env.DB.prepare('SELECT used,bonus FROM token_buckets WHERE user_id=? AND period=?').bind(user.id,period).first();const usage=await env.DB.prepare('SELECT id,title,tokens,state,created,audio_key FROM generation_usage WHERE user_id=? ORDER BY created DESC LIMIT 20').bind(user.id).all();return json({...publicInfo,user:{id:user.id,email:user.email,name:user.name,plan:plan.id,paidUntil:user.paid_until,canceled:Boolean(user.canceled)},balance:{total:plan.tokens+(bucket?.bonus||0),used:bucket?.used||0,remaining:Math.max(0,plan.tokens+(bucket?.bonus||0)-(bucket?.used||0)),period,resetsAt:plan.id==='free'?Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth()+1,1):user.paid_until},usage:usage.results.map(row=>({...row,audio:row.audio_key?'/api/account/audio/'+row.id:null,audio_key:undefined}))});}
export async function handleAccount(request,env,url){
 if(!env.DB)fail('Кабинет временно недоступен.',503);
 if(url.pathname==='/api/account/me'&&request.method==='GET')return accountSummary(request,env);
 if(request.method!=='POST')fail('Используй POST.',405);
 sameOrigin(request);
 const path=url.pathname;
 if(path==='/api/account/logout'){const token=/\bgolos_session=([a-f0-9]{64})\b/.exec(request.headers.get('cookie')||'')?.[1];if(token)await env.DB.prepare('DELETE FROM sessions WHERE token=?').bind(await hash(token)).run();return json({ok:true},200,{'Set-Cookie':cookie('',request,0)});}
 if(path==='/api/account/delete'){const user=await requireAccount(request,env);if(user.stripe_subscription&&user.paid_until>Date.now())fail('Сначала отмени подписку в управлении оплатой, затем дождись окончания оплаченного периода.',409);const input=await data(request);if(await passwordHash(input.password||'',user.salt)!==user.password)fail('Неверный пароль.',401);const files=await env.DB.prepare('SELECT object_key FROM cloud_files WHERE user_id=? UNION SELECT audio_key AS object_key FROM generation_usage WHERE user_id=? AND audio_key IS NOT NULL').bind(user.id,user.id).all();if(env.BUCKET)for(const f of files.results)await env.BUCKET.delete(f.object_key);await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM cloud_files WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM generation_usage WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM token_buckets WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM billing_orders WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM accounts WHERE id=?').bind(user.id)]);return json({ok:true},200,{'Set-Cookie':cookie('',request,0)});}
 const input=await data(request);const email=String(input.email||'').trim().toLowerCase();if(!/^[^\s@]{1,64}@[^\s@]{1,180}\.[^\s@]{2,30}$/.test(email))fail('Укажи корректную почту.');
 await throttle(env,'auth-ip:'+await ipKey(request),20,900);await throttle(env,'auth-email:'+await hash(email),10,900);
 const user=await env.DB.prepare('SELECT * FROM accounts WHERE email=?').bind(email).first();
 if(path==='/api/account/register'){
  if(!validPassword(input.password))fail('Пароль должен содержать от 12 до 128 символов.');if(input.consent!==true)fail('Прими условия и политику данных.');
  if(user)fail('Не удалось создать аккаунт. Попробуй войти или восстановить доступ.',409);
  await throttle(env,'signup:'+await ipKey(request),3,86400);
  const id=crypto.randomUUID(),salt=random(),recovery=random();
  await env.DB.prepare('INSERT INTO accounts (id,email,name,password,salt,recovery,created) VALUES (?,?,?,?,?,?,?)').bind(id,email,String(input.name||email.split('@')[0]).trim().slice(0,60),await passwordHash(input.password,salt),salt,await hash(recovery),Date.now()).run();
  return session(request,env,{id},{recovery});
 }
 if(path==='/api/account/login'){
  const actual=await passwordHash(String(input.password||'').slice(0,128),user?.salt||'invalid-account-salt');if(!user||actual!==user.password)fail('Неверная почта или пароль.',401);return session(request,env,user);
 }
 if(path==='/api/account/recover'){
  if(!validPassword(input.password))fail('Новый пароль: от 12 до 128 символов.');if(!user||await hash(String(input.recovery||''))!==user.recovery)fail('Неверная почта или код восстановления.',401);
  const salt=random(),recovery=random();await env.DB.batch([env.DB.prepare('UPDATE accounts SET password=?,salt=?,recovery=? WHERE id=?').bind(await passwordHash(input.password,salt),salt,await hash(recovery),user.id),env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id)]);return session(request,env,user,{recovery});
 }
 fail('Неизвестное действие.',404);
}
