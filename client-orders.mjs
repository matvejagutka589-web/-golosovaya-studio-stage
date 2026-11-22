// Studio invite-only customer order ledger, independent of owner's studio files.
// NO payment provider, NO GPU jobs, NO customer access to owner's project APIs.
// Long random bearer secrets are returned once, only SHA-256 hashes are stored.
// Every mutation is serialized and atomically persisted to the Railway volume.
import path from 'node:path';
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {evaluateProductionBudget,publicProductionStatus} from './production-budget.mjs';
import {enqueueOffline,cancelOffline,ownerTicket,publicProductionQueue,queueSummary} from './production-queue.mjs';

export class OrderError extends Error {
 constructor(code,message){super(message);this.name='OrderError';this.statusCode=code;}
}
const error=(code,message)=>{throw new OrderError(code,message);};
const str=(value,max)=>String(value??'')
 .replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
const time=()=>new Date().toISOString();
const secretHash=token=>createHash('sha256').update(token,'utf8').digest('hex');
const ID=/^ord_[a-f0-9]{24}$/;
const statusNames=Object.freeze({
 QUOTE_REQUESTED:'Запрошена стоимость',
 AWAITING_PAYMENT:'Ожидается подтверждение оплаты',
 PAYMENT_CLAIMED:'Клиент сообщил об оплате — НЕ проверено',
 PAID_REVIEWED:'Владелец проверил внешнее поступление',
 PAID_STRIPE_CONFIRMED:'Stripe live: оплата подтверждена подписанным webhook',
 STRIPE_TEST_CONFIRMED:'Тестовый платёж Stripe — реальные средства НЕ получены',
 PAYMENT_REVIEW_REQUIRED:'Stripe: возврат или спор — обработка остановлена',
 CANCELLED:'Отменено'
});
const VERIFIED='EXTERNAL_FUNDS_VERIFIED_MANUALLY';
function safeOrder(order,jobs=[]){
 return {
  id:order.id,title:order.title,brief:order.brief,
  durationSeconds:order.durationSeconds,sceneCount:order.sceneCount,
  status:order.status,statusLabel:statusNames[order.status]||'Неизвестный статус',
  quote:order.quote||null,paymentReference:order.paymentReference||null,
  paymentClaimedAt:order.paymentClaimedAt||null,paidReviewedAt:order.paidReviewedAt||null,
  createdAt:order.createdAt,updatedAt:order.updatedAt,
  paid:Boolean(order.status==='PAID_REVIEWED'||order.status==='PAID_STRIPE_CONFIRMED'),
  paymentSource:order.status==='PAID_STRIPE_CONFIRMED'?'stripe':
   order.status==='STRIPE_TEST_CONFIRMED'?'stripe_test':
   order.status==='PAID_REVIEWED'?'manual':
   order.status==='PAYMENT_REVIEW_REQUIRED'?'stripe_payment_review':null,
  stripeCheckoutCreated:Boolean(order.stripeCheckout?.id),
  production:{...publicProductionStatus(order),queue:publicProductionQueue(order,jobs)},
  delivery:order.status==='PAID_STRIPE_CONFIRMED'&&order.delivery?.sha256?
   {ready:true,bytes:order.delivery.bytes,createdAt:order.delivery.createdAt,
    filename:'golosovaya-'+order.id+'.mp4'}:{ready:false},
  gpuDispatchAuthorized:false,studioProjectAccess:false,
  autoPaymentVerified:order.status==='PAID_STRIPE_CONFIRMED',
  note:order.status==='PAID_REVIEWED'
   ?'Ручная проверка владельцем; автоматический запуск GPU по-прежнему выключен.'
   :order.status==='PAID_STRIPE_CONFIRMED'
    ?'Live-оплата подтверждена Stripe. Производство/GPU пока не запускаются автоматически.'
    :order.status==='STRIPE_TEST_CONFIRMED'
     ?'Stripe TEST: деньги не получены. GPU и производство заблокированы.'
     :order.status==='PAYMENT_REVIEW_REQUIRED'
      ?'Stripe сообщил о возврате или споре. Доступ к результату и производство приостановлены.'
     :'Это заявка, не оплата и не разрешение запускать GPU.'
 };
}
function accountFor(state,token){
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))
  error(401,'Требуется индивидуальный ключ клиента.');
 const hash=Buffer.from(secretHash(token),'hex');
 for(const account of state.clients){
  const expected=Buffer.from(account.tokenHash||'','hex');
  if(expected.length===hash.length&&timingSafeEqual(hash,expected)){
   if(!account.enabled)error(403,'Этот клиентский доступ отозван.');
   return account;
  }
 }
 error(401,'Неверный клиентский ключ.');
}
const validateOrderId=id=>{
 if(typeof id!=='string'||!ID.test(id))error(400,'Неверный номер заказа.');
 return id;
};
function findOrder(state,id){
 const order=state.orders.find(o=>o.id===validateOrderId(id));
 if(!order)error(404,'Заявка не найдена.');
 return order;
}
async function atomicSave(filename,state){
 const name=filename+'.'+randomBytes(8).toString('hex')+'.tmp';
 await writeFile(name,JSON.stringify(state),{mode:0o600,flag:'wx'});
 try{await rename(name,filename);}
 catch(error){throw error;}
}
export async function openClientOrders({root,clock=time}={}){
 if(typeof root!=='string'||!path.isAbsolute(root))throw Error('Absolute storage root required.');
 await mkdir(root,{recursive:true});
 const filename=path.join(root,'studio-client-orders-v1.json');
 let state={version:1,clients:[],orders:[],stripeEvents:[],workJobs:[]};
 try{
  const content=await readFile(filename,'utf8');
  if(content.length>3_000_000)throw Error('Order ledger too large.');
  const stored=JSON.parse(content);
  if(stored?.version!==1||!Array.isArray(stored.clients)||!Array.isArray(stored.orders)||
   stored.stripeEvents!==undefined&&!Array.isArray(stored.stripeEvents)||
   stored.workJobs!==undefined&&!Array.isArray(stored.workJobs))
   throw Error('Unsupported client-order ledger version.');
  if(stored.clients.length>300||stored.orders.length>5000||
   (stored.stripeEvents?.length||0)>5000||(stored.workJobs?.length||0)>1000)
   throw Error('Client ledger exceeds safe size.');
  state={...stored,stripeEvents:stored.stripeEvents||[],workJobs:stored.workJobs||[]};
 }catch(err){
  if(err?.code!=='ENOENT')throw err; // Never silently reset accounting data.
 }
 let serial=Promise.resolve();
 function mutate(fn){
  const job=serial.then(async()=>{
   const draft=structuredClone(state),result=fn(draft);
   await atomicSave(filename,draft);
   state=draft;
   return result;
  });
  serial=job.catch(()=>{});
  return job;
 }
 const readiness=()=>({
  ordersEnabled:true,inviteOnly:true,clientDataIsolated:true,
  currency:'EUR',automaticCheckoutConfigured:false,
  acceptsMoney:false,autoPaymentVerification:false,
  gpuProvisioningConfigured:false,gpuDispatchAuthorized:false,
  costExposure:'none-from-customer-orders',
  offlineQueueAvailable:true,externalGpuConnected:false,queueDispatchEnabled:false,
  explanation:'Заявки принимаются, но нет платёжного провайдера и нет автоматического GPU. Ручное подтверждение владельцем не является платёжным API.'
 });
 const invite=({label}={})=>mutate(draft=>{
  const name=str(label,80);
  if(name.length<2)error(400,'Укажи название клиента (2–80 символов).');
  if(draft.clients.length>=200)error(429,'Лимит клиентских приглашений достигнут.');
  const token=randomBytes(32).toString('base64url'),id='client_'+randomBytes(12).toString('hex');
  const createdAt=clock();
  draft.clients.push({id,label:name,tokenHash:secretHash(token),createdAt,enabled:true});
  return {clientId:id,label:name,token,createdAt,
   warning:'Покажи ключ только клиенту. Он даёт доступ только к его заявкам, не к Studio владельца.'};
 });
 const revoke=({clientId}={})=>mutate(draft=>{
  const account=draft.clients.find(c=>c.id===clientId);
  if(!account)error(404,'Клиент не найден.');
  account.enabled=false;
  return {ok:true,clientId,revoked:true};
 });
 const listAdmin=()=>({
  clients:state.clients.map(c=>({id:c.id,label:c.label,createdAt:c.createdAt,enabled:c.enabled})),
  orders:state.orders.map(o=>({...safeOrder(o,state.workJobs),clientId:o.clientId,
   clientLabel:state.clients.find(c=>c.id===o.clientId)?.label||'Удалённый клиент',
   paymentReviewReference:o.paymentReference,reviewAudit:o.reviewAudit||null
  })).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),
  readiness:readiness(),queue:queueSummary(state.workJobs)
 });
 const listClient=token=>{
  const client=accountFor(state,token);
  return {client:{id:client.id,label:client.label},
   orders:state.orders.filter(o=>o.clientId===client.id).map(o=>safeOrder(o,state.workJobs))
    .sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),readiness:readiness()};
 };
 const create=({token,title,brief,durationSeconds,sceneCount}={})=>mutate(draft=>{
  const client=accountFor(draft,token);
  const safeTitle=str(title,110),safeBrief=str(brief,1500);
  const duration=Number(durationSeconds),count=Number(sceneCount);
  if(safeTitle.length<8||safeBrief.length<20)
   error(400,'Укажи название от 8 символов и описание от 20 символов.');
  if(!Number.isInteger(duration)||duration<12||duration>65)
   error(400,'Длительность должна быть от 12 до 65 секунд.');
  if(!Number.isInteger(count)||count<1||count>10)
   error(400,'Количество сцен: от 1 до 10.');
  if(draft.orders.length>=2000)error(429,'Общий лимит заявок достигнут.');
  const own=draft.orders.filter(o=>o.clientId===client.id);
  if(own.length>=40||own.filter(o=>
    !['CANCELLED','PAID_REVIEWED','PAID_STRIPE_CONFIRMED','STRIPE_TEST_CONFIRMED'].includes(o.status)
   ).length>=5)
   error(429,'У тебя уже слишком много незакрытых заявок.');
  const now=clock(),order={
   id:'ord_'+randomBytes(12).toString('hex'),clientId:client.id,
   title:safeTitle,brief:safeBrief,durationSeconds:duration,sceneCount:count,
   status:'QUOTE_REQUESTED',quote:null,stripeCheckout:null,paymentReference:null,
   paymentClaimedAt:null,paidReviewedAt:null,reviewAudit:null,
   createdAt:now,updatedAt:now
  };
  draft.orders.push(order);
  return safeOrder(order);
 });
 const quote=({orderId,amountCents}={})=>mutate(draft=>{
  const order=findOrder(draft,orderId),amount=Number(amountCents);
  if(!['QUOTE_REQUESTED','AWAITING_PAYMENT'].includes(order.status)||order.stripeCheckout?.id)
   error(409,'Нельзя менять сумму после заявления об оплате или создания Stripe Checkout.');
  if(!Number.isSafeInteger(amount)||amount<100||amount>1_000_000)
   error(400,'Укажи сумму от 1 до 10 000 EUR в евроцентах.');
  order.quote={amountCents:amount,currency:'EUR',createdAt:clock(),
   paymentLink:null,checkoutAvailable:false};
  order.status='AWAITING_PAYMENT';order.updatedAt=clock();
  return safeOrder(order);
 });
 const claim=({token,orderId,reference}={})=>mutate(draft=>{
  const account=accountFor(draft,token),order=findOrder(draft,orderId);
  if(order.clientId!==account.id)error(404,'Заявка не найдена.');
  if(order.status!=='AWAITING_PAYMENT'||!order.quote||order.stripeCheckout?.id)
   error(409,'Для заявки ещё не выставлена стоимость или уже создан Stripe Checkout.');
  const ref=str(reference,120);
  if(ref.length<6||!/[a-z0-9]/i.test(ref))
   error(400,'Укажи внешний платёжный идентификатор минимум 6 символов.');
  order.paymentReference=ref;order.paymentClaimedAt=clock();
  order.status='PAYMENT_CLAIMED';order.updatedAt=clock();
  return safeOrder(order);
 });
 const verify=({orderId,externalReference,confirmation}={})=>mutate(draft=>{
  const order=findOrder(draft,orderId);
  if(order.status!=='PAYMENT_CLAIMED'||!order.quote)
   error(409,'Для этого заказа нет неподтверждённого заявления об оплате.');
  if(confirmation!==VERIFIED)
   error(403,'Подтверждение фактически полученных средств обязательно.');
  if(typeof externalReference!=='string'||externalReference!==order.paymentReference)
   error(409,'Номер транзакции не совпадает с заявленным клиентом.');
  order.status='PAID_REVIEWED';order.paidReviewedAt=clock();order.updatedAt=clock();
  order.reviewAudit={method:'manual_owner_review',reference:externalReference,
   reviewedAt:order.paidReviewedAt,amountCents:order.quote.amountCents};
  return safeOrder(order);
 });
 const reject=({orderId,reason}={})=>mutate(draft=>{
  const order=findOrder(draft,orderId);
  if(order.status!=='PAYMENT_CLAIMED')error(409,'Нет заявления об оплате для отклонения.');
  const why=str(reason,180);
  if(why.length<8)error(400,'Укажи причину отклонения от 8 символов.');
  order.paymentReference=null;order.paymentClaimedAt=null;order.status='AWAITING_PAYMENT';
  order.reviewAudit={method:'manual_rejection',reason:why,reviewedAt:clock()};
  order.updatedAt=clock();
  return safeOrder(order);
 });
 const cancel=({token,orderId}={})=>mutate(draft=>{
  const client=accountFor(draft,token),order=findOrder(draft,orderId);
  if(order.clientId!==client.id)error(404,'Заявка не найдена.');
  if(!['QUOTE_REQUESTED','AWAITING_PAYMENT'].includes(order.status)||order.stripeCheckout?.id)
   error(409,'Заявка с оформленным Stripe Checkout требует проверки владельцем перед отменой.');
  order.status='CANCELLED';order.updatedAt=clock();
  return safeOrder(order);
 });
 // Query a quote only using its own customer's token. Never trust an
 // orderId supplied from another account or a client-supplied amount.
 // The owner can only RESERVE a proposed budget after a live, signed,
 // provider-verified payment. This never creates a GPU job or spends money.
 const planProduction=({orderId,estimatedGpuCostCents,maxGpuCostCents,ownerConfirmation}={})=>mutate(draft=>{
  const order=findOrder(draft,orderId);
  if(order.production){
   if(order.production.estimatedGpuCostCents===estimatedGpuCostCents&&
    order.production.maxGpuCostCents===maxGpuCostCents)
    return publicProductionStatus(order);
   error(409,'Для заказа уже записан план расходов. Изменение требует отдельной процедуры.');
  }
  const planned=evaluateProductionBudget({
   order,estimatedGpuCostCents,maxGpuCostCents,ownerConfirmation
  });
  order.production={...planned,createdAt:clock()};
  order.updatedAt=clock();
  return publicProductionStatus(order);
 });
 // Owner-only work queue. It NEVER starts or pays for an external GPU.
 const recordAdverseStripe=({eventId,type,paymentIntentId,amountCents,currency,mode,status}={})=>mutate(draft=>{
  if(!/^evt_[A-Za-z0-9]{10,256}$/.test(eventId||'')||
     !/^pi_[A-Za-z0-9]{10,256}$/.test(paymentIntentId||'')||
     !['charge.refunded','charge.dispute.created'].includes(type)||
     !['REFUND_REVIEW','DISPUTE_REVIEW'].includes(status)||
     currency!=='EUR'||!Number.isSafeInteger(amountCents)||amountCents<=0||
     !['test','live'].includes(mode))
   error(400,'Неверные данные проверки возврата Stripe.');
  if(draft.stripeEvents.includes(eventId))
   return {replayed:true,productionStopped:true,gpuDispatchAuthorized:false};
  const matches=draft.orders.filter(order=>
   order.reviewAudit?.method==='stripe_signed_webhook'&&
   order.reviewAudit?.paymentIntentId===paymentIntentId&&
   order.reviewAudit?.mode===mode
  );
  if(matches.length!==1)error(409,'Не удалось связать возврат с проверенным платежом.');
  if(draft.stripeEvents.length>=5000)error(503,'Журнал Stripe заполнен.');
  const order=matches[0];
  if(!['PAID_STRIPE_CONFIRMED','STRIPE_TEST_CONFIRMED','PAYMENT_REVIEW_REQUIRED'].includes(order.status))
   error(409,'Возврат относится к заказу с недопустимым статусом.');
  const now=clock();
  order.status='PAYMENT_REVIEW_REQUIRED';order.updatedAt=now;
  order.adversePayment={type,status,amountCents,paymentIntentId,eventId,
   createdAt:now,requiresOwnerAction:true};
  const waiting=draft.workJobs.find(x=>x.orderId===order.id&&x.status==='WAITING_EXTERNAL_GPU');
  if(waiting){
   waiting.status='CANCELLED';waiting.cancelledAt=now;
   waiting.cancelReason='Stripe refund/dispute: production blocked';
  }
  draft.stripeEvents.push(eventId);
  return {orderId:order.id,productionStopped:true,
   deliverableAccessRevoked:true,paid:false,replayed:false,
   gpuDispatchAuthorized:false};
 });
 const deliveryTarget=({orderId,token,owner=false}={})=>{
  const order=findOrder(state,orderId);
  if(!owner){
   const client=accountFor(state,token);
   if(order.clientId!==client.id)error(404,'Заказ не найден.');
  }
  if(order.status!=='PAID_STRIPE_CONFIRMED'||order.reviewAudit?.mode!=='live'||
     order.reviewAudit?.method!=='stripe_signed_webhook')
   error(409,'Выдача доступна только после подтверждённой реальной оплаты.');
  if(!owner&&!order.delivery?.sha256)
   error(404,'Готовый файл ещё не загружен.');
  return {orderId:order.id,clientId:order.clientId,
   bytes:order.delivery?.bytes||0,sha256:order.delivery?.sha256||null,
   durationSeconds:order.durationSeconds,sceneCount:order.sceneCount,
   alreadyDelivered:Boolean(order.delivery?.sha256)};
 };
 const confirmDelivery=({orderId,bytes,sha256,width,height,durationSeconds,codec}={})=>mutate(draft=>{
  const order=findOrder(draft,orderId);
  if(order.status!=='PAID_STRIPE_CONFIRMED'||order.reviewAudit?.mode!=='live'||
     order.reviewAudit?.method!=='stripe_signed_webhook')
   error(409,'Оплата заказа больше не позволяет выдачу.');
  if(order.delivery)error(409,'Для заказа уже загружен готовый файл.');
  if(!Number.isSafeInteger(bytes)||bytes<4096||bytes>40*1024*1024||
     !/^[0-9a-f]{64}$/.test(sha256||'')||
     width!==720||height!==1280||codec!=='h264'||
     !Number.isFinite(durationSeconds)||durationSeconds<8||durationSeconds>90||
     Math.abs(durationSeconds-order.durationSeconds)>12)
   error(400,'Готовый MP4 не соответствует техническому формату заказа.');
  order.delivery={
   filename:'golosovaya-'+order.id+'.mp4',bytes,sha256,
   durationSeconds,width,height,codec,createdAt:clock(),ownerApproved:true
  };
  order.updatedAt=clock();
  const job=draft.workJobs.find(x=>x.orderId===order.id&&x.status==='WAITING_EXTERNAL_GPU');
  if(job){
   job.status='DELIVERED_MANUALLY';job.deliveredAt=clock();
   job.spentCents=0;job.providerJobId=null;job.dispatchCount=0;
  }
  return safeOrder(order,draft.workJobs);
 });
 const enqueueProduction=({orderId,confirmation}={})=>mutate(draft=>{
  const order=findOrder(draft,orderId);
  const proposal=enqueueOffline({order,jobs:draft.workJobs,clock,confirmation});
  if(!proposal.existing)draft.workJobs.push(proposal.job);
  order.updatedAt=clock();
  return publicProductionQueue(order,draft.workJobs);
 });
 const cancelProduction=({orderId,reason}={})=>mutate(draft=>{
  const order=findOrder(draft,orderId);
  const job=draft.workJobs.find(x=>x.orderId===order.id);
  if(!job)error(404,'GPU-заявка не найдена.');
  cancelOffline({job,reason,clock});
  order.updatedAt=clock();
  return publicProductionQueue(order,draft.workJobs);
 });
 const productionTicket=({orderId}={})=>{
  const order=findOrder(state,orderId);
  const job=state.workJobs.find(x=>x.orderId===order.id);
  return ownerTicket({order,job,position:publicProductionQueue(order,state.workJobs)?.position});
 };
 const productionQueue=()=>({
  ...queueSummary(state.workJobs),
  jobs:state.workJobs.map(job=>{
   const order=state.orders.find(o=>o.id===job.orderId);
   return {...publicProductionQueue(order,state.workJobs),
    clientLabel:state.clients.find(c=>c.id===job.clientId)?.label||'Клиент',
    title:order?.title||'Заказ',orderId:job.orderId};
  })
 });
 const checkoutTarget=({token,orderId}={})=>{
  const client=accountFor(state,token),order=findOrder(state,orderId);
  if(order.clientId!==client.id)error(404,'Заявка не найдена.');
  if(order.status!=='AWAITING_PAYMENT'||!order.quote||
    !Number.isInteger(order.quote.amountCents))
   error(409,'Заказ ещё не готов для Stripe Checkout.');
  return {
   id:order.id,clientId:client.id,title:order.title,
   quote:{amountCents:order.quote.amountCents,currency:order.quote.currency},
   status:order.status,
   existingSession:order.stripeCheckout?{...order.stripeCheckout}:null
  };
 };
 const attachCheckout=({token,orderId,session}={})=>mutate(draft=>{
  const client=accountFor(draft,token),order=findOrder(draft,orderId);
  if(order.clientId!==client.id)error(404,'Заявка не найдена.');
  if(order.status!=='AWAITING_PAYMENT'||!order.quote)
   error(409,'Эту заявку нельзя отправить в Stripe Checkout.');
  if(!session||session.orderId!==order.id||session.clientId!==client.id||
    session.amountCents!==order.quote.amountCents||session.currency!=='eur'||
    !/^cs_(test|live)_[A-Za-z0-9]{12,256}$/.test(session.id||'')||
    !/^https:\/\/checkout\.stripe\.com\//.test(session.url||''))
   error(409,'Stripe-сессия не соответствует заказу, клиенту и утверждённой цене.');
  if(order.stripeCheckout){
   if(order.stripeCheckout.id!==session.id)
    error(409,'У заказа уже есть другая Stripe-сессия.');
   return {id:order.id,url:order.stripeCheckout.url,
    mode:order.stripeCheckout.mode,existing:true};
  }
  order.stripeCheckout={id:session.id,url:session.url,mode:session.mode,
   amountCents:session.amountCents,createdAt:clock(),expiresAt:session.expiresAt};
  order.updatedAt=clock();
  return {id:order.id,url:session.url,mode:session.mode,existing:false};
 });
 // Called ONLY after a verified raw-body HMAC webhook; no client routes can
 // invoke this. Replays and simultaneous attempts serialize in the ledger.
 const confirmStripe=({eventId,orderId,clientId,sessionId,amountCents,currency,mode,paymentIntentId}={})=>mutate(draft=>{
  if(!/^evt_[A-Za-z0-9]{10,256}$/.test(eventId||''))
   error(400,'Недопустимый Stripe event ID.');
  if(draft.stripeEvents.includes(eventId))
   return {replayed:true,orderId,alreadyConfirmed:true,gpuDispatchAuthorized:false};
  if(draft.stripeEvents.length>=5000)error(503,'Журнал Stripe webhook переполнен — требуется обслуживание.');
  const order=findOrder(draft,orderId),session=order.stripeCheckout;
  if(!session||session.id!==sessionId||session.mode!==mode||
   session.amountCents!==amountCents||order.clientId!==clientId||
   currency!=='EUR'||order.quote?.currency!=='EUR'||
   order.quote?.amountCents!==amountCents)
   error(409,'Stripe webhook не соответствует исходному заказу, получателю или сумме.');
  if(order.status===(mode==='test'?'STRIPE_TEST_CONFIRMED':'PAID_STRIPE_CONFIRMED')){
   draft.stripeEvents.push(eventId);
   return {replayed:true,orderId,alreadyConfirmed:true,gpuDispatchAuthorized:false};
  }
  if(order.status!=='AWAITING_PAYMENT')error(409,'Заказ сменил состояние до подтверждения Stripe.');
  order.status=mode==='test'?'STRIPE_TEST_CONFIRMED':'PAID_STRIPE_CONFIRMED';
  order.paidReviewedAt=mode==='live'?clock():null;order.updatedAt=clock();
  order.paymentReference=sessionId;
  order.reviewAudit={method:'stripe_signed_webhook',
   eventId,sessionId,verifiedAt:order.updatedAt,
   paymentIntentId:/^pi_[A-Za-z0-9]{10,256}$/.test(paymentIntentId||'')?paymentIntentId:null,
   amountCents,currency,mode};
  draft.stripeEvents.push(eventId);
  return {orderId,paid:mode==='live',testMode:mode==='test',replayed:false,
   autoPaymentVerified:mode==='live',gpuDispatchAuthorized:false};
 });

 return Object.freeze({invite,revoke,listAdmin,listClient,create,quote,claim,verify,reject,cancel,checkoutTarget,attachCheckout,confirmStripe,recordAdverseStripe,deliveryTarget,confirmDelivery,planProduction,enqueueProduction,cancelProduction,productionTicket,productionQueue,readiness});
}
