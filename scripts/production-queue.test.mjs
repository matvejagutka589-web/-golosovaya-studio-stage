import test from 'node:test';
import assert from 'node:assert/strict';
import {
 QUEUE_LIMIT,CLIENT_QUEUE_LIMIT,queueSummary,enqueueOffline,queuePosition,
 cancelOffline,ownerTicket,publicProductionQueue
} from '../production-queue.mjs';

const order=(id='a',client='b')=>({
 id:'ord_'+(id.length===24?id:id.repeat(24)),
 clientId:'client_'+(client.length===24?client:client.repeat(24)),
 status:'PAID_STRIPE_CONFIRMED',
 reviewAudit:{method:'stripe_signed_webhook',mode:'live'},
 quote:{amountCents:3500,currency:'EUR'},
 title:'Cinematic historical railway short',
 brief:'Atmospheric narrative of a mysterious conductor finding hidden papers in a train compartment.',
 durationSeconds:34,sceneCount:7,
 production:{
  status:'AWAITING_FUNDED_GPU_PROVIDER',
  maxGpuCostCents:1000,estimatedGpuCostCents:600,
  providerJobId:null,ownerGpuSpendAuthorized:false,gpuDispatchAuthorized:false
 }
});
const make=(o,jobs=[])=>enqueueOffline({
 order:o,jobs,clock:()=> '2026-11-22T19:23:12.000Z',
 confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'
});
test('queue is explicitly OFFLINE: creating a handoff never starts or pays a GPU',()=>{
 const o=order(),next=make(o),entry=next.job;
 assert.equal(next.existing,false);
 assert.equal(next.position,1);
 assert.match(entry.id,/^work_[0-9a-f]{24}$/);
 assert.equal(entry.status,'WAITING_EXTERNAL_GPU');
 assert.equal(entry.providerJobId,null);
 assert.equal(entry.spentCents,0);
 assert.equal(entry.dispatchCount,0);
 assert.equal(entry.serviceAccountToken,null);
 const publicView=publicProductionQueue(o,[entry]);
 assert.equal(publicView.gpuDispatchAuthorized,false);
 assert.equal(publicView.ownerGpuSpendAuthorized,false);
 assert.equal(publicView.externalGpuConnected,false);
 assert.equal(publicView.position,1);
 assert.deepEqual(queueSummary([entry]).totalGpuSpendCents,0);
});
test('FIFO queue is stable even for simultaneous timestamps and independent tenants',()=>{
 const a=order('a','a'),b=order('b','b'),c=order('c','c');
 const jobs=[make(a).job];
 jobs.push(make(b,jobs).job);
 jobs.push(make(c,jobs).job);
 assert.deepEqual(jobs.map(j=>queuePosition(jobs,j.id)),[1,2,3]);
 assert.deepEqual(jobs.map(j=>publicProductionQueue({id:j.orderId},jobs).position),[1,2,3]);
 assert.equal(queueSummary(jobs).waiting,3);
});
test('repeated enqueue does not create another job or change its ID',()=>{
 const o=order();
 const first=make(o);
 const repeated=enqueueOffline({order:o,jobs:[first.job],confirmation:'INVALID'});
 assert.equal(repeated.existing,true);
 assert.equal(repeated.job.id,first.job.id);
 assert.equal(repeated.position,1);
});
test('queue refuses unsigned manual payment, Stripe test event, or arbitrary ceiling',()=>{
 for(const bad of [
  {...order(),status:'STRIPE_TEST_CONFIRMED'},
  {...order(),status:'PAID_REVIEWED'},
  {...order(),status:'AWAITING_PAYMENT'},
  {...order(),reviewAudit:{method:'manual_owner_review',mode:'live'}},
  {...order(),reviewAudit:{method:'stripe_signed_webhook',mode:'test'}},
  {...order(),production:{...order().production,maxGpuCostCents:3000}},
  {...order(),production:{...order().production,providerJobId:'gpu-123'}},
  {...order(),production:{...order().production,gpuDispatchAuthorized:true}},
  {...order(),production:{...order().production,status:'GPU_RUNNING'}}
 ])assert.throws(()=>make(bad),/LIVE|бюджет|подтвержд/);
 assert.throws(()=>enqueueOffline({order:order(),confirmation:'NOT_APPROVED'}),{statusCode:403});
});
test('queue has strict capacity and customer concentration limits',()=>{
 const o=order('a','a'),sameClient=[];
 for(let i=0;i<CLIENT_QUEUE_LIMIT;i++){
  const newOrder=order((i+1).toString(16),'b');
  sameClient.push(make(newOrder,sameClient).job);
 }
 assert.equal(sameClient.length,CLIENT_QUEUE_LIMIT);
 assert.throws(()=>make(order('e','b'),sameClient),{statusCode:429});
 const jobs=[];
 for(let i=0;i<QUEUE_LIMIT;i++){
  const hex=i.toString(16).padStart(24,'0');
  const tenant=(i+1).toString(16).padStart(24,'0');
  jobs.push(make(order(hex,tenant),jobs).job);
 }
 assert.equal(queueSummary(jobs).waiting,QUEUE_LIMIT);
 assert.throws(()=>make(order('f','e'),jobs),{statusCode:429});
});
test('owner ticket includes bounded job description and cost, never access credentials',()=>{
 const o=order(),entry=make(o).job;
 const ticket=ownerTicket({order:o,job:entry,position:1});
 assert.equal(ticket.schema,'studio-external-gpu-ticket-v1');
 assert.equal(ticket.executable,false);
 assert.equal(ticket.gpuDispatchAuthorized,false);
 assert.equal(ticket.providerJobId,null);
 assert.equal(ticket.budget.maxGpuCostCents,1000);
 assert.equal(ticket.budget.spentCents,0);
 assert.equal(ticket.scenesRequested,7);
 assert.match(ticket.brief,/mysterious conductor/);
 const asJson=JSON.stringify(ticket);
 for(const sensitive of ['tokenHash','stripeCheckout','Authorization','sk_live_','whsec_','access_code']) {
  assert.ok(!asJson.includes(sensitive));
 }
 const fake={...entry,clientId:'client_'+('c'.repeat(24))};
 assert.throws(()=>ownerTicket({order:o,job:fake}),{statusCode:409});
});
test('cancellation is explicit, irreversible in this minimal queue, and no auto-refund is claimed',()=>{
 const o=order(),first=make(o),jobs=[first.job];
 const cancelled=cancelOffline({
  job:jobs[0],reason:'External GPU funding was not confirmed',
  clock:()=> '2026-11-22T20:00:00Z'
 });
 assert.equal(cancelled.status,'CANCELLED');
 assert.equal(cancelled.position,null);
 assert.equal(queueSummary(jobs).waiting,0);
 assert.equal(publicProductionQueue(o,jobs).gpuDispatchAuthorized,false);
 assert.throws(()=>ownerTicket({order:o,job:jobs[0]}),{statusCode:409});
 assert.throws(()=>make(o,jobs),{statusCode:409});
 assert.throws(()=>cancelOffline({job:jobs[0],reason:'Another reason'}),{statusCode:409});
});
