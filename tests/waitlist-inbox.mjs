import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import {DB,BUCKET} from '../scripts/local-store.mjs';
const id=crypto.randomUUID(),origin='https://test.golosovaya.example',email=id+'@example.test';
const env={DB,BUCKET,ASSETS:{fetch:()=>new Response('asset')}};
const request=(path,method='GET',value,headers={})=>new Request(origin+path,{method,headers:{origin,'cf-connecting-ip':'198.51.100.'+(Number.parseInt(id.slice(0,2),16)%250+1),...(value?{'Content-Type':'application/json'}:{}),...headers},body:value?JSON.stringify(value):undefined});
let r=await worker.fetch(request('/api/account/register','POST',{email,password:'Strong-Password-'+id,name:'Waitlist owner',consent:true}),env);assert.equal(r.status,200);
const cookie=r.headers.get('set-cookie').split(';')[0],user=(await (await worker.fetch(request('/api/account/me','GET',undefined,{cookie}),env)).json()).user;
const admin={...env,ADMIN_USER_ID:user.id};
try{
 r=await worker.fetch(request('/api/admin/waitlist'),env);assert.equal(r.status,401);
 r=await worker.fetch(request('/api/admin/waitlist','GET',undefined,{cookie}),env);assert.equal(r.status,403);
 const campaign='tt_launch_1_'+id;
 r=await worker.fetch(request('/api/waitlist','POST',{plan:'creator',currency:'BYN',campaign},{cookie}),env);assert.equal(r.status,200);assert.match((await r.json()).message,/сохранена/);
 r=await worker.fetch(request('/api/waitlist','POST',{plan:'creator',currency:'BYN',campaign},{cookie}),env);assert.match((await r.json()).message,/уже/);
 r=await worker.fetch(request('/api/admin/waitlist','GET',undefined,{cookie}),admin);assert.equal(r.status,200);let data=await r.json();assert.equal(data.rows.filter(row=>row.email===email).length,1);assert.equal(data.rows.find(row=>row.email===email).campaign,campaign);
 r=await worker.fetch(request('/api/events','POST',{event:'visit',id:crypto.randomUUID(),campaign,visitor:'visitor-'+id}),env);assert.equal(r.status,200);
 r=await worker.fetch(request('/api/admin?days=7','GET',undefined,{cookie}),admin);assert.equal(r.status,200);let metrics=await r.json();assert.equal(metrics.overview.leads>=1,true);assert.equal(metrics.funnel.find(row=>row.campaign===campaign)?.lead,1);assert.equal(metrics.funnel.find(row=>row.campaign===campaign)?.visit,1);
 r=await worker.fetch(request('/api/admin?days=365','GET',undefined,{cookie}),admin);assert.equal(r.status,400);
 r=await worker.fetch(request('/api/admin/waitlist/status','POST',{email,plan:'creator',status:'contacted'},{cookie}),admin);assert.equal(r.status,200);
 r=await worker.fetch(request('/api/admin/waitlist','GET',undefined,{cookie}),admin);data=await r.json();assert.equal(data.rows.find(row=>row.email===email).status,'contacted');
 r=await worker.fetch(request('/api/admin/waitlist.csv','GET',undefined,{cookie}),admin);assert.equal(r.status,200);assert.match(await r.text(),/tt_launch_1/);
}finally{await DB.prepare('DELETE FROM studio_waitlist WHERE email=?').bind(email).run();await DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id).run();await DB.prepare('DELETE FROM accounts WHERE id=?').bind(user.id).run();}
console.log('PASS waitlist inbox: server persistence, campaign, owner-only list/status/CSV, duplicate prevention.');
