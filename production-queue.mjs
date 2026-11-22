// Owner-only production queue, no GPU network access, no API keys.
// These are offline production handoff records, NOT live cloud GPU jobs.
import {randomBytes} from 'node:crypto';
import {BudgetGateError} from './production-budget.mjs';

const fail=(statusCode,message)=>{throw new BudgetGateError(statusCode,message);};
const WORK=/^work_[0-9a-f]{24}$/;
const ORDER=/^ord_[0-9a-f]{24}$/;
const CONFIRM='QUEUE_OFFLINE_ONLY_NO_GPU_SPEND';
export const QUEUE_LIMIT=25,CLIENT_QUEUE_LIMIT=3;

function eligible(order){
 if(!order||order.status!=='PAID_STRIPE_CONFIRMED'||
    order.reviewAudit?.method!=='stripe_signed_webhook'||
    order.reviewAudit?.mode!=='live'||
    order.production?.status!=='AWAITING_FUNDED_GPU_PROVIDER'||
    order.production?.gpuDispatchAuthorized!==false||
    order.production?.ownerGpuSpendAuthorized!==false||
    order.production?.providerJobId!==null||
    !Number.isSafeInteger(order.production?.maxGpuCostCents)||
    !Number.isSafeInteger(order.production?.estimatedGpuCostCents)||
    order.production.maxGpuCostCents<order.production.estimatedGpuCostCents||
    order.production.estimatedGpuCostCents<100||
    !Number.isSafeInteger(order.quote?.amountCents)||
    order.production.maxGpuCostCents>Math.floor(order.quote.amountCents*0.65))
   fail(409,'Заказу требуется подтверждённая LIVE-оплата Stripe и ограниченный бюджет GPU.');
}
const queued=job=>job.status==='WAITING_EXTERNAL_GPU';
function publicJob(job,{position=null}={}){
 if(!job)return null;
 return {
  id:job.id,orderId:job.orderId,status:job.status,
  createdAt:job.createdAt,cancelledAt:job.cancelledAt||null,
  deliveredAt:job.deliveredAt||null,
  position:queued(job)?position:null,
  currency:'EUR',estimatedGpuCostCents:job.estimatedGpuCostCents,
  maxGpuCostCents:job.maxGpuCostCents,providerJobId:null,
  gpuDispatchAuthorized:false,ownerGpuSpendAuthorized:false,
  externalGpuConnected:false,
  note:queued(job)?
   'Ожидает внешнюю видеокарту, предоставленную исполнителем/клиентом. Денежные средства и GPU здесь не расходуются.':
   job.status==='DELIVERED_MANUALLY'?
    'Готовый MP4 проверен владельцем и загружен в защищённое хранилище; GPU не запускался автоматически.':
    'Запись ожидания отменена либо заблокирована по платёжному событию; GPU не запускался.'
 };
}
export function queuePosition(jobs,jobId){
 // Persistent array insertion order is the authoritative FIFO sequence;
 // even orders recorded in the same millisecond retain their proper place.
 const active=jobs.filter(queued);
 const index=active.findIndex(job=>job.id===jobId);
 return index>=0?index+1:null;
}
export function queueSummary(jobs=[]){
 const active=jobs.filter(queued);
 return {
  status:'OFFLINE_ONLY',waiting:active.length,limit:QUEUE_LIMIT,
  readyToDispatch:0,activeGpuJobs:0,providerConnected:false,
  totalGpuSpendCents:0,networkGpuCalls:0,
  gpuDispatchAuthorized:false,
  note:'Это очередь подготовки заданий. Автоматический GPU не подключён.'
 };
}
export function enqueueOffline({order,jobs=[],clock=()=>new Date().toISOString(),confirmation}={}){
 eligible(order);
 if(!ORDER.test(order.id)||!/^client_[0-9a-f]{24}$/.test(order.clientId||''))
  fail(400,'Недействительный заказ или клиент.');
 const existing=jobs.find(job=>job.orderId===order.id);
 if(existing){
  if(existing.status!=='WAITING_EXTERNAL_GPU')
   fail(409,'Ранее созданная очередь для заказа была отменена. Новый запрос требует отдельной процедуры.');
  return {job:existing,existing:true,position:queuePosition(jobs,existing.id)};
 }
 if(confirmation!==CONFIRM)
  fail(403,'Владелец должен отдельно согласиться с записью БЕЗ запуска GPU.');
 if(jobs.length>=1000)fail(429,'Лимит истории очереди достигнут.');
 if(jobs.filter(queued).length>=QUEUE_LIMIT)
  fail(429,'Очередь ожидания GPU заполнена.');
 if(jobs.filter(job=>queued(job)&&job.clientId===order.clientId).length>=CLIENT_QUEUE_LIMIT)
  fail(429,'Слишком много активных заявок одного клиента.');
 const job={
  id:'work_'+randomBytes(12).toString('hex'),
  orderId:order.id,clientId:order.clientId,status:'WAITING_EXTERNAL_GPU',
  createdAt:clock(),cancelledAt:null,
  maxGpuCostCents:order.production.maxGpuCostCents,
  estimatedGpuCostCents:order.production.estimatedGpuCostCents,
  providerJobId:null,spentCents:0,dispatchCount:0,
  serviceAccountToken:null
 };
 return {job,existing:false,position:queuePosition([...jobs,job],job.id)};
}
export function cancelOffline({job,reason,clock=()=>new Date().toISOString()}={}){
 if(!job||!WORK.test(job.id))fail(404,'Задача GPU не найдена.');
 if(job.status!=='WAITING_EXTERNAL_GPU')
  fail(409,'Эта задача уже отменена либо вышла из режима ожидания.');
 const cleaned=String(reason||'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,160);
 if(cleaned.length<8)fail(400,'Укажи причину отмены не короче восьми символов.');
 job.status='CANCELLED';job.cancelledAt=clock();
 job.cancelReason=cleaned;
 return publicJob(job);
}
export function ownerTicket({order,job,position}={}){
 eligible(order);
 if(!job||!WORK.test(job.id)||job.orderId!==order.id||
    job.clientId!==order.clientId||job.status!=='WAITING_EXTERNAL_GPU')
  fail(409,'Нет активного назначения для этого заказа.');
 if(job.maxGpuCostCents!==order.production.maxGpuCostCents||
    job.estimatedGpuCostCents!==order.production.estimatedGpuCostCents)
  fail(409,'Бюджет задания изменился после постановки в очередь.');
 const brief=String(order.brief||'').slice(0,1500);
 const title=String(order.title||'').slice(0,110);
 if(brief.length<20||title.length<8||!Number.isInteger(order.sceneCount)||
    order.sceneCount<1||order.sceneCount>10)
  fail(409,'Нет проверенных исходных данных для внешнего исполнителя.');
 return {
  schema:'studio-external-gpu-ticket-v1',
  orderId:order.id,workId:job.id,queuePosition:position,
  createdAt:job.createdAt,
  mode:'OFFLINE_OPERATOR_HANDOFF',transport:'owner-download-only',
  model:'Tongyi-MAI/Z-Image-Turbo',
  imageWidth:720,imageHeight:1280,
  scenesRequested:order.sceneCount,secondsRequested:order.durationSeconds,
  title,brief,
  budget:{currency:'EUR',
   estimatedGpuCostCents:job.estimatedGpuCostCents,
   maxGpuCostCents:job.maxGpuCostCents,
   reservedCents:0,spentCents:0},
  noPaymentCredentials:true,noClientAccessToken:true,
  executable:false,providerJobId:null,gpuDispatchAuthorized:false,
  note:'Только техническое задание. Запусти на собственной GPU вручную после проверки клиента, лицензий и стоимости. Не публикуй приватные данные.'
 };
}
export function publicProductionQueue(order,jobs){
 const job=jobs.find(item=>item.orderId===order?.id);
 if(!job)return null;
 return publicJob(job,{position:queuePosition(jobs,job.id)});
}
