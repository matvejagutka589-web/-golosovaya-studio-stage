// Optional Stripe Checkout. Disabled without explicit server configuration.
// Stripe REST is called only for an authenticated customer's own quoted order;
// webhooks use raw-byte HMAC-SHA256 and never initiate GPU work.
import {createHmac,timingSafeEqual} from 'node:crypto';

const ID=/^ord_[0-9a-f]{24}$/;
const SESSION=/^cs_(?:test|live)_[A-Za-z0-9]{12,256}$/;
const SECRET=/^whsec_[A-Za-z0-9]{20,256}$/;
const KEY=/^sk_(test|live)_[A-Za-z0-9]{20,256}$/;
const MAX_SIG_AGE=300;
const normalize=(value,max)=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);

export class StripeBridgeError extends Error {
 constructor(status,message){super(message);this.name='StripeBridgeError';this.statusCode=status;}
}
const fail=(code,text)=>{throw new StripeBridgeError(code,text);};

export function checkoutConfig(env=process.env){
 const key=String(env.STUDIO_STRIPE_SECRET_KEY||'');
 const webhookSecret=String(env.STUDIO_STRIPE_WEBHOOK_SECRET||'');
 const enabled=env.STUDIO_STRIPE_CHECKOUT_ENABLED==='1';
 const match=KEY.exec(key);
 const live=Boolean(match&&match[1]==='live');
 let url;
 try{url=new URL(env.STUDIO_STRIPE_PUBLIC_BASE_URL||'');}catch{}
 const validUrl=Boolean(url&&url.protocol==='https:'&&url.hostname&&
  url.username===''&&url.password===''&&url.search===''&&url.hash===''&&
  (url.pathname==='/'||url.pathname===''));
 const configValid=Boolean(match&&SECRET.test(webhookSecret)&&validUrl);
 // Both credentials must have been intentionally provided; live charging
 // requires a second independent, explicit environment switch.
 // Even correctly configured Stripe keys cannot accept a checkout while
 // Studio runs in its default free-only mode.
 const ready=env.STUDIO_FREE_ONLY==='0'&&enabled&&configValid&&
  (!live||env.STUDIO_STRIPE_LIVE_ALLOWED==='1');
 return {
  ready,mode:ready?(live?'live':'test'):'disabled',
  reason:env.STUDIO_FREE_ONLY!=='0'?'Studio работает только в бесплатном режиме':
   !enabled?'Stripe Checkout отключён владельцем':
   !configValid?'Не заданы корректные ключи Stripe и публичный HTTPS адрес':
   live&&env.STUDIO_STRIPE_LIVE_ALLOWED!=='1'?'Live-платежи заблокированы вторым переключателем':'',
  key:ready?key:'',webhookSecret:ready?webhookSecret:'',
  origin:ready?url.origin:'',
  acceptsMoney:ready&&live
 };
}
export function publicCheckoutReadiness(config=checkoutConfig()){
 return {
  checkoutAvailable:Boolean(config.ready),
  provider:config.ready?'stripe':null,
  environment:config.mode,
  acceptsRealMoney:Boolean(config.acceptsMoney),
  acceptsMoney:Boolean(config.acceptsMoney),
  automaticCheckoutConfigured:Boolean(config.ready),
  autoPaymentVerification:Boolean(config.ready),
  webhookVerificationConfigured:Boolean(config.ready),
  gpuDispatchAuthorized:false,
  reason:config.ready?
   config.mode==='test'?'Только тестовые платежи Stripe. Настоящие деньги не принимаются.':
    'Stripe подключён в live-режиме; GPU остаётся отключённым.':config.reason
 };
}
function expectedId(value){if(typeof value!=='string'||!ID.test(value))fail(400,'Неверный ID заказа.');return value;}
function sessionUrl(value){
 let url;try{url=new URL(String(value||''));}catch{}
 if(!url||url.protocol!=='https:'||url.hostname!=='checkout.stripe.com'||
  url.username||url.password||url.hash)
  fail(502,'Stripe не вернул безопасную ссылку на Checkout.');
 return url.href;
}
export async function createCheckout({order,clientId,config=checkoutConfig(),fetcher=fetch}={}){
 if(!config.ready)fail(503,'Stripe Checkout отключён: '+config.reason);
 if(!order||expectedId(order.id)!==order.id||!/^client_[0-9a-f]{24}$/.test(clientId||''))
  fail(400,'Неверный клиент или заказ.');
 if(order.status!=='AWAITING_PAYMENT'||order.quote?.currency!=='EUR'||
  !Number.isSafeInteger(order.quote?.amountCents)||
  order.quote.amountCents<100||order.quote.amountCents>1000000)
  fail(409,'У заказа нет неизменной подтверждённой цены.');
 const amount=order.quote.amountCents;
 const body=new URLSearchParams();
 body.set('mode','payment');
 body.set('client_reference_id',order.id);
 body.set('metadata[studio_order_id]',order.id);
 body.set('metadata[studio_client_id]',clientId);
 body.set('line_items[0][quantity]','1');
 body.set('line_items[0][price_data][currency]','eur');
 body.set('line_items[0][price_data][unit_amount]',String(amount));
 body.set('line_items[0][price_data][product_data][name]',normalize(order.title,110));
 body.set('payment_method_types[0]','card');
 body.set('success_url',config.origin+'/client.html?checkout=returned');
 body.set('cancel_url',config.origin+'/client.html?checkout=cancelled');
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),14000);
 let response;
 try{
  response=await fetcher('https://api.stripe.com/v1/checkout/sessions',{
   method:'POST',
   headers:{
    Authorization:'Bearer '+config.key,
    'Content-Type':'application/x-www-form-urlencoded',
    'Idempotency-Key':'studio-'+order.id+'-'+amount+'-v1'
   },
   body:body.toString(),signal:controller.signal
  });
 }catch{fail(502,'Stripe Checkout недоступен или превысил время ожидания.');}
 finally{clearTimeout(timeout);}
 const text=await response.text();
 if(text.length>30000)fail(502,'Слишком длинный ответ платёжного провайдера.');
 let data;try{data=JSON.parse(text);}catch{fail(502,'Stripe прислал некорректный ответ.');}
 if(!response.ok)fail(502,'Stripe не создал платёжную сессию. Проверь конфигурацию в панели Stripe.');
 if(!SESSION.test(data?.id)||data.mode!=='payment'||
  data.client_reference_id!==order.id||data.amount_total!==amount||
  data.currency!=='eur')fail(502,'Данные Checkout не соответствуют заказу.');
 if(config.mode==='test'&&!data.id.startsWith('cs_test_')||
  config.mode==='live'&&!data.id.startsWith('cs_live_'))
  fail(502,'Режим Checkout не совпадает с режимом ключа.');
 return {id:data.id,url:sessionUrl(data.url),amountCents:amount,
  currency:'eur',orderId:order.id,clientId,mode:config.mode,expiresAt:data.expires_at||null};
}
export function verifyStripeWebhook(raw,header,secret,{now=Math.floor(Date.now()/1000)}={}){
 if(!Buffer.isBuffer(raw)||raw.length<10||raw.length>65536)
  fail(400,'Неверное тело Stripe webhook.');
 if(!SECRET.test(secret||''))fail(503,'Stripe webhook не настроен.');
 const input=String(header||'');
 if(input.length>3000)fail(400,'Некорректная подпись Stripe.');
 const parts=input.split(',').map(x=>x.trim().split('='));
 const t=parts.find(x=>x.length===2&&x[0]==='t')?.[1];
 const signatures=parts.filter(x=>x.length===2&&x[0]==='v1').map(x=>x[1]);
 if(!/^\d{10,11}$/.test(t||'')||!Number.isSafeInteger(Number(t))||
  Math.abs(now-Number(t))>MAX_SIG_AGE||!signatures.length)
  fail(400,'Подпись Stripe устарела или отсутствует.');
 const expected=createHmac('sha256',secret).update(t+'.').update(raw).digest();
 let verified=false;
 for(const part of signatures.slice(0,10)){
  if(!/^[0-9a-f]{64}$/i.test(part))continue;
  const candidate=Buffer.from(part,'hex');
  if(candidate.length===expected.length&&timingSafeEqual(candidate,expected))verified=true;
 }
 if(!verified)fail(400,'Неверная криптографическая подпись Stripe.');
 let event;
 try{event=JSON.parse(raw.toString('utf8'));}catch{fail(400,'Некорректный JSON от Stripe.');}
 if(!/^evt_[A-Za-z0-9]{10,256}$/.test(event?.id||'')||
  event.object!=='event'||typeof event.type!=='string')
  fail(400,'Неожиданный тип Stripe webhook.');
 return event;
}
export function paidSessionEvent(event,config){
 if(!config?.ready)return null;
 if(event?.type!=='checkout.session.completed'&&
  event?.type!=='checkout.session.async_payment_succeeded')return null;
 if(event?.livemode!==(config.mode==='live'))fail(409,'Режим Stripe webhook не соответствует подключённому ключу.');
 const session=event?.data?.object;
 if(session?.object!=='checkout.session'||!SESSION.test(session.id||'')||
  session.mode!=='payment'||session.payment_status!=='paid'||
  session.status!=='complete'||
  !ID.test(session.client_reference_id||'')||
  session.metadata?.studio_order_id!==session.client_reference_id||
  !/^client_[0-9a-f]{24}$/.test(session.metadata?.studio_client_id||'')||
  !Number.isSafeInteger(session.amount_total)||session.amount_total<100||
  session.currency!=='eur')fail(409,'Оплата в webhook не соответствует формату заказа.');
 if(config.mode==='test'&&!session.id.startsWith('cs_test_')||
  config.mode==='live'&&!session.id.startsWith('cs_live_'))
  fail(409,'Неверный режим Checkout Session.');
 return {
  eventId:event.id,orderId:session.client_reference_id,
  clientId:session.metadata.studio_client_id,
  sessionId:session.id,
  amountCents:session.amount_total,
  currency:'EUR',
  mode:config.mode,
  paymentIntentId:/^pi_[A-Za-z0-9]{10,256}$/.test(session.payment_intent||'')?
   session.payment_intent:null
 };
}


// A refund or dispute must halt an unexecuted job, not trigger any
// automatic refund. Match it to the original signed Checkout payment intent.
export function adverseStripeEvent(event,config){
 if(!config?.ready)return null;
 const type=event?.type;
 if(type!=='charge.refunded'&&type!=='charge.dispute.created')return null;
 if(event?.livemode!==(config.mode==='live'))
  fail(409,'Режим Stripe refund/dispute не соответствует ключу.');
 const obj=event?.data?.object;
 if(!obj||obj.object!==(type==='charge.refunded'?'charge':'dispute'))
  fail(409,'Неправильный объект возврата или спора Stripe.');
 const paymentIntentId=obj.payment_intent;
 if(!/^pi_[A-Za-z0-9]{10,256}$/.test(paymentIntentId||''))
  fail(409,'Stripe не предоставил проверяемый PaymentIntent для платежа.');
 const amount=type==='charge.refunded'?obj.amount_refunded:obj.amount;
 if(!Number.isSafeInteger(amount)||amount<=0||
    obj.currency!=='eur')
  fail(409,'Неизвестна сумма возврата или спора Stripe.');
 return {
  eventId:event.id,type,
  paymentIntentId,amountCents:amount,
  currency:'EUR',mode:config.mode,
  status:type==='charge.refunded'?'REFUND_REVIEW':'DISPUTE_REVIEW'
 };
}
