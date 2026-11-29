import {periodFor} from './plans.js';
export async function referralCode(env,user){
 await env.DB.prepare('INSERT OR IGNORE INTO referral_codes (user_id,code) VALUES (?,?)').bind(user.id,crypto.randomUUID().replaceAll('-','').slice(0,16)).run();
 return (await env.DB.prepare('SELECT code FROM referral_codes WHERE user_id=?').bind(user.id).first()).code;
}
export async function signupReferral(env,id,code){
 if(typeof code!=='string'||! /^[a-f0-9]{16}$/.test(code))return;
 const inviter=await env.DB.prepare('SELECT a.* FROM accounts a JOIN referral_codes r ON a.id=r.user_id WHERE r.code=? AND a.id<>?').bind(code,id).first();
 if(!inviter)return;
 await env.DB.prepare('INSERT OR IGNORE INTO referral_pending (invitee,inviter,created) VALUES (?,?,?)').bind(id,inviter.id,Date.now()).run();
}
export async function grantReferral(env,id){
 const pending=await env.DB.prepare('SELECT inviter FROM referral_pending WHERE invitee=? AND credited=0').bind(id).first();if(!pending?.inviter)return;
 const newcomer=await env.DB.prepare('SELECT * FROM accounts WHERE id=? AND verified=1').bind(id).first();
 if(!newcomer||!await env.DB.prepare("SELECT id FROM generation_usage WHERE user_id=? AND state='ready' LIMIT 1").bind(id).first())return;
 const inviter=await env.DB.prepare('SELECT * FROM accounts WHERE id=?').bind(pending.inviter).first();if(!inviter)return;
 // A single transaction grants both rewards once, even if a request is retried.
 const now=Date.now(),marker=crypto.randomUUID();
 await env.DB.batch([
  env.DB.prepare('INSERT OR IGNORE INTO referral_rewards (invitee,inviter,marker,created) VALUES (?,?,?,?)').bind(id,inviter.id,marker,now),
  ...[newcomer,inviter].map(user=>env.DB.prepare('INSERT INTO token_buckets (user_id,period,used,bonus) SELECT ?,?,0,2000 WHERE EXISTS (SELECT 1 FROM referral_rewards WHERE invitee=? AND marker=?) ON CONFLICT(user_id,period) DO UPDATE SET bonus=bonus+2000').bind(user.id,periodFor(user),id,marker))
 ]);
 await env.DB.prepare('UPDATE referral_pending SET credited=1 WHERE invitee=? AND EXISTS (SELECT 1 FROM referral_rewards WHERE invitee=?)').bind(id,id).run();
}
