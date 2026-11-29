import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import {DB,BUCKET} from '../scripts/local-store.mjs';
import {bepaidReady,billingReady,cryptoReady} from '../worker/plans.js';
const origin='https://test.golosovaya.example',shop='12345',secret='test-bepaid-secret',token='a'.repeat(64),id=crypto.randomUUID();
const auth='Basic '+btoa(shop+':'+secret);
const env={DB,BUCKET,ASSETS:{fetch:()=>new Response('asset')},BEPAID_SHOP_ID:shop,BEPAID_SECRET_KEY:secret,BEPAID_PRICE_CREATOR:'1990',BEPAID_PRICE_PRO:'4990',BEPAID_PRICE_TOPUP:'990',MERCHANT_COUNTRY:'BY',MERCHANT_NAME:'Test',SUPPORT_EMAIL:'test@example.test',SALES_ENABLED:'true',RESEND_API_KEY:'test',MAIL_FROM:'test@example.test',COMMERCIAL_TTS_APPROVED:'true',DEVICE_QA_APPROVED:'true',PAYMENTS_QA_APPROVED:'true',VOICE_QA_APPROVED:'true',LEGAL_REVIEW_APPROVED:'true'};
const post=(path,value,headers={})=>new Request(origin+path,{method:'POST',headers:{origin,'cf-connecting-ip':'192.0.2.'+(Number.parseInt(id.slice(0,2),16)%250+1),'Content-Type':'application/json',...headers},body:JSON.stringify(value)});
assert.equal(bepaidReady({...env,LEGAL_REVIEW_APPROVED:'false'}),false);
assert.equal(bepaidReady({...env,BEPAID_PRICE_PRO:'0'}),false);
assert.equal(bepaidReady(env),true);assert.equal(billingReady(env),false);assert.equal(cryptoReady(env),false);
let r=await worker.fetch(post('/api/account/register',{email:id+'@example.test',password:'Strong-Password-'+id,name:'Тест bePaid',consent:true}),env);assert.equal(r.status,200);
const cookie=r.headers.get('set-cookie').split(';')[0],user=(await (await worker.fetch(new Request(origin+'/api/account/me',{headers:{cookie}}),env)).json()).user;
await DB.prepare('UPDATE accounts SET verified=1 WHERE id=?').bind(user.id).run();
r=await worker.fetch(post('/api/billing/bepaid/checkout',{plan:'creator'},{cookie}),{...env,SALES_ENABLED:'false'});assert.equal(r.status,503);
const originalFetch=globalThis.fetch;let requested;
try{
 globalThis.fetch=async(url,options)=>{
  assert.equal(options.headers.Authorization,auth);
  if(options.method==='POST'){
   requested=JSON.parse(options.body).checkout;
   return Response.json({checkout:{token,redirect_url:'https://checkout.bepaid.by/v2/checkout?token='+token}});
  }
  if(options.method==='GET')return Response.json({checkout:{token,shop_id:Number(shop),transaction_type:'payment',test:false,finished:true,status:'successful',order:{tracking_id:requested.order.tracking_id,amount:requested.order.amount,currency:'BYN'},gateway_response:{payment:{uid:'payment-uid-1',type:'payment',status:'successful',amount:requested.order.amount,currency:'BYN'}}}});
  throw new Error('Unexpected request '+url);
 };
 r=await worker.fetch(post('/api/billing/bepaid/checkout',{plan:'creator',price:1},{cookie}),env);assert.equal(r.status,200);assert.equal(requested.order.amount,1990);assert.equal(requested.order.currency,'BYN');assert.equal(requested.transaction_type,'payment');
 const notification={token};
 r=await worker.fetch(post('/api/billing/bepaid/webhook',notification),env);assert.equal(r.status,403);
 let me=await (await worker.fetch(new Request(origin+'/api/account/me',{headers:{cookie}}),env)).json();assert.equal(me.user.plan,'free');
 requested.order.amount=1;
 r=await worker.fetch(post('/api/billing/bepaid/webhook',notification,{Authorization:auth}),env);assert.equal(r.status,409);
 requested.order.amount=1990;
 r=await worker.fetch(post('/api/billing/bepaid/webhook',notification,{Authorization:auth}),env);assert.equal(r.status,200);
 r=await worker.fetch(post('/api/billing/bepaid/webhook',notification,{Authorization:auth}),env);assert.equal(r.status,200);
 me=await (await worker.fetch(new Request(origin+'/api/account/me',{headers:{cookie}}),env)).json();assert.equal(me.user.plan,'creator');assert.equal(me.user.billingStatus,'bepaid');assert.equal(me.balance.total,30000);
}finally{globalThis.fetch=originalFetch;await DB.prepare('DELETE FROM bepaid_orders WHERE user_id=?').bind(user.id).run();await DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id).run();await DB.prepare('DELETE FROM accounts WHERE id=?').bind(user.id).run();}
console.log('PASS bePaid: BYN price, server verification, disabled gate, unauthenticated and mismatched webhooks, idempotence.');
