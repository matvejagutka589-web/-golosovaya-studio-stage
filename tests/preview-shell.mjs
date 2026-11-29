import assert from 'node:assert/strict';
import worker from '../worker/index.js';
const base='https://preview.example',paths=[];
const shell='<!doctype html><body><main id="studio">Голосовая</main></body>';
const env={STUDIO_RENDER_PREVIEW:'true',ASSETS:{async fetch(request){const path=new URL(request.url).pathname;paths.push(path);return new Response(path==='/studio-shell.asset'?shell:'asset '+path);}},DB:new Proxy({},{get(){throw Error('Preview accessed DB');}}),FILES_KV:new Proxy({},{get(){throw Error('Preview accessed KV');}}),BACKUP_KEY:'must-not-run-maintenance'};
let count=0;
const check=(value,message)=>{assert.ok(value,message);count++;};
const call=(path,method='GET')=>worker.fetch(new Request(base+path,{method,headers:{Cookie:'golos_session='+'a'.repeat(64)}}),env,{waitUntil(){throw Error('Preview scheduled maintenance');}});
const redirect=await call('/');check(redirect.status===302,'root redirect');check(redirect.headers.get('location')===base+'/?videoBeta=1','V46 default');
for(const path of ['/?videoBeta=1','/?videoBeta=0','/index.html?videoBeta=1','/tiktok?videoBeta=1']){
 const res=await call(path);const body=await res.text();check(res.status===200&&body.includes('id="studio"')&&body.includes('Тестовая версия V46'),'unified HTML '+path);check(res.headers.get('Content-Type').includes('text/html')&&res.headers.get('Cache-Control')==='no-store','HTML headers');
}
const head=await call('/?videoBeta=1','HEAD');check(head.status===200&&await head.text()==='','HEAD');
for(const path of ['/studio-app.123.js','/studio.css','/workspace.css','/manifest.json','/engine/model.wasm','/video-beta/availability.json','/video-beta/video-editor/'])check((await call(path)).ok,'public asset '+path);
const guest=await (await call('/api/account/me')).json();check(guest.user===null&&guest.preview&&!guest.googleReady&&!guest.billingReady,'isolated guest');check((await (await call('/api/health')).json()).preview,'preview health');
for(const [path,method] of [['/api/tts','POST'],['/api/billing/checkout','POST'],['/api/account/google/start','GET'],['/api/files','GET'],['/api/admin/release','GET'],['/api/metric','POST'],['/api','GET'],['/','POST']]){
 const before=paths.length;const res=await call(path,method);check(res.status===403&&paths.length===before,'deny '+method+' '+path);
}
const editor=await call('/video-editor/?araPilot=1');check(editor.headers.get('location')===base+'/video-beta/video-editor/?araPilot=1','direct editor');
const prod=await worker.fetch(new Request(base+'/'),{ASSETS:env.ASSETS});check(prod.status===200&&await prod.text()===shell,'stable production unchanged');
console.log('PASS '+count+' preview shell, default V46 route and API isolation assertions');
