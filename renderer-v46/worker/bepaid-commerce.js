import {requireAccount} from './accounts.js';
import {plans,topup,periodFor,bepaidPrices,bepaidReady} from './plans.js';
import {json,fail,data,body,sameOrigin,throttle} from './http.js';

const endpoint='https://checkout.bepaid.by/ctp/api/checkouts';
const itemFor=id=>id==='topup'?topup:plans[id];
const tokenPattern=/^[a-f0-9]{32,128}$/i;
const auth=env=>'Basic '+btoa(env.BEPAID_SHOP_ID+':'+env.BEPAID_SECRET_KEY);
function checkoutUrl(value,token){try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='checkout.bepaid.by'&&!u.port&&!u.username&&!u.password&&u.pathname==='/v2/checkout'&&u.searchParams.get('token')===token;}catch{return false;}}
async function provider(env,path='',init={}){
  const response=await fetch(endpoint+path,{...init,headers:{Authorization:auth(env),Accept:'application/json','X-API-Version':'2',...(init.body?{'Content-Type':'application/json'}:{})},redirect:'error',signal:AbortSignal.timeout(20000)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)fail('bePaid пока не подтвердил запрос. Попробуй позже.',502);
  return result.checkout;
}

export async function bepaidCheckout(request,env,url){
  if(request.method!=='POST')fail('Используй POST.',405);
  sameOrigin(request);
  const user=await requireAccount(request,env);
  if(!bepaidReady(env))fail('Оплата картой ещё не открыта.',503);
  if(!user.verified)fail('Перед покупкой подтверди почту.',403);
  await throttle(env,'bepaid:'+user.id,6,3600);
  const {plan}=await data(request),item=itemFor(plan),amount=bepaidPrices(env)[plan];
  if(!item||plan==='free'||!Number.isSafeInteger(amount))fail('Выбери доступный тариф.',400);
  if(plan!=='topup'&&(user.stripe_subscription||user.paid_until>Date.now()))fail('Действующий тариф пока нельзя продлить или сменить через разовый платёж.',409);
  const existing=await env.DB.prepare("SELECT * FROM bepaid_orders WHERE user_id=? AND plan=? AND state='pending' AND created>? ORDER BY created DESC LIMIT 1").bind(user.id,plan,Date.now()-23*3600000).first();
  if(existing?.checkout_url){if(!checkoutUrl(existing.checkout_url,existing.token))fail('Платёжная ссылка некорректна.',502);return json({url:existing.checkout_url});}
  if(existing)fail('Счёт создаётся. Повтори через минуту.',409);
  const id=crypto.randomUUID();
  await env.DB.prepare('INSERT INTO bepaid_orders (id,user_id,plan,amount,created) VALUES (?,?,?,?,?)').bind(id,user.id,plan,amount,Date.now()).run();
  try{
    const checkout=await provider(env,'',{method:'POST',body:JSON.stringify({checkout:{transaction_type:'payment',attempts:1,settings:{success_url:url.origin+'/?payment=success#account',decline_url:url.origin+'/?payment=canceled#pricing',fail_url:url.origin+'/?payment=canceled#pricing',cancel_url:url.origin+'/?payment=canceled#pricing',notification_url:url.origin+'/api/billing/bepaid/webhook',language:'ru'},order:{amount,currency:'BYN',description:'Голосовая · '+item.name+(plan==='topup'?'':' · доступ на 30 дней'),tracking_id:id},customer:{email:user.email},payment_method:{types:['credit_card']}}})});
    if(!tokenPattern.test(checkout?.token||'')||!checkoutUrl(checkout.redirect_url,checkout.token))fail('bePaid вернул неверный платёжный адрес.',502);
    await env.DB.prepare("UPDATE bepaid_orders SET token=?,checkout_url=? WHERE id=? AND state='pending'").bind(checkout.token,checkout.redirect_url,id).run();
    return json({url:checkout.redirect_url});
  }catch(error){await env.DB.prepare("UPDATE bepaid_orders SET state='failed' WHERE id=? AND token IS NULL").bind(id).run();throw error;}
}

export async function bepaidWebhook(request,env){
  if(request.method!=='POST')fail('Используй POST.',405);
  if(!env.BEPAID_SHOP_ID||!env.BEPAID_SECRET_KEY)fail('Webhook не настроен.',503);
  // The provider authenticates notifications with the shop credentials. Do not trust the body alone.
  if(request.headers.get('authorization')!==auth(env))fail('Неверная авторизация уведомления.',403);
  const notice=JSON.parse(new TextDecoder().decode(await body(request,64000)));
  const token=notice?.token;
  if(!tokenPattern.test(token||''))fail('Неверный токен платежа.',400);
  const order=await env.DB.prepare('SELECT * FROM bepaid_orders WHERE token=?').bind(token).first();
  if(!order||order.state==='paid')return json({received:true});
  if(order.state!=='pending')fail('Счёт закрыт.',409);
  // Always re-query the authenticated provider API; redirect and callback cannot grant access.
  const verified=await provider(env,'/'+encodeURIComponent(token),{method:'GET'});
  const payment=verified?.gateway_response?.payment;
  if(verified?.token!==token||String(verified.shop_id)!==String(env.BEPAID_SHOP_ID)||verified.transaction_type!=='payment'||verified.test!==false||verified.finished!==true||verified.status!=='successful'||payment?.status!=='successful'||payment?.type!=='payment'||!payment.uid||verified.order?.tracking_id!==order.id||verified.order.amount!==order.amount||verified.order.currency!=='BYN'||payment.amount!==order.amount||payment.currency!=='BYN')fail('Платёж не подтверждён или его данные не совпали.',409);
  const user=await env.DB.prepare('SELECT * FROM accounts WHERE id=?').bind(order.user_id).first();
  if(!user)fail('Аккаунт не найден.',404);
  const now=Date.now(),period='bepaid:'+order.id,end=now+30*86400000;
  if(order.plan!=='topup'&&(user.stripe_subscription||user.paid_until>now))fail('Аккаунт уже имеет действующий тариф. Требуется ручная проверка платежа.',409);
  const statements=[];
  if(order.plan==='topup')statements.push(env.DB.prepare("INSERT INTO token_buckets (user_id,period,bonus) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM bepaid_orders WHERE id=? AND state='pending') ON CONFLICT(user_id,period) DO UPDATE SET bonus=bonus+excluded.bonus WHERE EXISTS (SELECT 1 FROM bepaid_orders WHERE id=? AND state='pending')").bind(user.id,periodFor(user),topup.tokens,order.id,order.id));
  else statements.push(env.DB.prepare("UPDATE accounts SET plan=?,paid_until=?,quota_period=?,canceled=1,billing_status='bepaid',billing_period_start=? WHERE id=? AND paid_until<=? AND stripe_subscription IS NULL AND EXISTS (SELECT 1 FROM bepaid_orders WHERE id=? AND state='pending')").bind(order.plan,end,period,now,user.id,now,order.id));
  statements.push(env.DB.prepare("UPDATE bepaid_orders SET state='paid',paid_at=?,payment_uid=? WHERE id=? AND state='pending'").bind(now,String(payment.uid),order.id));
  await env.DB.batch(statements);
  return json({received:true});
}
