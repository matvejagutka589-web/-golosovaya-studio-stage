import {account,requireAccount} from './accounts.js';
import {referralCode} from './rewards.js';
import {periodFor} from './plans.js';
import {data,json,fail,sameOrigin,throttle,ipKey} from './http.js';
let currencyCache;
export async function growth(request,env,url){
 if(url.pathname==='/api/currencies'){
  if(request.method!=='GET')fail('Используй GET.',405);
  if(currencyCache?.until>Date.now())return json(currencyCache.value);
  try{const response=await fetch('https://api.nbrb.by/exrates/rates?periodicity=0',{signal:AbortSignal.timeout(5000)});if(!response.ok)throw Error();const rows=await response.json();const usd=rows.find(r=>r.Cur_Abbreviation==='USD'),rub=rows.find(r=>r.Cur_Abbreviation==='RUB');const byn=usd.Cur_OfficialRate/usd.Cur_Scale,rubRate=byn/(rub.Cur_OfficialRate/rub.Cur_Scale);if(!(byn>0&&byn<100&&rubRate>0&&rubRate<10000))throw Error();const value={rates:{USD:1,BYN:byn,RUB:rubRate},date:usd.Date.slice(0,10),source:'НБРБ',estimated:true};currencyCache={value,until:Date.now()+3600000};return json(value);}catch{return json({rates:{USD:1},error:'Курс временно недоступен. Цены показаны в долларах США.'});}
 }
 if(!env.DB)fail('Сервис временно недоступен.',503);
 if(url.pathname==='/api/referral'){
  if(request.method!=='GET')fail('Используй GET.',405);
  const user=await requireAccount(request,env);const code=await referralCode(env,user);const count=await env.DB.prepare('SELECT COUNT(*) AS total FROM referral_rewards WHERE inviter=?').bind(user.id).first();const pending=await env.DB.prepare('SELECT COUNT(*) AS total FROM referral_pending WHERE inviter=? AND credited=0').bind(user.id).first();return json({code,invited:count.total,pending:pending.total,reward:2000});
 }
 sameOrigin(request);if(request.method!=='POST')fail('Используй POST.',405);
 if(url.pathname==='/api/waitlist'){
  await throttle(env,'waitlist:'+await ipKey(request),10,3600);const user=await account(request,env);const input=await data(request,1024);const email=user?.email||String(input.email||'').trim().toLowerCase();
  if(!['creator','pro'].includes(input.plan)||! /^[^\s@]{1,64}@[^\s@]{1,180}\.[^\s@]{2,30}$/.test(email)||(!user&&input.consent!==true))fail('Выбери тариф, укажи почту и согласие на уведомление.');
  const campaign=String(input.campaign||'direct').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80)||'direct';
  const saved=await env.DB.prepare('INSERT OR IGNORE INTO studio_waitlist (email,plan,user_id,currency,created,campaign) VALUES (?,?,?,?,?,?)').bind(email,input.plan,user?.id||null,['USD','RUB','BYN'].includes(input.currency)?input.currency:'USD',Date.now(),campaign).run();return json({message:saved.meta?.changes?'Заявка сохранена. Сообщим об открытии тарифа на эту почту. Оплата не списана.':'Ты уже в списке ожидания этого тарифа. Повторная заявка не нужна.'});
 }
 if(url.pathname==='/api/promo'){
  const user=await requireAccount(request,env);await throttle(env,'promo:'+user.id,10,3600);const {code}=await data(request,256);const normalized=typeof code==='string'?code.trim().toUpperCase():'';let codes={};try{codes=JSON.parse(env.PROMO_CODES||'{}');}catch{}
  const promo=codes[normalized];if(!/^[A-Z0-9_-]{3,40}$/.test(normalized)||!promo||!Number.isInteger(promo.tokens)||promo.tokens<1||promo.tokens>100000||!Number.isInteger(promo.limit)||promo.limit<1||!Number.isFinite(Date.parse(promo.expires))||Date.parse(promo.expires)<Date.now())fail('Промокод не найден или срок действия истёк.',400);
  const period=periodFor(user),now=Date.now(),marker=crypto.randomUUID();
  // UPDATE is guarded by this request's unique creation marker, never by old rows.
  const result=await env.DB.batch([
   env.DB.prepare('INSERT OR IGNORE INTO promo_redemptions (user_id,code,tokens,period,marker,created) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM promo_redemptions WHERE code=?)<?').bind(user.id,normalized,promo.tokens,period,marker,now,normalized,promo.limit),
   env.DB.prepare('INSERT INTO token_buckets (user_id,period,used,bonus) SELECT ?,?,0,? WHERE EXISTS (SELECT 1 FROM promo_redemptions WHERE user_id=? AND code=? AND marker=?) ON CONFLICT(user_id,period) DO UPDATE SET bonus=bonus+excluded.bonus').bind(user.id,period,promo.tokens,user.id,normalized,marker)
  ]);if(!result[0].meta?.changes)fail('Промокод уже активирован или его лимит исчерпан.',409);return json({tokens:promo.tokens,message:'Начислено '+promo.tokens.toLocaleString('ru-RU')+' токенов до конца текущего периода.'});
 }
 fail('Маршрут не найден.',404);
}
