import {signupReferral} from './rewards.js';
import {challenge} from './anti-bot.js';
import {passwordHash,passwordIterations,equalHash} from './passwords.js';
import {mailReady,emailAction} from './email.js';
import {storageUsage} from './assets.js';
import {json,fail,data,sameOrigin,random,hash,throttle,ipKey} from './http.js';
import {applyPlanAccess,currentPlan,periodFor,billingReady,cryptoReady,bepaidReady,bepaidPrices,plans,topup} from './plans.js';

const sessionCookie=(value,request,max=2592000)=>`golos_session=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${max}${new URL(request.url).protocol==='https:'?'; Secure':''}`;
const validPassword=value=>typeof value==='string'&&value.length>=12&&value.length<=128;
const validEmail=email=>/^[^\s@]{1,64}@[^\s@]{1,180}\.[^\s@]{2,30}$/.test(email);
const oauthReady=env=>Boolean(env.GOOGLE_OAUTH_CLIENT_ID&&env.GOOGLE_OAUTH_CLIENT_SECRET);
const cleanCampaign=value=>String(value||'direct').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80)||'direct';
const cleanReferral=value=>{const referral=String(value||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80);return referral||null;};

function base64url(bytes){let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);return btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');}
function decode64url(value){if(typeof value!=='string'||!/^[a-zA-Z0-9_-]+$/.test(value))fail('Google вернул некорректный токен.',401);const normalized=value.replaceAll('-','+').replaceAll('_','/').padEnd(Math.ceil(value.length/4)*4,'=');const binary=atob(normalized),bytes=new Uint8Array(binary.length);for(let index=0;index<binary.length;index++)bytes[index]=binary.charCodeAt(index);return bytes;}
function googleFailure(reason){throw Object.assign(new Error('Google OAuth verification failed'),{status:401,oauthReason:reason});}
function googleConfig(request,env){if(!oauthReady(env))fail('Вход через Google ещё не настроен.',503);const redirectUri=env.GOOGLE_OAUTH_REDIRECT_URI||new URL('/api/account/google/callback',request.url).toString();const redirect=new URL(redirectUri);if(redirect.protocol!=='https:'||redirect.username||redirect.password||redirect.hash||redirect.search)fail('Адрес возврата Google настроен неверно.',503);return {clientId:env.GOOGLE_OAUTH_CLIENT_ID.trim(),clientSecret:env.GOOGLE_OAUTH_CLIENT_SECRET.trim(),redirectUri};}
const oauthCookie=(state)=>`golos_oauth=${state}; HttpOnly; Secure; SameSite=Lax; Path=/api/account/google; Max-Age=600`;
function authResult(url,result,headers={}){const target=new URL('/',url);target.searchParams.set('auth',result);target.hash='account';return new Response(null,{status:303,headers:{Location:target.toString(),'Cache-Control':'no-store',...headers}});}
function googleAuthorization(config,{state,nonce,challenge:codeChallenge,intent}){const target=new URL('https://accounts.google.com/o/oauth2/v2/auth');target.search=new URLSearchParams({client_id:config.clientId,redirect_uri:config.redirectUri,response_type:'code',scope:'openid email profile',state,nonce,code_challenge:codeChallenge,code_challenge_method:'S256',prompt:'select_account',access_type:'online'});if(intent==='delete')target.searchParams.set('max_age','0');return target.toString();}

export async function account(request,env){const token=/\bgolos_session=([a-f0-9]{64})\b/.exec(request.headers.get('cookie')||'')?.[1];if(!token)return null;return applyPlanAccess(await env.DB.prepare('SELECT a.* FROM accounts a JOIN sessions s ON s.user_id=a.id WHERE s.token=? AND s.expires>?').bind(await hash(token),Date.now()).first(),env);}
export async function requireAccount(request,env){const user=await account(request,env);if(!user)fail('Войди в аккаунт, чтобы продолжить.',401);const expected=request.headers.get('x-account-id');if(expected&&expected!==user.id)fail('Аккаунт изменился. Обнови страницу.',409);return user;}
async function createSession(request,env,user){const token=random();await env.DB.prepare('INSERT INTO sessions (token,user_id,expires) VALUES (?,?,?)').bind(await hash(token),user.id,Date.now()+2592000000).run();return token;}
async function session(request,env,user,extra={}){const token=await createSession(request,env,user);return json({ok:true,...extra},200,{'Set-Cookie':sessionCookie(token,request)});}

async function createOAuthRequest(request,env,{intent='login',userId=null,allowCreate=false,campaign='direct',referral=null}={}){
 const config=googleConfig(request,env),state=random(),verifier=random(),nonce=random();
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
 await env.DB.prepare('DELETE FROM oauth_requests WHERE expires<?').bind(Date.now()).run();
 await env.DB.prepare('INSERT INTO oauth_requests (state,verifier,nonce,intent,user_id,allow_create,campaign,referral,expires) VALUES (?,?,?,?,?,?,?,?,?)').bind(await hash(state),verifier,nonce,intent,userId,allowCreate?1:0,cleanCampaign(campaign),cleanReferral(referral),Date.now()+600000).run();
 return {url:googleAuthorization(config,{state,nonce,challenge:base64url(digest),intent}),cookie:oauthCookie(state)};
}

async function verifyGoogleIdToken(token,expectedNonce,config){
 const parts=String(token||'').split('.');if(parts.length!==3)googleFailure('oauth-token-format');
 let header,payload;try{header=JSON.parse(new TextDecoder().decode(decode64url(parts[0])));payload=JSON.parse(new TextDecoder().decode(decode64url(parts[1])));}catch{googleFailure('oauth-token-format');}
 if(header.alg!=='RS256'||typeof header.kid!=='string'||header.kid.length>200)googleFailure('oauth-token-format');
 let keys;try{const keysResponse=await fetch('https://www.googleapis.com/oauth2/v3/certs',{headers:{Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)});if(!keysResponse.ok)googleFailure('oauth-keys');keys=await keysResponse.json();}catch{googleFailure('oauth-keys');}
 const jwk=Array.isArray(keys.keys)&&keys.keys.length<=10?keys.keys.find(key=>key.kid===header.kid&&key.kty==='RSA'&&key.use==='sig'):null;if(!jwk)googleFailure('oauth-key-id');
 let verified=false;try{const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);const signed=new TextEncoder().encode(parts[0]+'.'+parts[1]);verified=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode64url(parts[2]),signed);}catch{googleFailure('oauth-signature-runtime');}if(!verified)googleFailure('oauth-signature');
 const now=Math.floor(Date.now()/1000),audiences=Array.isArray(payload.aud)?payload.aud:[payload.aud];
 if(!['accounts.google.com','https://accounts.google.com'].includes(payload.iss)||!audiences.includes(config.clientId)||(payload.azp&&payload.azp!==config.clientId)||!Number.isFinite(payload.exp)||payload.exp<=now||!Number.isFinite(payload.iat)||payload.iat>now+300||payload.nonce!==expectedNonce)googleFailure('oauth-claims');
 const email=String(payload.email||'').trim().toLowerCase();if(payload.email_verified!==true||!validEmail(email)||typeof payload.sub!=='string'||!/^[0-9]{6,255}$/.test(payload.sub))googleFailure('oauth-profile');
 return {subject:payload.sub,email,name:String(payload.name||email.split('@')[0]).trim().slice(0,60)||email.split('@')[0]};
}

async function exchangeGoogleCode(request,env,oauth,code){
 const config=googleConfig(request,env);let response;try{response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:new URLSearchParams({code,client_id:config.clientId,client_secret:config.clientSecret,redirect_uri:config.redirectUri,grant_type:'authorization_code',code_verifier:oauth.verifier}).toString(),redirect:'manual',signal:AbortSignal.timeout(10000)});}catch{googleFailure('oauth-network');}
 if(response.status>=300&&response.status<400)googleFailure('oauth-response');
 let tokens;try{tokens=await response.json();}catch{googleFailure('oauth-response');}if(!response.ok){const reasons={invalid_client:'oauth-client',unauthorized_client:'oauth-client',invalid_grant:'oauth-grant',redirect_uri_mismatch:'oauth-redirect',invalid_request:'oauth-request',access_denied:'oauth-denied'};googleFailure(Object.hasOwn(reasons,tokens?.error)?reasons[tokens.error]:'oauth-response');}return verifyGoogleIdToken(tokens?.id_token,oauth.nonce,config);
}

async function deleteAccountData(env,user){
 if(user.stripe_subscription&&user.paid_until>Date.now()&&!user.canceled)fail('Сначала отмени продление подписки в управлении оплатой. После отмены аккаунт можно удалить.',409);
 const files=await env.DB.prepare('SELECT object_key FROM cloud_files WHERE user_id=? UNION SELECT object_key FROM file_versions WHERE user_id=? UNION SELECT audio_key AS object_key FROM generation_usage WHERE user_id=? AND audio_key IS NOT NULL UNION SELECT object_key FROM public_voices WHERE owner_id=?').bind(user.id,user.id,user.id,user.id).all();const assets=await env.DB.prepare('SELECT id FROM cloud_assets WHERE user_id=?').bind(user.id).all();
 if(env.BUCKET)for(const asset of assets.results)await env.BUCKET.delete('assets/'+user.id+'/'+asset.id);if(env.BUCKET)for(const file of files.results)await env.BUCKET.delete(file.object_key);
 await env.DB.batch([env.DB.prepare('DELETE FROM asset_refs WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM file_versions WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM job_segments WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM product_events WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM cloud_files WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM generation_usage WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM token_buckets WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM billing_orders WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM crypto_orders WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM bepaid_orders WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM studio_waitlist WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM support_requests WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM accounts WHERE id=?').bind(user.id)]);
}

async function googleCallback(request,env,url){
 const state=url.searchParams.get('state')||'';if(!/^[a-f0-9]{64}$/.test(state))return authResult(url,'oauth-state');
 const browserState=/\bgolos_oauth=([a-f0-9]{64})\b/.exec(request.headers.get('cookie')||'')?.[1];if(!browserState||!equalHash(browserState,state))return authResult(url,'oauth-browser');
 let oauth;try{const stateHash=await hash(state);oauth=await env.DB.prepare('DELETE FROM oauth_requests WHERE state=? AND expires>? RETURNING *').bind(stateHash,Date.now()).first();}catch{console.error('Google OAuth state database failed');return authResult(url,'oauth-database');}if(!oauth)return authResult(url,'expired');
 if(url.searchParams.get('error'))return authResult(url,'cancelled');const code=url.searchParams.get('code')||'';if(!code||code.length>4096)return authResult(url,'oauth-code');
 let stage='rate';
 try{
  await throttle(env,'google-callback:'+await ipKey(request),20,900);stage='provider';const profile=await exchangeGoogleCode(request,env,oauth,code);stage='database';const identity=await env.DB.prepare("SELECT user_id FROM account_identities WHERE provider='google' AND subject=?").bind(profile.subject).first();
  if(oauth.intent==='delete'){
   if(!oauth.user_id||identity?.user_id!==oauth.user_id)return authResult(url,'identity-mismatch');const user=await env.DB.prepare('SELECT * FROM accounts WHERE id=?').bind(oauth.user_id).first();if(!user)return authResult(url,'failed');await deleteAccountData(env,user);return authResult(url,'deleted',{'Set-Cookie':sessionCookie('',request,0)});
  }
  let userId=identity?.user_id;
  if(oauth.intent==='link'){
   const user=oauth.user_id&&await env.DB.prepare('SELECT * FROM accounts WHERE id=?').bind(oauth.user_id).first();if(!user||user.email.toLowerCase()!==profile.email||identity&&identity.user_id!==user.id)return authResult(url,'identity-mismatch');
   if(!identity)await env.DB.prepare("INSERT INTO account_identities (provider,subject,user_id,email,created) VALUES ('google',?,?,?,?)").bind(profile.subject,user.id,profile.email,Date.now()).run();await env.DB.prepare('UPDATE accounts SET verified=1 WHERE id=?').bind(user.id).run();userId=user.id;
  }else if(!userId){
   const existing=await env.DB.prepare('SELECT id FROM accounts WHERE email=?').bind(profile.email).first();if(existing)return authResult(url,'existing-account');if(!oauth.allow_create)return authResult(url,'not-found');
   // OAuth-only accounts have no password. A random 256-bit placeholder is not a user credential.
   const id=crypto.randomUUID(),salt=random(),placeholder=random();await env.DB.batch([env.DB.prepare('INSERT INTO accounts (id,email,name,password,salt,recovery,created,password_iterations,verified,campaign) VALUES (?,?,?,?,?,?,?,?,1,?)').bind(id,profile.email,profile.name,placeholder,salt,await hash(random()),Date.now(),passwordIterations,cleanCampaign(oauth.campaign)),env.DB.prepare("INSERT INTO account_identities (provider,subject,user_id,email,created) VALUES ('google',?,?,?,?)").bind(profile.subject,id,profile.email,Date.now())]);await signupReferral(env,id,oauth.referral);userId=id;
  }
  const user=await env.DB.prepare('SELECT id FROM accounts WHERE id=?').bind(userId).first();if(!user)return authResult(url,'failed');await env.DB.prepare("UPDATE account_identities SET email=? WHERE provider='google' AND subject=?").bind(profile.email,profile.subject).run();stage='session';const token=await createSession(request,env,user);return authResult(url,oauth.intent==='link'?'linked':'success',{'Set-Cookie':sessionCookie(token,request)});
 }catch(error){console.error('Google OAuth callback failed',stage,error?.oauthReason||'',Number(error?.status)||0);return authResult(url,error?.status===409?'delete-blocked':stage==='rate'?'oauth-rate':stage==='provider'?(error?.oauthReason||'oauth-provider'):stage==='session'?'oauth-session':'oauth-database');}
}

async function startGoogle(request,env,url){
 await throttle(env,'google-start:'+await ipKey(request),30,900);const intent=url.searchParams.get('intent')==='delete'?'delete':'login';let userId=null;if(intent==='delete')userId=(await requireAccount(request,env)).id;const allowCreate=intent==='login'&&url.searchParams.get('mode')==='register'&&url.searchParams.get('consent')==='1';if(url.searchParams.get('mode')==='register'&&!allowCreate)fail('Прими условия и политику данных.');const target=await createOAuthRequest(request,env,{intent,userId,allowCreate,campaign:url.searchParams.get('campaign'),referral:url.searchParams.get('referral')});return new Response(null,{status:303,headers:{Location:target.url,'Set-Cookie':target.cookie,'Cache-Control':'no-store'}});
}

async function linkLegacyAccount(request,env){
 sameOrigin(request);const input=await data(request),email=String(input.email||'').trim().toLowerCase();if(!validEmail(email))fail('Укажи корректную почту.');await throttle(env,'legacy-link-ip:'+await ipKey(request),10,900);await throttle(env,'legacy-link-email:'+await hash(email),5,900);await challenge(request,env,input.challenge);const user=await env.DB.prepare('SELECT * FROM accounts WHERE email=?').bind(email).first();const actual=await passwordHash(String(input.password||'').slice(0,128),user?.salt||'invalid-account-salt',user?.password_iterations||passwordIterations);if(!user||!equalHash(actual,user.password))fail('Неверная почта или пароль.',401);const linked=await env.DB.prepare("SELECT 1 AS linked FROM account_identities WHERE provider='google' AND user_id=?").bind(user.id).first();if(linked)fail('Google уже подключён к этому аккаунту.',409);const target=await createOAuthRequest(request,env,{intent:'link',userId:user.id});return json({url:target.url},200,{'Set-Cookie':target.cookie});
}

export async function accountSummary(request,env){const user=await account(request,env);const publicInfo={googleReady:oauthReady(env),billingReady:billingReady(env),cryptoReady:cryptoReady(env),bepaidReady:bepaidReady(env),bepaidPrices:bepaidReady(env)?bepaidPrices(env):null,hdReady:Boolean(env.FISH_API_KEY),ownCloneReady:Boolean(env.OWN_CLONE_URL&&env.OWN_CLONE_TOKEN),officialReady:Boolean(env.AZURE_SPEECH_KEY&&env.AZURE_SPEECH_REGION),mailReady:mailReady(env),alignmentReady:Boolean(env.ALIGNMENT_URL&&env.ALIGNMENT_KEY),turnstileSiteKey:env.TURNSTILE_SITE_KEY||null,plans,topup};if(!user)return json({...publicInfo,user:null});const stale=await env.DB.prepare("SELECT id FROM generation_usage WHERE user_id=? AND state='pending' AND created<? LIMIT 12").bind(user.id,Date.now()-240000).all();for(const row of stale.results){await env.DB.batch([env.DB.prepare("UPDATE token_buckets SET used=MAX(0,used-(SELECT tokens FROM generation_usage WHERE id=?)) WHERE (user_id,period) IN (SELECT user_id,period FROM generation_usage WHERE id=? AND state='pending')").bind(row.id,row.id),env.DB.prepare("UPDATE generation_usage SET state='failed' WHERE id=? AND state='pending'").bind(row.id)]);}const plan=currentPlan(user);const period=periodFor(user);const bucket=await env.DB.prepare('SELECT used,bonus FROM token_buckets WHERE user_id=? AND period=?').bind(user.id,period).first();const usage=await env.DB.prepare('SELECT id,title,tokens,state,created,audio_key FROM generation_usage WHERE user_id=? ORDER BY created DESC LIMIT 20').bind(user.id).all();return json({...publicInfo,user:{id:user.id,email:user.email,name:user.name,verified:Boolean(user.verified),isAdmin:Boolean(env.ADMIN_USER_ID&&user.id===env.ADMIN_USER_ID),complimentaryPro:Boolean(user.complimentaryPro),billingStatus:user.complimentaryPro?'complimentary':user.billing_status,plan:plan.id,paidUntil:user.paid_until,canceled:Boolean(user.canceled)},balance:{base:plan.tokens,bonus:bucket?.bonus||0,total:plan.tokens+(bucket?.bonus||0),used:bucket?.used||0,remaining:Math.max(0,plan.tokens+(bucket?.bonus||0)-(bucket?.used||0)),period,resetsAt:user.complimentaryPro||plan.id==='free'?Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth()+1,1):user.paid_until},storage:{used:await storageUsage(env,user),total:plan.storage},usage:usage.results.map(row=>({...row,audio:row.audio_key?'/api/account/audio/'+row.id:null,audio_key:undefined}))});}

export async function handleAccount(request,env,url){
 if(!env.DB)fail('Кабинет временно недоступен.',503);
 if(url.pathname==='/api/account/me'&&request.method==='GET')return accountSummary(request,env);
 if(url.pathname==='/api/account/google/start'&&request.method==='GET')return startGoogle(request,env,url);
 if(url.pathname==='/api/account/google/callback'&&request.method==='GET')return googleCallback(request,env,url);
 if(request.method!=='POST')fail('Используй POST.',405);const path=url.pathname;
 if(path==='/api/account/google/link-legacy')return linkLegacyAccount(request,env);
 sameOrigin(request);
 if(['/api/account/request-verification','/api/account/request-reset','/api/account/confirm-email','/api/account/reset-email'].includes(path))return emailAction(request,env,url,await account(request,env));
 if(path==='/api/account/logout'){const token=/\bgolos_session=([a-f0-9]{64})\b/.exec(request.headers.get('cookie')||'')?.[1];if(token)await env.DB.prepare('DELETE FROM sessions WHERE token=?').bind(await hash(token)).run();return json({ok:true},200,{'Set-Cookie':sessionCookie('',request,0)});}
 if(path==='/api/account/delete'){
  const user=await requireAccount(request,env);if(oauthReady(env))fail('Подтверди удаление повторным входом через Google.',409);const input=await data(request);await throttle(env,'delete:'+user.id,5,900);if(!equalHash(await passwordHash(input.password||'',user.salt,user.password_iterations),user.password))fail('Неверный пароль.',401);await deleteAccountData(env,user);return json({ok:true},200,{'Set-Cookie':sessionCookie('',request,0)});
 }
 if(oauthReady(env)&&['/api/account/register','/api/account/login','/api/account/recover'].includes(path))fail('Вход по паролю отключён. Используй Google.',410);
 const input=await data(request),email=String(input.email||'').trim().toLowerCase();if(!validEmail(email))fail('Укажи корректную почту.');await throttle(env,'auth-ip:'+await ipKey(request),20,900);await throttle(env,'auth-email:'+await hash(email),10,900);await challenge(request,env,input.challenge);const user=await env.DB.prepare('SELECT * FROM accounts WHERE email=?').bind(email).first();
 if(path==='/api/account/register'){if(!validPassword(input.password))fail('Пароль должен содержать от 12 до 128 символов.');if(input.consent!==true)fail('Прими условия и политику данных.');if(user)fail('Не удалось создать аккаунт. Попробуй войти или восстановить доступ.',409);await throttle(env,'signup:'+await ipKey(request),3,86400);const id=crypto.randomUUID(),salt=random(),recovery=random();await env.DB.prepare('INSERT INTO accounts (id,email,name,password,salt,recovery,created,password_iterations) VALUES (?,?,?,?,?,?,?,?)').bind(id,email,String(input.name||email.split('@')[0]).trim().slice(0,60),await passwordHash(input.password,salt),salt,await hash(recovery),Date.now(),passwordIterations).run();const campaign=cleanCampaign(input.campaign);await env.DB.prepare('UPDATE accounts SET campaign=? WHERE id=?').bind(campaign,id).run();await signupReferral(env,id,input.referral);return session(request,env,{id},{recovery});}
 if(path==='/api/account/login'){const actual=await passwordHash(String(input.password||'').slice(0,128),user?.salt||'invalid-account-salt',user?.password_iterations||passwordIterations);if(!user||!equalHash(actual,user.password))fail('Неверная почта или пароль.',401);if(user.password_iterations<passwordIterations){const salt=random();await env.DB.prepare('UPDATE accounts SET password=?,salt=?,password_iterations=? WHERE id=?').bind(await passwordHash(input.password,salt),salt,passwordIterations,user.id).run();}return session(request,env,user);}
 if(path==='/api/account/recover'){if(!validPassword(input.password))fail('Новый пароль: от 12 до 128 символов.');if(!user||await hash(String(input.recovery||''))!==user.recovery)fail('Неверная почта или код восстановления.',401);const salt=random(),recovery=random(),nextHash=await hash(recovery);const results=await env.DB.batch([env.DB.prepare('UPDATE accounts SET password=?,salt=?,recovery=?,password_iterations=? WHERE id=? AND recovery=?').bind(await passwordHash(input.password,salt),salt,nextHash,passwordIterations,user.id,user.recovery),env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND EXISTS (SELECT 1 FROM accounts WHERE id=? AND recovery=?)').bind(user.id,user.id,nextHash),env.DB.prepare("DELETE FROM email_tokens WHERE user_id=? AND kind='reset' AND EXISTS (SELECT 1 FROM accounts WHERE id=? AND recovery=?)").bind(user.id,user.id,nextHash)]);if(!results[0].meta?.changes)fail('Код уже использован.',410);return session(request,env,user,{recovery});}
 fail('Неизвестное действие.',404);
}
