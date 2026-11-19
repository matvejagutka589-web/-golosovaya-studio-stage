import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import {DB,BUCKET} from '../scripts/local-store.mjs';
import {signupReferral} from '../worker/rewards.js';
import {normalizedSpeech,pronunciationRules} from '../web/montage.js';
import {cleanScript} from '../web/creator-tools.js';
const origin='https://creator.example',run=crypto.randomUUID();let cookie='';const password='Creator-test-'+run;
const env={DB,BUCKET,ASSETS:{fetch:()=>new Response('asset')},PROMO_CODES:JSON.stringify({QACREATOR:{tokens:321,limit:1,expires:'2099-01-01'}})};
async function call(path,method='GET',input,headers={}){return worker.fetch(new Request(origin+path,{method,headers:{origin,'cf-connecting-ip':run,...(cookie?{cookie}:{}),...(input?{'content-type':'application/json'}:{}),...headers},...(input?{body:JSON.stringify(input)}:{})}),env);}
async function checked(response,status=200){assert.equal(response.status,status,await response.clone().text());return response;}
async function register(email,referral){const r=await checked(await call('/api/account/register','POST',{email,password,consent:true,referral}));cookie=r.headers.get('set-cookie').split(';')[0];return (await(await call('/api/account/me')).json()).user;}
const users=[];try{
 const inviter=await register('inviter-'+run+'@example.test');users.push({user:inviter,cookie});const inviterCookie=cookie;const {code}=await(await checked(await call('/api/referral'))).json();assert.match(code,/^[a-f0-9]{16}$/);
 const friend=await register('friend-'+run+'@example.test',code);users.push({user:friend,cookie});const friendCookie=cookie;assert.equal((await(await call('/api/account/me')).json()).balance.remaining,7000);
 await signupReferral(env,friend.id,code);assert.equal((await(await call('/api/account/me')).json()).balance.remaining,7000);cookie=inviterCookie;assert.equal((await(await call('/api/account/me')).json()).balance.remaining,7000);
 await checked(await call('/api/promo','POST',{code:'qacreator'}));await checked(await call('/api/promo','POST',{code:'QACREATOR'}),409);assert.equal((await(await call('/api/account/me')).json()).balance.remaining,7321);cookie=friendCookie;await checked(await call('/api/promo','POST',{code:'QACREATOR'}),409);await checked(await call('/api/promo','POST',{code:'NOT_REAL'}),400);
 await checked(await call('/api/waitlist','POST',{plan:'creator',currency:'BYN'}));await checked(await call('/api/waitlist','POST',{plan:'creator',currency:'BYN'}));const row=await DB.prepare('SELECT COUNT(*) AS count FROM studio_waitlist WHERE user_id=?').bind(friend.id).first();assert.equal(row.count,1);cookie='';await checked(await call('/api/referral'),401);await checked(await call('/api/waitlist','POST',{plan:'pro',email:'guest-'+run+'@example.test'}),400);
 await checked(await call('/api/waitlist','POST',{plan:'pro',email:'guest-'+run+'@example.test',consent:true}));
 assert.equal(cleanScript('🔥  Привет    мир! https://example.com/a #тест\n\n[шёпот] Тихо… [звук: удар/бум] <fast> Вперёд!'),'Привет мир!\n\n[шёпот] Тихо… [звук: удар/бум] <fast> Вперёд!');assert.equal(cleanScript('[A] Слово [пауза] конец [длинная пауза]'),'[A] Слово [пауза] конец [длинная пауза]');
 assert.equal(normalizedSpeech('TikTok',pronunciationRules('ТикТок = тик то́к')),'тик то́к');assert.equal(normalizedSpeech('VIP',pronunciationRules('VIP = важный гость')),'важный гость');
 const original=globalThis.fetch;try{globalThis.fetch=async url=>{assert.equal(String(url),'https://api.nbrb.by/exrates/rates?periodicity=0');return Response.json([{Cur_Abbreviation:'USD',Cur_OfficialRate:3,Cur_Scale:1,Date:'2026-11-19T00:00:00'},{Cur_Abbreviation:'RUB',Cur_OfficialRate:3,Cur_Scale:100}]);};const rates=await(await checked(await call('/api/currencies'))).json();assert.deepEqual(rates.rates,{USD:1,BYN:3,RUB:100});}finally{globalThis.fetch=original;}
 console.log('PASS creator: referral credits both accounts once, promo atomic/replay/limit, durable waitlist/consent, currency conversion, text cleanup preserving synthesis tags.');
}finally{for(const item of users){cookie=item.cookie;await checked(await call('/api/account/delete','POST',{password}));}await DB.prepare('DELETE FROM studio_waitlist WHERE email=?').bind('guest-'+run+'@example.test').run();}
