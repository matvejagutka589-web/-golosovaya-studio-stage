import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,stat} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {openClientOrders,OrderError} from '../client-orders.mjs';

const baseTime='2026-11-22T16:00:00.000Z';
async function studio(t){
 const root=await mkdtemp(path.join(os.tmpdir(),'studio-orders-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 return {root,ledger:await openClientOrders({root,clock:()=>baseTime})};
}
const request=(token)=>({
 token,title:'Secrets of the abandoned station',
 brief:'Documentary story about a retired rail worker, his hidden records and atmospheric archival scenes.',
 durationSeconds:36,sceneCount:7
});
test('client registry starts disabled for payment and GPU and has no external provider calls',async t=>{
 const {ledger}=await studio(t),readiness=ledger.readiness();
 assert.equal(readiness.inviteOnly,true);
 assert.equal(readiness.automaticCheckoutConfigured,false);
 assert.equal(readiness.acceptsMoney,false);
 assert.equal(readiness.autoPaymentVerification,false);
 assert.equal(readiness.gpuProvisioningConfigured,false);
 assert.equal(readiness.gpuDispatchAuthorized,false);
 assert.deepEqual(ledger.listAdmin().orders,[]);
});
test('owner issues a unique 256-bit customer access key stored only as a hash',async t=>{
 const {ledger,root}=await studio(t);
 const invitation=await ledger.invite({label:'Customer One'});
 assert.match(invitation.token,/^[A-Za-z0-9_-]{43}$/);
 assert.match(invitation.clientId,/^client_[a-f0-9]{24}$/);
 const saved=await readFile(path.join(root,'studio-client-orders-v1.json'),'utf8');
 assert.ok(!saved.includes(invitation.token),'bearer key must never be in persisted JSON');
 assert.ok(!JSON.stringify(ledger.listAdmin()).includes(invitation.token),'owner list must not repeat secret');
 assert.equal(ledger.listClient(invitation.token).client.label,'Customer One');
 const file=await stat(path.join(root,'studio-client-orders-v1.json'));
 assert.equal(file.mode&0o077,0,'order ledger is private to the service account');
 await assert.rejects(()=>Promise.resolve().then(()=>ledger.listClient('invalid-key')),OrderError);
});
test('two customers cannot read, modify, or cancel each other orders',async t=>{
 const {ledger}=await studio(t);
 const one=(await ledger.invite({label:'Company Alpha'})).token;
 const two=(await ledger.invite({label:'Company Beta'})).token;
 const saved=await ledger.create(request(one));
 assert.equal(ledger.listClient(one).orders.length,1);
 assert.equal(ledger.listClient(two).orders.length,0);
 await assert.rejects(()=>ledger.claim({token:two,orderId:saved.id,reference:'REF-2026-ABC'}),{statusCode:404});
 await assert.rejects(()=>ledger.cancel({token:two,orderId:saved.id}),{statusCode:404});
 assert.equal(ledger.listClient(one).orders[0].status,'QUOTE_REQUESTED');
});
test('owners can quote but clients cannot forge paid state with their own input',async t=>{
 const {ledger}=await studio(t);
 const token=(await ledger.invite({label:'Studio Client'})).token;
 const created=await ledger.create(request(token));
 assert.equal(created.paid,false);
 assert.equal(created.quote,null);
 const quoted=await ledger.quote({orderId:created.id,amountCents:1950});
 assert.equal(quoted.status,'AWAITING_PAYMENT');
 assert.equal(quoted.quote.amountCents,1950);
 assert.equal(quoted.quote.checkoutAvailable,false);
 assert.equal(quoted.quote.paymentLink,null);
 await assert.rejects(()=>ledger.claim({token,orderId:created.id,reference:'x'}),{statusCode:400});
 const submitted=await ledger.claim({token,orderId:created.id,reference:'TXN-CLIENT-2026'});
 assert.equal(submitted.status,'PAYMENT_CLAIMED');
 assert.equal(submitted.paid,false);
 assert.equal(submitted.gpuDispatchAuthorized,false);
 assert.equal(submitted.autoPaymentVerified,false);
 await assert.rejects(()=>ledger.quote({orderId:created.id,amountCents:5000}),{statusCode:409});
 await assert.rejects(()=>ledger.verify({
  orderId:created.id,externalReference:'TXN-CLIENT-2026',confirmation:'client said it was paid'
 }),{statusCode:403});
 await assert.rejects(()=>ledger.verify({
  orderId:created.id,externalReference:'DIFFERENT',confirmation:'EXTERNAL_FUNDS_VERIFIED_MANUALLY'
 }),{statusCode:409});
 assert.equal(ledger.listClient(token).orders[0].status,'PAYMENT_CLAIMED');
 const paid=await ledger.verify({
  orderId:created.id,externalReference:'TXN-CLIENT-2026',
  confirmation:'EXTERNAL_FUNDS_VERIFIED_MANUALLY'
 });
 assert.equal(paid.status,'PAID_REVIEWED');
 assert.equal(paid.paid,true);
 assert.equal(paid.gpuDispatchAuthorized,false,'manual reconciliation must never execute GPU');
 assert.equal(ledger.listAdmin().orders[0].reviewAudit.method,'manual_owner_review');
});
test('fraudulent or incorrect payment claims can be rejected without marking funds received',async t=>{
 const {ledger}=await studio(t),token=(await ledger.invite({label:'Client Beta'})).token;
 const order=await ledger.create(request(token));
 await ledger.quote({orderId:order.id,amountCents:3100});
 await ledger.claim({token,orderId:order.id,reference:'TR-TEST-111'});
 await assert.rejects(()=>ledger.reject({orderId:order.id,reason:'no'}),{statusCode:400});
 const result=await ledger.reject({orderId:order.id,reason:'External transaction not found'});
 assert.equal(result.status,'AWAITING_PAYMENT');
 assert.equal(result.paid,false);
 assert.equal(result.paymentReference,null);
 assert.equal(result.gpuDispatchAuthorized,false);
});
test('client can cancel unsigned quote only, not bypass disputed payment review',async t=>{
 const {ledger}=await studio(t),token=(await ledger.invite({label:'Client Gamma'})).token;
 const first=await ledger.create(request(token));
 assert.equal((await ledger.cancel({token,orderId:first.id})).status,'CANCELLED');
 await assert.rejects(()=>ledger.quote({orderId:first.id,amountCents:1000}),{statusCode:409});
 const second=await ledger.create(request(token));
 await ledger.quote({orderId:second.id,amountCents:1000});
 await ledger.claim({token,orderId:second.id,reference:'TXN-2026-GAMMA'});
 await assert.rejects(()=>ledger.cancel({token,orderId:second.id}),{statusCode:409});
});
test('revoked keys cannot access accounts or submit new orders, and token cannot be recovered',async t=>{
 const {ledger}=await studio(t);
 const invite=await ledger.invite({label:'Revoke Test'});
 const id=invite.clientId;
 await ledger.revoke({clientId:id});
 assert.equal(ledger.listAdmin().clients[0].enabled,false);
 await assert.rejects(()=>ledger.create(request(invite.token)),{statusCode:403});
 assert.throws(()=>ledger.listClient(invite.token),{statusCode:403});
 assert.equal(ledger.listAdmin().clients[0].token,undefined);
});
test('serialized concurrent writes survive restart without losing claims or accounts',async t=>{
 const {ledger,root}=await studio(t),token=(await ledger.invite({label:'Parallel Orders'})).token;
 const many=await Promise.all(Array.from({length:5},()=>ledger.create(request(token))));
 assert.equal(new Set(many.map(x=>x.id)).size,5);
 await assert.rejects(()=>ledger.create(request(token)),{statusCode:429});
 const resumed=await openClientOrders({root,clock:()=>baseTime});
 const items=resumed.listClient(token).orders;
 assert.equal(items.length,5);
 assert.ok(items.every(x=>x.status==='QUOTE_REQUESTED'));
 assert.equal(resumed.listAdmin().clients.length,1);
 assert.equal(resumed.readiness().gpuDispatchAuthorized,false);
});
test('corrupt stored billing data prevents startup instead of silently resetting balances',async t=>{
 const {root}=await studio(t);
 await writeFile(path.join(root,'studio-client-orders-v1.json'),'{"version":99,"clients":[]}');
 await assert.rejects(()=>openClientOrders({root}),/Unsupported client-order ledger version/);
});
test('input and pricing bounds forbid unbounded disk or implausible invoices',async t=>{
 const {ledger}=await studio(t);
 const client=(await ledger.invite({label:'Validation Test'})).token;
 await assert.rejects(()=>ledger.create({...request(client),sceneCount:200}),{statusCode:400});
 await assert.rejects(()=>ledger.create({...request(client),durationSeconds:999}),{statusCode:400});
 await assert.rejects(()=>ledger.create({...request(client),title:'a'}),{statusCode:400});
 const order=await ledger.create(request(client));
 await assert.rejects(()=>ledger.quote({orderId:order.id,amountCents:0}),{statusCode:400});
 await assert.rejects(()=>ledger.quote({orderId:order.id,amountCents:1.5}),{statusCode:400});
});

test('Stripe session belongs exclusively to the quoted customer and locks the immutable EUR amount',async t=>{
 const {ledger,root}=await studio(t);
 const alice=(await ledger.invite({label:'Stripe Customer A'})).token;
 const bob=(await ledger.invite({label:'Stripe Customer B'})).token;
 const created=await ledger.create(request(alice));
 await ledger.quote({orderId:created.id,amountCents:1990});
 assert.equal(ledger.checkoutTarget({token:alice,orderId:created.id}).quote.amountCents,1990);
 assert.throws(()=>ledger.checkoutTarget({token:bob,orderId:created.id}),{statusCode:404});
 const session={
  id:'cs_test_'+('S'.repeat(25)),
  url:'https://checkout.stripe.com/c/pay/safe_checkout_token',
  amountCents:1990,currency:'eur',orderId:created.id,
  clientId:ledger.listAdmin().clients[0].id,mode:'test',expiresAt:2000000000
 };
 const joined=await ledger.attachCheckout({token:alice,orderId:created.id,session});
 assert.equal(joined.existing,false);
 assert.equal(joined.url,session.url);
 assert.equal((await ledger.attachCheckout({token:alice,orderId:created.id,session})).existing,true);
 await assert.rejects(()=>ledger.quote({orderId:created.id,amountCents:2100}),{statusCode:409});
 await assert.rejects(()=>ledger.cancel({token:alice,orderId:created.id}),{statusCode:409});
 await assert.rejects(()=>ledger.claim({token:alice,orderId:created.id,reference:'X-FAKE-2026'}),{statusCode:409});
 const stored=await readFile(path.join(root,'studio-client-orders-v1.json'),'utf8');
 assert.ok(!stored.includes(alice));
 assert.ok(!stored.includes(bob));
 assert.equal(ledger.listClient(bob).orders.length,0);
 assert.equal(ledger.listClient(alice).orders[0].stripeCheckoutCreated,true);
 assert.equal(ledger.listClient(alice).orders[0].paid,false);
});
test('only provider-bound, exact-amount Stripe webhook can confirm funds, no GPU',async t=>{
 const {ledger,root}=await studio(t);
 const client=(await ledger.invite({label:'Customer Stripe Trust'})).token;
 const account=ledger.listAdmin().clients[0].id;
 const newOrder=await ledger.create(request(client));
 await ledger.quote({orderId:newOrder.id,amountCents:3250});
 const session={id:'cs_test_'+('T'.repeat(25)),
  url:'https://checkout.stripe.com/c/pay/a_secure_checkout',
  amountCents:3250,currency:'eur',mode:'test',
  orderId:newOrder.id,clientId:account,expiresAt:2000000000
 };
 const paid={eventId:'evt_'+('U'.repeat(24)),orderId:newOrder.id,
  clientId:account,sessionId:session.id,amountCents:3250,
  currency:'EUR',mode:'test'};
 await assert.rejects(()=>ledger.confirmStripe(paid),{statusCode:409});
 await ledger.attachCheckout({token:client,orderId:newOrder.id,session});
 for(const modified of [
  {amountCents:3251}, {sessionId:'cs_test_'+('V'.repeat(25))},
  {clientId:'client_'+('a'.repeat(24))}, {currency:'USD'}, {mode:'live'}
 ]){
  await assert.rejects(()=>ledger.confirmStripe({...paid,...modified}),{statusCode:409});
 }
 assert.equal(ledger.listClient(client).orders[0].paid,false);
 const confirmed=await ledger.confirmStripe(paid);
 assert.equal(confirmed.paid,false);
 assert.equal(confirmed.testMode,true);
 assert.equal(confirmed.autoPaymentVerified,false);
 assert.equal(confirmed.gpuDispatchAuthorized,false);
 const current=ledger.listClient(client).orders[0];
 assert.equal(current.status,'STRIPE_TEST_CONFIRMED');
 assert.equal(current.autoPaymentVerified,false);
 assert.equal(current.paymentSource,'stripe_test');
 assert.equal(current.gpuDispatchAuthorized,false);
 const duplicated=await ledger.confirmStripe(paid);
 assert.equal(duplicated.replayed,true);
 const parallel=await Promise.all([
  ledger.confirmStripe({...paid,eventId:'evt_'+('W'.repeat(24))}),
  ledger.confirmStripe({...paid,eventId:'evt_'+('X'.repeat(24))})
 ]);
 assert.ok(parallel.every(x=>x.replayed));
 const afterRestart=await openClientOrders({root,clock:()=>baseTime});
 assert.equal(afterRestart.listClient(client).orders[0].paid,false);
 assert.equal(afterRestart.listClient(client).orders[0].gpuDispatchAuthorized,false);
 assert.equal(afterRestart.listAdmin().orders[0].reviewAudit.method,'stripe_signed_webhook');
});
test('bogus Stripe binding cannot use a different client or wrong invoice amount',async t=>{
 const {ledger}=await studio(t);
 const alice=(await ledger.invite({label:'Stripe First'})).token;
 const bob=(await ledger.invite({label:'Stripe Second'})).token;
 const created=await ledger.create(request(alice));
 await ledger.quote({orderId:created.id,amountCents:1500});
 const target=ledger.checkoutTarget({token:alice,orderId:created.id});
 const session={id:'cs_test_'+('Z'.repeat(25)),
  url:'https://checkout.stripe.com/c/pay/safe',
  amountCents:1500,currency:'eur',mode:'test',
  orderId:created.id,clientId:target.clientId
 };
 await assert.rejects(()=>ledger.attachCheckout({token:bob,orderId:created.id,session}),{statusCode:404});
 await assert.rejects(()=>ledger.attachCheckout({token:alice,orderId:created.id,session:{...session,amountCents:999}}),{statusCode:409});
 await assert.rejects(()=>ledger.attachCheckout({token:alice,orderId:created.id,session:{...session,url:'https://evil.example/checkout'}}),{statusCode:409});
 assert.equal(ledger.listClient(alice).orders[0].stripeCheckoutCreated,false);
});

test('paid live Stripe order can save a capped production budget, never dispatching GPU',async t=>{
 const {ledger,root}=await studio(t);
 const invited=await ledger.invite({label:'Budgeted Live Client'});
 const token=invited.token,clientId=invited.clientId;
 const order=await ledger.create(request(token));
 await ledger.quote({orderId:order.id,amountCents:3500});
 const session={id:'cs_live_'+('Q'.repeat(25)),
  url:'https://checkout.stripe.com/c/pay/live-test-credentials-not-used',
  amountCents:3500,currency:'eur',mode:'live',
  orderId:order.id,clientId};
 await ledger.attachCheckout({token,orderId:order.id,session});
 await ledger.confirmStripe({
  eventId:'evt_'+('R'.repeat(24)),orderId:order.id,clientId,sessionId:session.id,
  amountCents:3500,currency:'EUR',mode:'live'
 });
 assert.equal(ledger.listClient(token).orders[0].production.status,'NOT_PLANNED');
 await assert.rejects(()=>ledger.planProduction({orderId:order.id,
  estimatedGpuCostCents:600,maxGpuCostCents:3000,
  ownerConfirmation:'GPU_BUDGET_REVIEWED_NO_SPEND'}),{statusCode:409});
 const valid=await ledger.planProduction({orderId:order.id,
  estimatedGpuCostCents:600,maxGpuCostCents:1000,
  ownerConfirmation:'GPU_BUDGET_REVIEWED_NO_SPEND'});
 assert.equal(valid.gpuDispatchAuthorized,false);
 assert.equal(valid.providerJobId,null);
 assert.equal(valid.status,'AWAITING_FUNDED_GPU_PROVIDER');
 assert.equal((await ledger.planProduction({orderId:order.id,
  estimatedGpuCostCents:600,maxGpuCostCents:1000,
  ownerConfirmation:'GPU_BUDGET_REVIEWED_NO_SPEND'})).status,'AWAITING_FUNDED_GPU_PROVIDER');
 await assert.rejects(()=>ledger.planProduction({orderId:order.id,
  estimatedGpuCostCents:600,maxGpuCostCents:1100,
  ownerConfirmation:'GPU_BUDGET_REVIEWED_NO_SPEND'}),{statusCode:409});
 const restored=await openClientOrders({root,clock:()=>baseTime});
 assert.equal(restored.listClient(token).orders[0].production.gpuDispatchAuthorized,false);
 assert.equal(restored.listAdmin().orders[0].production.maxGpuCostCents,1000);
});
test('test-mode Stripe payment never lets owner reserve a GPU budget',async t=>{
 const {ledger}=await studio(t);
 const invited=await ledger.invite({label:'Stripe Test Card'});
 const order=await ledger.create(request(invited.token));
 await ledger.quote({orderId:order.id,amountCents:4000});
 await ledger.attachCheckout({token:invited.token,orderId:order.id,session:{
  id:'cs_test_'+('H'.repeat(25)),url:'https://checkout.stripe.com/c/pay/no-real-charge',
  mode:'test',amountCents:4000,currency:'eur',clientId:invited.clientId,orderId:order.id
 }});
 const testResponse=await ledger.confirmStripe({
  eventId:'evt_'+('J'.repeat(24)),orderId:order.id,clientId:invited.clientId,
  sessionId:'cs_test_'+('H'.repeat(25)),
  amountCents:4000,currency:'EUR',mode:'test'
 });
 assert.equal(testResponse.paid,false);
 assert.equal(testResponse.autoPaymentVerified,false);
 assert.equal(ledger.listClient(invited.token).orders[0].status,'STRIPE_TEST_CONFIRMED');
 await assert.rejects(()=>ledger.planProduction({orderId:order.id,
  maxGpuCostCents:500,estimatedGpuCostCents:400,
  ownerConfirmation:'GPU_BUDGET_REVIEWED_NO_SPEND'}),{statusCode:409});
 assert.equal(ledger.listClient(invited.token).orders[0].production.gpuDispatchAuthorized,false);
});

async function prepareLiveQueuedPayment(ledger,label,price=3500){
 const invited=await ledger.invite({label});
 const created=await ledger.create(request(invited.token));
 await ledger.quote({orderId:created.id,amountCents:price});
 const sessionId='cs_live_'+('K'.repeat(13))+created.id.slice(4,16);
 const eventId='evt_'+created.id.slice(4)+('F'.repeat(10));
 await ledger.attachCheckout({token:invited.token,orderId:created.id,session:{
  id:sessionId,mode:'live',orderId:created.id,clientId:invited.clientId,
  url:'https://checkout.stripe.com/c/pay/synthetic-live-unit-no-real-payment',
  amountCents:price,currency:'eur'
 }});
 await ledger.confirmStripe({eventId,orderId:created.id,clientId:invited.clientId,
  sessionId,amountCents:price,currency:'EUR',mode:'live',
  paymentIntentId:'pi_'+created.id.slice(4)+'ABCDEF'});
 await ledger.planProduction({
  orderId:created.id,estimatedGpuCostCents:600,maxGpuCostCents:1000,
  ownerConfirmation:'GPU_BUDGET_REVIEWED_NO_SPEND'
 });
 return {...invited,orderId:created.id};
}
test('live-paid budget queues exactly once, persists after restart with no GPU execution',async t=>{
 const {ledger,root}=await studio(t);
 const first=await prepareLiveQueuedPayment(ledger,'First queued client');
 const second=await prepareLiveQueuedPayment(ledger,'Second queued client');
 const a=await ledger.enqueueProduction({
  orderId:first.orderId,confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'
 });
 assert.equal(a.status,'WAITING_EXTERNAL_GPU');
 assert.equal(a.position,1);
 assert.equal(a.gpuDispatchAuthorized,false);
 assert.equal(a.ownerGpuSpendAuthorized,false);
 assert.equal(a.providerJobId,null);
 const b=await ledger.enqueueProduction({
  orderId:second.orderId,confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'
 });
 assert.equal(b.position,2);
 const again=await Promise.all(Array.from({length:4},()=>ledger.enqueueProduction({
  orderId:first.orderId,confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'
 })));
 assert.ok(again.every(x=>x.id===a.id&&x.position===1));
 assert.equal(ledger.productionQueue().jobs.length,2);
 assert.equal(ledger.productionQueue().waiting,2);
 assert.equal(ledger.productionQueue().totalGpuSpendCents,0);
 assert.equal(ledger.productionQueue().readyToDispatch,0);
 const clientOne=ledger.listClient(first.token).orders[0];
 const clientTwo=ledger.listClient(second.token).orders[0];
 assert.equal(clientOne.production.queue.id,a.id);
 assert.equal(clientOne.production.queue.position,1);
 assert.equal(clientTwo.production.queue.position,2);
 assert.ok(!JSON.stringify(clientOne).includes(second.orderId));
 const saved=await readFile(path.join(root,'studio-client-orders-v1.json'),'utf8');
 assert.ok(!saved.includes(first.token)&&!saved.includes(second.token));
 const restored=await openClientOrders({root,clock:()=>baseTime});
 assert.equal(restored.productionQueue().waiting,2);
 assert.equal(restored.listClient(first.token).orders[0].production.queue.id,a.id);
 assert.equal(restored.listClient(second.token).orders[0].production.queue.position,2);
 assert.equal(restored.readiness().queueDispatchEnabled,false);
});
test('offline work ticket requires queued live paid order and never includes private bearer keys',async t=>{
 const {ledger}=await studio(t);
 const first=await prepareLiveQueuedPayment(ledger,'One secure handoff');
 assert.throws(()=>ledger.productionTicket({orderId:first.orderId}),{statusCode:409});
 await assert.rejects(()=>ledger.enqueueProduction({
  orderId:first.orderId,confirmation:'BUY_GPU_NOW'
 }),{statusCode:403});
 const job=await ledger.enqueueProduction({orderId:first.orderId,
  confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'});
 const ticket=ledger.productionTicket({orderId:first.orderId});
 assert.equal(ticket.workId,job.id);
 assert.equal(ticket.queuePosition,1);
 assert.equal(ticket.executable,false);
 assert.equal(ticket.gpuDispatchAuthorized,false);
 assert.equal(ticket.budget.reservedCents,0);
 assert.equal(ticket.budget.maxGpuCostCents,1000);
 const output=JSON.stringify(ticket);
 assert.ok(!output.includes(first.token));
 for(const marker of ['whsec_', 'sk_live_', 'Authorization', 'tokenHash',
  'serviceAccountToken', 'stripeCheckout'])assert.ok(!output.includes(marker));
 const removed=await ledger.cancelProduction({orderId:first.orderId,
  reason:'Dedicated customer GPU is not funded'});
 assert.equal(removed.status,'CANCELLED');
 assert.equal(removed.gpuDispatchAuthorized,false);
 assert.equal(ledger.productionQueue().waiting,0);
 assert.throws(()=>ledger.productionTicket({orderId:first.orderId}),{statusCode:409});
 await assert.rejects(()=>ledger.enqueueProduction({orderId:first.orderId,
  confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'}),{statusCode:409});
});
test('manual and test payments cannot bypass offline GPU queue gate',async t=>{
 const {ledger}=await studio(t);
 const client=(await ledger.invite({label:'Unpaid queue user'})).token;
 const created=await ledger.create(request(client));
 await assert.rejects(()=>ledger.enqueueProduction({
  orderId:created.id,confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'
 }),{statusCode:409});
 await ledger.quote({orderId:created.id,amountCents:3500});
 await ledger.claim({token:client,orderId:created.id,reference:'CLAIM-ONLY-12345'});
 await ledger.verify({orderId:created.id,externalReference:'CLAIM-ONLY-12345',
  confirmation:'EXTERNAL_FUNDS_VERIFIED_MANUALLY'});
 await assert.rejects(()=>ledger.enqueueProduction({
  orderId:created.id,confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'
 }),{statusCode:409});
 const another=await ledger.invite({label:'Stripe test user'});
 const testOrder=await ledger.create(request(another.token));
 await ledger.quote({orderId:testOrder.id,amountCents:3500});
 const sessionId='cs_test_'+('U'.repeat(24));
 await ledger.attachCheckout({token:another.token,orderId:testOrder.id,session:{
  id:sessionId,clientId:another.clientId,orderId:testOrder.id,
  amountCents:3500,currency:'eur',mode:'test',
  url:'https://checkout.stripe.com/c/pay/no-money-test'
 }});
 await ledger.confirmStripe({
  eventId:'evt_'+('H'.repeat(24)),
  orderId:testOrder.id,clientId:another.clientId,sessionId,
  amountCents:3500,currency:'EUR',mode:'test'
 });
 await assert.rejects(()=>ledger.enqueueProduction({
  orderId:testOrder.id,confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'
 }),{statusCode:409});
 assert.equal(ledger.productionQueue().waiting,0);
});

test('live-paid final MP4 can be delivered only once to owner-approved customer',async t=>{
 const {ledger,root}=await studio(t);
 const alice=await prepareLiveQueuedPayment(ledger,'Delivery owner A');
 const bob=await prepareLiveQueuedPayment(ledger,'Delivery owner B');
 const waiting=await ledger.enqueueProduction({orderId:alice.orderId,
  confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'});
 assert.equal(waiting.position,1);
 assert.equal(ledger.deliveryTarget({owner:true,orderId:alice.orderId}).alreadyDelivered,false);
 assert.throws(()=>ledger.deliveryTarget({token:bob.token,orderId:alice.orderId}),{statusCode:404});
 assert.throws(()=>ledger.deliveryTarget({token:alice.token,orderId:alice.orderId}),{statusCode:404});
 await assert.rejects(()=>ledger.confirmDelivery({orderId:alice.orderId,bytes:1234,
  sha256:'a'.repeat(64),width:720,height:1280,codec:'h264',durationSeconds:34
 }),{statusCode:400});
 const delivered=await ledger.confirmDelivery({
  orderId:alice.orderId,bytes:12000,sha256:'f'.repeat(64),
  width:720,height:1280,codec:'h264',durationSeconds:34
 });
 assert.equal(delivered.delivery.ready,true);
 assert.equal(delivered.delivery.bytes,12000);
 assert.equal(delivered.production.queue.status,'DELIVERED_MANUALLY');
 assert.equal(delivered.gpuDispatchAuthorized,false);
 assert.equal(ledger.productionQueue().waiting,0);
 assert.equal(ledger.deliveryTarget({token:alice.token,orderId:alice.orderId}).sha256,'f'.repeat(64));
 await assert.rejects(()=>ledger.confirmDelivery({
  orderId:alice.orderId,bytes:13000,sha256:'a'.repeat(64),
  width:720,height:1280,codec:'h264',durationSeconds:34
 }),{statusCode:409});
 const restored=await openClientOrders({root,clock:()=>baseTime});
 assert.equal(restored.listClient(alice.token).orders[0].delivery.ready,true);
 assert.equal(restored.listClient(bob.token).orders[0].delivery.ready,false);
});
test('signed Stripe partial refund stops waiting GPU and revokes client MP4 delivery',async t=>{
 const {ledger,root}=await studio(t);
 const alice=await prepareLiveQueuedPayment(ledger,'Refund owner A');
 const pending=await ledger.enqueueProduction({orderId:alice.orderId,
  confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'});
 const intent='pi_'+alice.orderId.slice(4)+'ABCDEF';
 const bad=ledger.recordAdverseStripe({eventId:'evt_'+('x'.repeat(24)),
  type:'charge.refunded',paymentIntentId:'pi_'+('q'.repeat(24)),
  amountCents:400,currency:'EUR',mode:'live',status:'REFUND_REVIEW'});
 await assert.rejects(()=>bad,{statusCode:409});
 assert.equal(ledger.productionQueue().waiting,1);
 const event={
  eventId:'evt_'+('p'.repeat(24)),type:'charge.refunded',
  paymentIntentId:intent,amountCents:100,currency:'EUR',
  mode:'live',status:'REFUND_REVIEW'
 };
 const refunded=await ledger.recordAdverseStripe(event);
 assert.equal(refunded.productionStopped,true);
 assert.equal(refunded.deliverableAccessRevoked,true);
 assert.equal(refunded.gpuDispatchAuthorized,false);
 assert.equal(ledger.productionQueue().waiting,0);
 const item=ledger.listClient(alice.token).orders[0];
 assert.equal(item.status,'PAYMENT_REVIEW_REQUIRED');
 assert.equal(item.paid,false);
 assert.equal(item.delivery.ready,false);
 assert.equal(item.production.queue.status,'CANCELLED');
 assert.throws(()=>ledger.deliveryTarget({token:alice.token,orderId:alice.orderId}),{statusCode:409});
 assert.equal((await ledger.recordAdverseStripe(event)).replayed,true);
 await assert.rejects(()=>ledger.enqueueProduction({orderId:alice.orderId,
  confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'}),{statusCode:409});
 const restored=await openClientOrders({root,clock:()=>baseTime});
 assert.equal(restored.listClient(alice.token).orders[0].status,'PAYMENT_REVIEW_REQUIRED');
 assert.equal(restored.productionQueue().waiting,0);
});
test('dispute after MP4 delivery immediately revokes access, even if file persists',async t=>{
 const {ledger}=await studio(t);
 const alice=await prepareLiveQueuedPayment(ledger,'Disputed delivery test');
 await ledger.confirmDelivery({orderId:alice.orderId,bytes:15000,sha256:'d'.repeat(64),
  width:720,height:1280,codec:'h264',durationSeconds:34});
 assert.equal(ledger.listClient(alice.token).orders[0].delivery.ready,true);
 const result=await ledger.recordAdverseStripe({
  eventId:'evt_'+('z'.repeat(24)),
  type:'charge.dispute.created',paymentIntentId:'pi_'+alice.orderId.slice(4)+'ABCDEF',
  amountCents:3500,currency:'EUR',mode:'live',status:'DISPUTE_REVIEW'
 });
 assert.equal(result.deliverableAccessRevoked,true);
 assert.equal(ledger.listClient(alice.token).orders[0].delivery.ready,false);
 assert.throws(()=>ledger.deliveryTarget({token:alice.token,orderId:alice.orderId}),{statusCode:409});
 assert.equal(ledger.productionQueue().activeGpuJobs,0);
});
