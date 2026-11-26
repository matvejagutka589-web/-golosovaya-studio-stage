import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import {DB,BUCKET} from '../scripts/local-store.mjs';
import {hash} from '../worker/http.js';

const origin='https://test.golosovaya.example';
const suffix=crypto.randomUUID();
const clientId='google-client-'+suffix;
const env={DB,BUCKET,ASSETS:{fetch:()=>new Response('asset')},GOOGLE_OAUTH_CLIENT_ID:clientId,GOOGLE_OAUTH_CLIENT_SECRET:'test-secret',GOOGLE_OAUTH_REDIRECT_URI:origin+'/api/account/google/callback'};
const request=(path,options={})=>new Request(origin+path,{...options,headers:{origin,'cf-connecting-ip':'oauth-test-'+suffix,...options.headers}});
const keyPair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const publicJwk={...await crypto.subtle.exportKey('jwk',keyPair.publicKey),kid:'test-key',use:'sig',alg:'RS256'};
let profile,expectedVerifier,oauthBrowserCookie,tokenFailure;
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
async function idToken(nonce){const now=Math.floor(Date.now()/1000),head=encode({alg:'RS256',kid:'test-key',typ:'JWT'}),body=encode({iss:'https://accounts.google.com',aud:clientId,sub:profile.subject,email:profile.email,email_verified:true,name:profile.name,nonce,iat:now-1,exp:now+3600});const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keyPair.privateKey,new TextEncoder().encode(head+'.'+body));return head+'.'+body+'.'+Buffer.from(signature).toString('base64url');}
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,options={})=>{
 if(String(url)==='https://oauth2.googleapis.com/token'){assert.equal(options.redirect,'manual');const fields=new URLSearchParams(options.body);assert.equal(fields.get('client_id'),clientId);assert.equal(fields.get('client_secret'),'test-secret');assert.equal(fields.get('redirect_uri'),origin+'/api/account/google/callback');assert.equal(fields.get('code_verifier'),expectedVerifier);if(tokenFailure)return Response.json({error:tokenFailure},{status:400});return Response.json({id_token:await idToken(profile.nonce)});}
 if(String(url)==='https://www.googleapis.com/oauth2/v3/certs'){assert.equal(options.redirect,'manual');return Response.json({keys:[publicJwk]});}
 throw new Error('Unexpected OAuth fetch: '+url);
};

async function begin(query){const response=await worker.fetch(request('/api/account/google/start?'+query),env);assert.equal(response.status,303);oauthBrowserCookie=response.headers.get('set-cookie').split(';')[0];const target=new URL(response.headers.get('location'));assert.equal(target.origin,'https://accounts.google.com');assert.equal(target.searchParams.get('code_challenge_method'),'S256');const state=target.searchParams.get('state'),oauth=await DB.prepare('SELECT verifier,nonce FROM oauth_requests WHERE state=?').bind(await hash(state)).first();assert.ok(oauth);expectedVerifier=oauth.verifier;profile.nonce=oauth.nonce;return state;}
async function callback(state,cookie=oauthBrowserCookie){return worker.fetch(request('/api/account/google/callback?code=test-code&state='+state,{headers:{cookie}}),env);}

try{
 profile={subject:'100000000001',email:'google-'+suffix+'@example.test',name:'Google Test'};
 tokenFailure='invalid_client';let state=await begin('mode=register&consent=1');let invalid=await callback(state);assert.equal(new URL(invalid.headers.get('location')).searchParams.get('auth'),'oauth-client');tokenFailure='invalid_grant';state=await begin('mode=register&consent=1');invalid=await callback(state);assert.equal(new URL(invalid.headers.get('location')).searchParams.get('auth'),'oauth-grant');tokenFailure=null;
 state=await begin('mode=register&consent=1&campaign=oauth-test');
 let response=await callback(state,'');assert.equal(new URL(response.headers.get('location')).searchParams.get('auth'),'oauth-browser');
 response=await callback(state);assert.equal(response.status,303);assert.equal(new URL(response.headers.get('location')).searchParams.get('auth'),'success');let cookie=response.headers.get('set-cookie').split(';')[0];
 const replay=await callback(state);assert.equal(new URL(replay.headers.get('location')).searchParams.get('auth'),'expired');
 let summary=await (await worker.fetch(request('/api/account/me',{headers:{cookie}}),env)).json();const googleUserId=summary.user.id;assert.equal(summary.user.email,profile.email);assert.equal(summary.user.verified,true);assert.equal(summary.balance.remaining,5000);
 await DB.prepare("UPDATE accounts SET plan='creator' WHERE id=?").bind(googleUserId).run();await DB.prepare('INSERT INTO token_buckets (user_id,period,used,bonus) VALUES (?,?,?,?)').bind(googleUserId,'oauth-preserved',123,456).run();
 state=await begin('mode=login');response=await callback(state);cookie=response.headers.get('set-cookie').split(';')[0];summary=await (await worker.fetch(request('/api/account/me',{headers:{cookie}}),env)).json();assert.equal(summary.user.id,googleUserId);assert.equal((await DB.prepare('SELECT bonus FROM token_buckets WHERE user_id=? AND period=?').bind(googleUserId,'oauth-preserved').first()).bonus,456);

 const legacyEmail='legacy-'+suffix+'@example.test',legacyPassword='Legacy-password-'+suffix,legacyEnv={DB,BUCKET,ASSETS:env.ASSETS};
 response=await worker.fetch(request('/api/account/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:legacyEmail,password:legacyPassword,name:'Legacy Test',consent:true})}),legacyEnv);assert.equal(response.status,200);const legacyUser=(await DB.prepare('SELECT id FROM accounts WHERE email=?').bind(legacyEmail).first()).id;
 profile={subject:'100000000002',email:legacyEmail,name:'Legacy Google'};state=await begin('mode=login');response=await callback(state);assert.equal(new URL(response.headers.get('location')).searchParams.get('auth'),'existing-account');assert.equal(await DB.prepare("SELECT user_id FROM account_identities WHERE provider='google' AND subject=?").bind(profile.subject).first(),null);
 response=await worker.fetch(request('/api/account/google/link-legacy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:legacyEmail,password:'wrong-password'})}),env);assert.equal(response.status,401);
 response=await worker.fetch(request('/api/account/google/link-legacy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:legacyEmail,password:legacyPassword})}),env);assert.equal(response.status,200);oauthBrowserCookie=response.headers.get('set-cookie').split(';')[0];const linkTarget=new URL((await response.json()).url),linkState=linkTarget.searchParams.get('state'),oauth=await DB.prepare('SELECT verifier,nonce FROM oauth_requests WHERE state=?').bind(await hash(linkState)).first();expectedVerifier=oauth.verifier;profile.nonce=oauth.nonce;response=await callback(linkState);assert.equal(new URL(response.headers.get('location')).searchParams.get('auth'),'linked');cookie=response.headers.get('set-cookie').split(';')[0];summary=await (await worker.fetch(request('/api/account/me',{headers:{cookie}}),env)).json();assert.equal(summary.user.id,legacyUser);assert.equal(summary.user.verified,true);

 await DB.prepare('DELETE FROM token_buckets WHERE user_id IN (?,?)').bind(googleUserId,legacyUser).run();await DB.prepare('DELETE FROM sessions WHERE user_id IN (?,?)').bind(googleUserId,legacyUser).run();await DB.prepare('DELETE FROM accounts WHERE id IN (?,?)').bind(googleUserId,legacyUser).run();
 console.log('PASS: Google OAuth PKCE, signed ID tokens, stable accounts, preserved balances, safe legacy linking, and verified email.');
}finally{globalThis.fetch=originalFetch;}
