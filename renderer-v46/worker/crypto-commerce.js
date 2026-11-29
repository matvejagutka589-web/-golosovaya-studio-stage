import {requireAccount} from './accounts.js';
import {plans,topup,periodFor,cryptoReady} from './plans.js';
import {json,fail,data,body,sameOrigin,throttle} from './http.js';

const endpoint='https://api.nowpayments.io/v1/';
const itemFor=plan=>plan==='topup'?topup:plans[plan];
const idPattern=/^[0-9]{3,40}$/;
const allowedHost=host=>host==='nowpayments.io'||host.endsWith('.nowpayments.io');
function validUrl(value){try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&allowedHost(url.hostname);}catch{return false;}}

async function provider(env,path,init={}){
  const response=await fetch(endpoint+path,{...init,headers:{'x-api-key':env.NOWPAYMENTS_API_KEY,...init.body?{'Content-Type':'application/json'}:{}},redirect:'error',signal:AbortSignal.timeout(20000)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)fail('Криптопровайдер не подтвердил запрос. Повтори попытку позже.',502);
  return result;
}

export async function cryptoCheckout(request,env,url){
  if(request.method!=='POST')fail('Используй POST.',405);
  sameOrigin(request);
  const user=await requireAccount(request,env);
  if(!cryptoReady(env))fail('Оплата криптовалютой ещё не открыта.',503);
  if(!user.verified)fail('Перед покупкой подтверди почту.',403);
  await throttle(env,'crypto:'+user.id,6,3600);
  const {plan}=await data(request),item=itemFor(plan);
  if(!item||plan==='free')fail('Выбери тариф.',400);
  if(plan!=='topup'&&(user.stripe_subscription||user.paid_until>Date.now()))fail('Продление или смена действующей подписки пока недоступны через криптовалюту.',409);
  const existing=await env.DB.prepare("SELECT * FROM crypto_orders WHERE user_id=? AND plan=? AND state='pending' AND created>? ORDER BY created DESC LIMIT 1").bind(user.id,plan,Date.now()-23*3600000).first();
  if(existing?.invoice_url){if(!validUrl(existing.invoice_url))fail('Платёжная ссылка некорректна.',502);return json({url:existing.invoice_url});}
  if(existing)fail('Счёт ещё создаётся. Повтори через минуту.',409);
  const id=crypto.randomUUID(),amount=item.price;
  await env.DB.prepare('INSERT INTO crypto_orders (id,user_id,plan,amount,created) VALUES (?,?,?,?,?)').bind(id,user.id,plan,amount,Date.now()).run();
  try{
    const invoice=await provider(env,'invoice',{method:'POST',body:JSON.stringify({price_amount:amount/100,price_currency:'usd',order_id:id,order_description:'Голосовая · '+item.name+(plan==='topup'?'':' · 30 дней без автопродления'),ipn_callback_url:url.origin+'/api/billing/crypto/webhook',success_url:url.origin+'/?payment=success#account',cancel_url:url.origin+'/?payment=canceled#pricing'})});
    if(!idPattern.test(String(invoice.id||''))||!validUrl(invoice.invoice_url)||invoice.order_id!==id||invoice.price_currency?.toLowerCase()!=='usd'||Math.round(Number(invoice.price_amount)*100)!==amount)fail('Платёжный сервис вернул неверный счёт.',502);
    await env.DB.prepare('UPDATE crypto_orders SET invoice_id=?,invoice_url=? WHERE id=? AND state=?').bind(String(invoice.id),invoice.invoice_url,id,'pending').run();
    return json({url:invoice.invoice_url});
  }catch(error){await env.DB.prepare("UPDATE crypto_orders SET state='failed' WHERE id=? AND invoice_id IS NULL").bind(id).run();throw error;}
}

function sortDeep(value){if(Array.isArray(value))return value.map(sortDeep);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,sortDeep(value[key])]));return value;}
export async function verifyCryptoSignature(payload,signature,secret){
  if(!/^[a-f0-9]{128}$/i.test(signature||''))return false;
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-512'},false,['verify']);
  return crypto.subtle.verify('HMAC',key,Uint8Array.from(signature.match(/../g),hex=>parseInt(hex,16)),new TextEncoder().encode(JSON.stringify(sortDeep(payload))));
}

export async function cryptoWebhook(request,env){
  if(request.method!=='POST')fail('Используй POST.',405);
  if(!env.NOWPAYMENTS_API_KEY||!env.NOWPAYMENTS_IPN_SECRET)fail('Webhook не настроен.',503);
  const payload=JSON.parse(new TextDecoder().decode(await body(request,64000)));
  if(!await verifyCryptoSignature(payload,request.headers.get('x-nowpayments-sig'),env.NOWPAYMENTS_IPN_SECRET))fail('Неверная подпись уведомления.',403);
  const paymentId=String(payload.payment_id||'');
  if(!idPattern.test(paymentId))fail('Неверный ID платежа.',400);
  if(payload.payment_status!=='finished')return json({received:true});
  // Verify final payment with the provider's authenticated API, not merely the redirect or callback body.
  const payment=await provider(env,'payment/'+paymentId,{method:'GET'});
  if(payment.payment_status!=='finished'||String(payment.invoice_id)!==String(payload.invoice_id)||String(payment.order_id)!==String(payload.order_id))fail('Данные платежа не совпали.',409);
  const order=await env.DB.prepare('SELECT * FROM crypto_orders WHERE id=? AND invoice_id=?').bind(String(payment.order_id),String(payment.invoice_id)).first();
  if(!order||order.state==='paid')return json({received:true});
  if(order.state!=='pending'||payment.price_currency?.toLowerCase()!=='usd'||Math.round(Number(payment.price_amount)*100)!==order.amount)fail('Сумма или счёт не совпали.',409);
  const user=await env.DB.prepare('SELECT * FROM accounts WHERE id=?').bind(order.user_id).first();
  if(!user)fail('Аккаунт не найден.',404);
  const now=Date.now(),isTopup=order.plan==='topup',period='crypto:'+order.id,end=now+30*86400000;
  const statements=[];
  if(isTopup){statements.push(env.DB.prepare("INSERT INTO token_buckets (user_id,period,bonus) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM crypto_orders WHERE id=? AND state='pending') ON CONFLICT(user_id,period) DO UPDATE SET bonus=bonus+excluded.bonus WHERE EXISTS (SELECT 1 FROM crypto_orders WHERE id=? AND state='pending')").bind(user.id,periodFor(user),topup.tokens,order.id,order.id));}
  else{
    if(user.stripe_subscription||user.paid_until>now)fail('Аккаунт уже имеет действующую подписку. Платёж требует ручной проверки.',409);
    statements.push(env.DB.prepare("UPDATE accounts SET plan=?,paid_until=?,quota_period=?,canceled=1,billing_status='crypto',billing_period_start=? WHERE id=? AND paid_until<=? AND stripe_subscription IS NULL AND EXISTS (SELECT 1 FROM crypto_orders WHERE id=? AND state='pending')").bind(order.plan,end,period,now,user.id,now,order.id));
  }
  statements.push(env.DB.prepare("UPDATE crypto_orders SET state='paid',paid_at=?,payment_id=? WHERE id=? AND state='pending'").bind(now,paymentId,order.id));
  await env.DB.batch(statements);
  return json({received:true});
}
