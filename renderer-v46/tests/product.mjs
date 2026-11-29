import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import {DB,BUCKET} from '../scripts/local-store.mjs';
import {metered,clearStale} from '../worker/usage.js';
import {stretchPcm} from '../web/speech-effects.js';
import {currentPlan,periodFor} from '../worker/plans.js';
const env={DB,BUCKET,ASSETS:{fetch:()=>new Response('asset')}};
const origin='https://test.golosovaya.example';
const make=(path,options={})=>new Request(origin+path,{...options,headers:{origin,'Content-Type':'application/json','cf-connecting-ip':'product-test-'+suffix,...options.headers}});
const suffix=crypto.randomUUID();let cookie='';
async function call(path,input,options={}){const request=make(path,{method:input?'POST':'GET',...(input?{body:JSON.stringify(input)}:{}),...options,headers:{cookie,...options.headers}});return worker.fetch(request,env);}
const password='Only-test-pass-'+suffix;
let r=await call('/api/account/register',{email:suffix+'@example.test',password,name:'Тест студии',consent:true});assert.equal(r.status,200);const recovery=(await r.json()).recovery;assert.equal(recovery.length,64);cookie=r.headers.get('set-cookie').split(';')[0];assert.match(r.headers.get('set-cookie'),/HttpOnly/);assert.match(r.headers.get('set-cookie'),/Secure/);
let me=await (await call('/api/account/me')).json();const userId=me.user.id;assert.equal(me.balance.remaining,5000);assert.equal(me.billingReady,false);assert.equal(me.user.plan,'free');
r=await call('/api/account/login',{email:suffix+'@example.test',password:'wrong'});assert.equal(r.status,401);
r=await call('/api/account/login',{email:suffix+'@example.test',password},{headers:{origin:'https://evil.example'}});assert.equal(r.status,403);
const text='Привет, мир!',key=crypto.randomUUID();const speechReq=(text,id=crypto.randomUUID())=>make('/api/tts',{method:'POST',headers:{cookie,'X-Generation-Id':id},body:JSON.stringify({text,voice:'test'})});
const audio=()=>new Response(new Uint8Array(1000),{headers:{'Content-Type':'audio/wav'}});
r=await metered(speechReq(text,key),env,async()=>audio());assert.equal(r.status,200);assert.equal(r.headers.get('x-token-cost'),String(text.length));const generatedId=r.headers.get('x-generation-id');
me=await (await call('/api/account/me')).json();assert.equal(me.balance.remaining,5000-text.length);
r=await metered(speechReq(text,key),env,()=>{throw new Error('Must not run twice');});assert.equal(r.headers.get('x-token-cost'),'0');
r=await metered(speechReq('сбой'),env,()=>new Response('oops',{status:502}));assert.equal(r.status,502);me=await (await call('/api/account/me')).json();assert.equal(me.balance.remaining,5000-text.length);
let payload={kind:'project',name:'Сохранённая история',content:{project:{id:'project-'+suffix,name:'Сохранённая история',draft:{script:'Привет'},updated:Date.now(),hasAudio:false}}};
r=await call('/api/files/project-'+suffix,null,{method:'PUT',body:JSON.stringify(payload)});assert.equal(r.status,200);r=await call('/api/files');assert.equal((await r.json()).files[0].metadata.draft.script,'Привет');
const signedCookie=cookie;cookie='';r=await call('/api/files/project-'+suffix);assert.equal(r.status,401);r=await call('/api/account/audio/'+generatedId);assert.equal(r.status,401);cookie=signedCookie;
r=await call('/api/account/register',{email:'other-'+suffix+'@example.test',password,name:'Другой аккаунт',consent:true});assert.equal(r.status,200);const otherCookie=r.headers.get('set-cookie').split(';')[0];const otherUser=(await (await call('/api/account/me',null,{headers:{cookie:otherCookie}})).json()).user;
r=await call('/api/files/project-'+suffix,null,{headers:{cookie:otherCookie}});assert.equal(r.status,404);r=await call('/api/account/audio/'+generatedId,null,{headers:{cookie:otherCookie}});assert.equal(r.status,404);
for(let i=0;i<2;i++){r=await call('/api/files/project-'+suffix+'-'+i,null,{method:'PUT',body:JSON.stringify(payload)});assert.equal(r.status,200);}
r=await call('/api/files/project-'+suffix+'-over',null,{method:'PUT',body:JSON.stringify(payload)});assert.equal(r.status,403);
await DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(otherUser.id).run();await DB.prepare('DELETE FROM accounts WHERE id=?').bind(otherUser.id).run();

// Atomic quota enforcement: two successful attempts cannot overspend a remaining 10 tokens.
await DB.prepare('UPDATE token_buckets SET used=4990 WHERE user_id=? AND period=?').bind(userId,me.balance.period).run();const attempts=await Promise.allSettled([metered(speechReq('абвгдежзий'),env,async()=>audio()),metered(speechReq('абвгдежзий'),env,async()=>audio())]);assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);assert.equal(attempts.find(x=>x.status==='rejected').reason.status,402);me=await (await call('/api/account/me')).json();assert.equal(me.balance.remaining,0);
// Unauthenticated billing and forged events do not activate subscriptions.
r=await call('/api/billing/checkout',{plan:'pro',price:1});assert.equal(r.status,503);assert.equal((await (await call('/api/account/me')).json()).user.plan,'free');
r=await worker.fetch(make('/api/billing/webhook',{method:'POST',body:'{}'}),{...env,STRIPE_WEBHOOK_SECRET:'test-secret'});assert.equal(r.status,400);
// Signed webhook, duplicate invoice delivery, then cancellation.
const webhookSecret='webhook-test-secret';const originalFetch=globalThis.fetch;let lastParams;let cancelAtEnd=false;const periodStart=Math.floor(Date.now()/1000)-10,periodEnd=periodStart+2592000;
globalThis.fetch=async(url,options)=>{if(String(url).includes('/v1/subscriptions/'))return Response.json({id:'sub_test',status:'active',cancel_at_period_end:cancelAtEnd,metadata:{user_id:userId,plan:'creator'},current_period_end:periodEnd,items:{data:[{price:{id:'price_creator'},current_period_end:periodEnd}]},customer:'cus_test'});if(String(url).includes('/v1/prices/'))return Response.json({active:true,currency:'usd',unit_amount:590,recurring:{interval:'month',interval_count:1}});if(String(url).endsWith('/checkout/sessions')){lastParams=Object.fromEntries(options.body);return Response.json({id:'cs_test',url:'https://checkout.stripe.com/test'});}throw new Error('Unexpected provider request in test: '+url);};
const billingEnv={...env,STRIPE_SECRET_KEY:'sk_test',STRIPE_WEBHOOK_SECRET:webhookSecret,MERCHANT_NAME:'Test Merchant',SUPPORT_EMAIL:'test@example.test',COMMERCIAL_TTS_APPROVED:'true',AZURE_SPEECH_KEY:'test',AZURE_SPEECH_REGION:'westeurope',STRIPE_PRICE_CREATOR:'price_creator',STRIPE_PRICE_PRO:'price_pro',STRIPE_PRICE_TOPUP:'price_topup',MERCHANT_COUNTRY:'DE',SALES_ENABLED:'true',DEVICE_QA_APPROVED:'true',PAYMENTS_QA_APPROVED:'true',VOICE_QA_APPROVED:'true',LEGAL_REVIEW_APPROVED:'true',RESEND_API_KEY:'test',MAIL_FROM:'test@example.test'};
await DB.prepare('UPDATE accounts SET verified=1 WHERE id=?').bind(userId).run();
r=await worker.fetch(make('/api/billing/checkout',{method:'POST',headers:{cookie},body:JSON.stringify({plan:'creator',price:1,key:'checkout-'+suffix})}),billingEnv);assert.equal(r.status,200);assert.equal(lastParams['line_items[0][price]'],'price_creator');assert.equal(lastParams['line_items[0][price_data][unit_amount]'],undefined);
async function event(type,object,id){const payload=JSON.stringify({id,type,created:Math.floor(Date.now()/1000),data:{object}});const timestamp=String(Math.floor(Date.now()/1000));const hkey=await crypto.subtle.importKey('raw',new TextEncoder().encode(webhookSecret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const signature=Buffer.from(await crypto.subtle.sign('HMAC',hkey,new TextEncoder().encode(timestamp+'.'+payload))).toString('hex');return worker.fetch(make('/api/billing/webhook',{method:'POST',body:payload,headers:{'stripe-signature':`t=${timestamp},v1=${signature}`}}),billingEnv);}
const invoice='in_'+suffix;r=await event('invoice.paid',{id:invoice,subscription:'sub_test',amount_paid:590,lines:{data:[{price:{id:'price_creator'},amount:590,period:{start:periodStart,end:periodEnd}}]}},'evt_'+suffix);assert.equal(r.status,200);me=await (await call('/api/account/me')).json();assert.equal(me.user.plan,'creator');assert.equal(me.balance.total,30000);await metered(speechReq('Платный тест'),env,async()=>audio());const remaining=(await (await call('/api/account/me')).json()).balance.remaining;
r=await event('invoice.paid',{id:invoice,subscription:'sub_test',amount_paid:590,lines:{data:[{price:{id:'price_creator'},amount:590,period:{start:periodStart,end:periodEnd}}]}},'evt_'+suffix);assert.equal(r.status,200);assert.equal((await (await call('/api/account/me')).json()).balance.remaining,remaining);
cancelAtEnd=true;r=await event('customer.subscription.updated',{id:'sub_test',status:'active',cancel_at_period_end:true},'evt_cancel_'+suffix);assert.equal(r.status,200);assert.equal((await (await call('/api/account/me')).json()).user.canceled,true);
globalThis.fetch=originalFetch;
// Recovery invalidates all old sessions and rotates the code.
r=await call('/api/account/recover',{email:suffix+'@example.test',password:password+'new',recovery});assert.equal(r.status,200);assert.notEqual((await r.json()).recovery,recovery);assert.equal((await (await call('/api/account/me')).json()).user,null);
const source=Int16Array.from({length:24000},(_,i)=>Math.round(Math.sin(2*Math.PI*220*i/24000)*10000));const stretched=stretchPcm(source,24000,1.1);assert.equal(stretched.length,Math.round(source.length/1.1));assert.ok(stretched.some(v=>Math.abs(v)>5000));
// Clean only this isolated test account and its fixtures.
await DB.prepare('DELETE FROM cloud_files WHERE user_id=?').bind(userId).run();await DB.prepare('DELETE FROM billing_orders WHERE user_id=?').bind(userId).run();await DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(userId).run();await DB.prepare('DELETE FROM accounts WHERE id=?').bind(userId).run();
console.log('PASS: signup, session cookies, login, CSRF, 5000 quota, billing gate, idempotent audio, refunds, atomic quota, private storage, Stripe signatures/price/replay/cancel, recovery, duration fit.');
