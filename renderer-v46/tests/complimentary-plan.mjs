import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import {DB,BUCKET} from '../scripts/local-store.mjs';
import {metered} from '../worker/usage.js';
const origin='https://qa.example',suffix=crypto.randomUUID(),password='Only-for-plan-test-'+suffix;
const env={DB,BUCKET,ASSETS:{fetch:()=>new Response('asset')}};let cookie='';
const request=(path,input)=>new Request(origin+path,{method:input?'POST':'GET',headers:{origin,cookie,'Content-Type':'application/json','cf-connecting-ip':'comp-'+suffix},...(input?{body:JSON.stringify(input)}:{})});
const registered=await worker.fetch(request('/api/account/register',{email:suffix+'@example.test',password,name:'Plan QA',consent:true}),env);assert.equal(registered.status,200);cookie=registered.headers.get('set-cookie').split(';')[0];
let me=await(await worker.fetch(request('/api/account/me'),env)).json();const id=me.user.id,period=me.balance.period;
try{
 await DB.prepare('INSERT INTO token_buckets (user_id,period,used,bonus) VALUES (?,?,25,300)').bind(id,period).run();
 const granted={...env,PRO_ACCESS_USER_IDS:'unrelated-id, '+id};
 me=await(await worker.fetch(request('/api/account/me'),granted)).json();assert.equal(me.user.plan,'pro');assert.equal(me.user.complimentaryPro,true);assert.equal(me.user.isAdmin,false);assert.equal(me.user.verified,false);assert.equal(me.user.paidUntil,0);assert.equal(me.balance.period,period);assert.equal(me.balance.total,120300);assert.equal(me.balance.remaining,120275);assert.ok(me.balance.resetsAt>Date.now());assert.ok(me.balance.resetsAt<Date.now()+32*86400000);assert.equal(me.storage.total,1_000_000_000);
 const speech=request('/api/tts',{text:'Проба'});speech.headers.set('X-Generation-Id',crypto.randomUUID());await metered(speech,granted,async()=>new Response(new Uint8Array(1000),{headers:{'Content-Type':'audio/wav'}}));
 me=await(await worker.fetch(request('/api/account/me'),granted)).json();assert.equal(me.balance.remaining,120270);
 const dbUser=await DB.prepare('SELECT plan,paid_until FROM accounts WHERE id=?').bind(id).first();assert.equal(dbUser.plan,'free');assert.equal(dbUser.paid_until,0,'grant never fabricates a payment');
 me=await(await worker.fetch(request('/api/account/me'),env)).json();assert.equal(me.user.plan,'free');assert.equal(me.balance.remaining,5270,'removing grant preserves usage and bonus');
 me=await(await worker.fetch(request('/api/account/me'),{...env,PRO_ACCESS_USER_IDS:'wrong-id'})).json();assert.equal(me.user.plan,'free');
 console.log('PASS complimentary Pro: exact account ID, 120k monthly quota, existing usage/bonus preserved, no payment/admin/email-verification grants, revocable access.');
}finally{const removed=await worker.fetch(request('/api/account/delete',{password}),env);assert.equal(removed.status,200);}
