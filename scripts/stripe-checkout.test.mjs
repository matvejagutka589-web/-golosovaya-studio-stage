import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {
 checkoutConfig,publicCheckoutReadiness,createCheckout,verifyStripeWebhook,
 paidSessionEvent,adverseStripeEvent,StripeBridgeError
} from '../stripe-checkout.mjs';

const ORDER='ord_'+'a'.repeat(24),CLIENT='client_'+'b'.repeat(24);
const CONFIG={
 STUDIO_FREE_ONLY:'0',
 STUDIO_STRIPE_CHECKOUT_ENABLED:'1',
 STUDIO_STRIPE_SECRET_KEY:'sk_test_'+('A'.repeat(32)),
 STUDIO_STRIPE_WEBHOOK_SECRET:'whsec_'+('B'.repeat(32)),
 STUDIO_STRIPE_PUBLIC_BASE_URL:'https://studio.example.test'
};
const cfg=()=>checkoutConfig(CONFIG);
const order=()=>({id:ORDER,status:'AWAITING_PAYMENT',
 title:'Historical Documentary Video',quote:{amountCents:1990,currency:'EUR'}});
const session=()=>({
 id:'cs_test_'+('1'.repeat(25)),object:'checkout.session',
 mode:'payment',currency:'eur',amount_total:1990,
 payment_status:'paid',status:'complete',client_reference_id:ORDER,
 metadata:{studio_order_id:ORDER,studio_client_id:CLIENT},
 url:'https://checkout.stripe.com/c/pay/someSessionToken'
});
const event=(type='checkout.session.completed')=>({
 id:'evt_'+('a'.repeat(24)),object:'event',type,livemode:false,
 data:{object:session()}
});
function sign(e,{secret=cfg().webhookSecret,now=Math.floor(Date.now()/1000)}={}){
 const raw=Buffer.from(JSON.stringify(e));
 const digest=createHmac('sha256',secret).update(String(now)+'.').update(raw).digest('hex');
 return {raw,header:'t='+now+',v1='+digest,now};
}
test('free-only default prevents checkout even when all Stripe credentials and live switches are present',()=>{
 const configured={...CONFIG,STUDIO_STRIPE_SECRET_KEY:'sk_live_'+('C'.repeat(32)),
  STUDIO_STRIPE_LIVE_ALLOWED:'1'};
 const free=checkoutConfig({...configured,STUDIO_FREE_ONLY:'1'});
 const withoutFlag={...configured};delete withoutFlag.STUDIO_FREE_ONLY;
 assert.equal(free.ready,false);
 assert.equal(free.acceptsMoney,false);
 assert.equal(checkoutConfig(withoutFlag).ready,false);
 assert.equal(publicCheckoutReadiness(free).checkoutAvailable,false);
 assert.equal(publicCheckoutReadiness(free).gpuDispatchAuthorized,false);
});
test('Stripe disabled with no credentials and requires independent live-allowed switch',()=>{
 assert.equal(checkoutConfig({}).ready,false);
 assert.equal(publicCheckoutReadiness(checkoutConfig({})).gpuDispatchAuthorized,false);
 const live={...CONFIG,STUDIO_STRIPE_SECRET_KEY:'sk_live_'+('C'.repeat(32))};
 assert.equal(checkoutConfig(live).ready,false);
 assert.match(checkoutConfig(live).reason,/переключателем/);
 assert.equal(checkoutConfig({...live,STUDIO_STRIPE_LIVE_ALLOWED:'1'}).ready,true);
 assert.equal(checkoutConfig({...live,STUDIO_STRIPE_LIVE_ALLOWED:'1'}).acceptsMoney,true);
 const open=cfg();
 assert.equal(open.ready,true);
 assert.equal(open.mode,'test');
 assert.equal(open.acceptsMoney,false);
 assert.equal(publicCheckoutReadiness(open).checkoutAvailable,true);
});
test('HTTPS base and both server-only secrets are required before any checkout',()=>{
 for(const bad of [
  {STUDIO_STRIPE_WEBHOOK_SECRET:''},
  {STUDIO_STRIPE_PUBLIC_BASE_URL:'http://studio.example.test'},
  {STUDIO_STRIPE_PUBLIC_BASE_URL:'https://studio.example.test@attacker.example'},
  {STUDIO_STRIPE_PUBLIC_BASE_URL:'https://studio.example.test/?secret=1'},
  {STUDIO_STRIPE_SECRET_KEY:'pk_test_'+('C'.repeat(32))}
 ]){
  const c=checkoutConfig({...CONFIG,...bad});
  assert.equal(c.ready,false);
 }
});
test('Checkout request binds paid amount and client/order IDs to server-side quote',async()=>{
 const calls=[];
 const fake=async(url,request)=>{
  calls.push({url,request});
  const params=new URLSearchParams(request.body);
  assert.equal(params.get('line_items[0][price_data][unit_amount]'),'1990');
  assert.equal(params.get('line_items[0][price_data][currency]'),'eur');
  assert.equal(params.get('client_reference_id'),ORDER);
  assert.equal(params.get('metadata[studio_client_id]'),CLIENT);
  assert.equal(params.get('payment_method_types[0]'),'card');
  assert.match(request.headers.Authorization,/Bearer sk_test_/);
  assert.match(request.headers['Idempotency-Key'],new RegExp(ORDER));
  assert.equal(params.get('success_url'),'https://studio.example.test/client.html?checkout=returned');
  return {ok:true,text:async()=>JSON.stringify(session())};
 };
 const created=await createCheckout({order:order(),clientId:CLIENT,config:cfg(),fetcher:fake});
 assert.equal(calls.length,1);
 assert.equal(created.orderId,ORDER);
 assert.equal(created.mode,'test');
 assert.equal(created.url,session().url);
 assert.equal(created.amountCents,1990);
});
test('Checkout rejects tampered quotes, unexpected provider amounts and malicious URL',async()=>{
 const cfgLocal=cfg();
 const bad=order();bad.quote.amountCents=2;
 await assert.rejects(()=>createCheckout({order:bad,clientId:CLIENT,config:cfgLocal,fetcher:async()=>{throw Error('Never call');}}),StripeBridgeError);
 for(const changes of [{amount_total:1991},{currency:'usd'},{id:'cs_live_'+('a'.repeat(25))},
  {url:'https://checkout.stripe.com.evil.test/c/pay/path'},
  {url:'https://evil.test/checkout'}]){
  const payload={...session(),...changes};
  await assert.rejects(()=>createCheckout({
   order:order(),clientId:CLIENT,config:cfgLocal,
   fetcher:async()=>({ok:true,text:async()=>JSON.stringify(payload)})
  }),StripeBridgeError);
 }
});
test('HMAC verification uses raw byte payload, five-minute tolerance and key rotation signatures',()=>{
 const s=sign(event());
 assert.deepEqual(verifyStripeWebhook(s.raw,s.header,cfg().webhookSecret),event());
 const multi=s.header+',v1='+('0'.repeat(64));
 assert.equal(verifyStripeWebhook(s.raw,multi,cfg().webhookSecret).id,event().id);
 assert.throws(()=>verifyStripeWebhook(Buffer.from(' '+s.raw),s.header,cfg().webhookSecret),{statusCode:400});
 assert.throws(()=>verifyStripeWebhook(s.raw,s.header,'whsec_'+('X'.repeat(32))),{statusCode:400});
 const old=sign(event(),{now:Math.floor(Date.now()/1000)-301});
 assert.throws(()=>verifyStripeWebhook(old.raw,old.header,cfg().webhookSecret),{statusCode:400});
 const future=sign(event(),{now:Math.floor(Date.now()/1000)+301});
 assert.throws(()=>verifyStripeWebhook(future.raw,future.header,cfg().webhookSecret),{statusCode:400});
});
test('signed webhook must match paid Checkout session, currency, metadata, and live mode',()=>{
 const good=paidSessionEvent(event(),cfg());
 assert.equal(good.orderId,ORDER);
 assert.equal(good.clientId,CLIENT);
 assert.equal(good.amountCents,1990);
 assert.equal(good.sessionId,session().id);
 assert.equal(good.mode,'test');
 assert.equal(paidSessionEvent(event('payment_intent.succeeded'),cfg()),null);
 for(const modified of [
  {payment_status:'unpaid'},{status:'open'}, {currency:'usd'},
  {amount_total:0},{client_reference_id:'ord_'+('d'.repeat(24))},
  {metadata:{studio_order_id:ORDER,studio_client_id:'client_'+('d'.repeat(24))}}
 ]){
  const payload=event();payload.data.object={...session(),...modified};
  if(modified.client_reference_id){
    payload.data.object.metadata={studio_order_id:ORDER,studio_client_id:CLIENT};
  }
  if(modified.metadata&&modified.metadata.studio_order_id===ORDER) {
    // Different tenant alone cannot be detected until ledger binding.
    assert.notEqual(paidSessionEvent(payload,cfg()).clientId,CLIENT);
  }else if(modified.amount_total===0||modified.payment_status==='unpaid'||modified.status==='open'||modified.currency==='usd'||modified.client_reference_id) {
    assert.throws(()=>paidSessionEvent(payload,cfg()),{statusCode:409});
  }
 }
 const live=event();live.livemode=true;
 assert.throws(()=>paidSessionEvent(live,cfg()),{statusCode:409});
});
test('webhook signature valid but not-paid session can never authorize production',()=>{
 const payload=event();payload.data.object.payment_status='unpaid';
 const signed=sign(payload);
 const verified=verifyStripeWebhook(signed.raw,signed.header,cfg().webhookSecret);
 assert.throws(()=>paidSessionEvent(verified,cfg()),{statusCode:409});
});

test('signed Stripe charge refund and disputes bind original PaymentIntent and freeze production',()=>{
 const stripeConfig=cfg();
 const original='pi_'+('m'.repeat(24));
 const refunded={id:'evt_'+('q'.repeat(24)),object:'event',livemode:false,
  type:'charge.refunded',data:{object:{
   object:'charge',id:'ch_'+('z'.repeat(24)),currency:'eur',
   payment_intent:original,amount:2500,amount_refunded:800,refunded:false
  }}};
 const signed=sign(refunded);
 const parsed=verifyStripeWebhook(signed.raw,signed.header,stripeConfig.webhookSecret);
 const output=adverseStripeEvent(parsed,stripeConfig);
 assert.equal(output.paymentIntentId,original);
 assert.equal(output.status,'REFUND_REVIEW');
 assert.equal(output.amountCents,800,'partial refunds must also stop unexecuted GPU jobs');
 assert.equal(output.mode,'test');
 const disputed={id:'evt_'+('s'.repeat(24)),object:'event',livemode:false,
  type:'charge.dispute.created',data:{object:{
   object:'dispute',id:'dp_'+('t'.repeat(24)),
   currency:'eur',amount:1900,payment_intent:original
  }}};
 const dispute=adverseStripeEvent(disputed,stripeConfig);
 assert.equal(dispute.status,'DISPUTE_REVIEW');
 assert.equal(dispute.amountCents,1900);
 assert.equal(adverseStripeEvent(event('customer.created'),stripeConfig),null);
});
test('refund/dispute event rejects missing original intent, bogus currency and mismatched mode',()=>{
 for(const payload of [
  {object:'charge',currency:'usd',payment_intent:'pi_'+('x'.repeat(24)),amount_refunded:120},
  {object:'charge',currency:'eur',payment_intent:null,amount_refunded:120},
  {object:'charge',currency:'eur',payment_intent:'pi_'+('x'.repeat(24)),amount_refunded:0},
  {object:'dispute',currency:'eur',payment_intent:'pi_'+('x'.repeat(24)),amount:100}
 ]){
  const isDispute=payload.object==='dispute';
  const ev={id:'evt_'+('v'.repeat(24)),object:'event',livemode:false,
   type:isDispute?'charge.dispute.created':'charge.refunded',
   data:{object:payload}};
  if(isDispute) {
   const out=adverseStripeEvent(ev,cfg());assert.equal(out.status,'DISPUTE_REVIEW');
  }else assert.throws(()=>adverseStripeEvent(ev,cfg()),StripeBridgeError);
 }
 const ev={id:'evt_'+('e'.repeat(24)),object:'event',livemode:true,
  type:'charge.refunded',data:{object:{object:'charge',currency:'eur',
   payment_intent:'pi_'+('x'.repeat(24)),amount_refunded:120}}};
 assert.throws(()=>adverseStripeEvent(ev,cfg()),{statusCode:409});
});
