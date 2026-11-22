import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {configured,respond,writeOrder,listOrders,updateOrder,TTL_SECONDS,MAX_PER_DAY}
 from '../functions/_lib/order-core.mjs';
import {onRequestGet as configGet,onRequestPost as postOrder}
 from '../functions/api/orders.js';
import {onRequestGet as adminGet} from '../functions/api/order-admin.js';

const SECRET='test-only-replace-with-long-random-password-123456789012345';
const ROOT='https://golosovaya-studio-stage.pages.dev';
function kv(){
 const map=new Map(),puts=[];
 return {
  map,puts,
  async get(key,as){const v=map.get(key);return v&&as==='json'?JSON.parse(v):v||null;},
  async put(key,value,opts){map.set(key,value);puts.push({key,opts});},
  async delete(key){map.delete(key);},
  async list({prefix,limit=30}){
   return {keys:[...map.keys()].filter(x=>x.startsWith(prefix)).slice(0,limit).map(name=>({name})),
    list_complete:true,cursor:''};
  }
 };
}
function env(){return {STUDIO_ORDERS:kv(),STUDIO_ADMIN_TOKEN:SECRET};}
const body={
 service:'voice',title:'Тестовый ролик',contact:'@test_123',
 brief:'Нужно озвучить небольшой документальный видеоролик.',
 script:'Текст для генерации русской речи',voice:'denis',
 consent:true,storageConsent:true,website:'',durationSeconds:null,sceneCount:null,
 music:false,subtitles:false
};
function req(url=ROOT+'/api/orders',{
 method='POST',data=body,origin=ROOT,ip='192.0.2.17',token=''
}={}){
 return new Request(url,{
  method,
  headers:{
   ...(method==='POST'?{'Content-Type':'application/json','Origin':origin}:{}),
   ...(ip?{'CF-Connecting-IP':ip}:{}),
   ...(token?{'Authorization':'Bearer '+token}:{})
  },
  ...(method==='POST'?{body:JSON.stringify(data)}:{})
 });
}
test('inbox is disabled without KV binding AND long admin secret; no fake receipt',async()=>{
 assert.equal(configured({}),false);
 assert.equal(configured({STUDIO_ORDERS:kv(),STUDIO_ADMIN_TOKEN:'short'}),false);
 const status=await configGet({env:{}});
 assert.deepEqual(await status.json(),{enabled:false,storage:'Cloudflare KV',retentionDays:30,automaticPayment:false});
 const response=await postOrder({request:req(),env:{}});
 assert.equal(response.status,503);
 assert.equal((await response.json()).accepted,undefined);
});
test('valid same-origin consented customer request is persisted with 30-day expiry',async()=>{
 const e=env(),now=Date.now();
 const response=await writeOrder(req(),e,{now});
 assert.equal(response.status,201);
 const confirmation=await response.json();
 assert.equal(confirmation.accepted,true);
 assert.match(confirmation.id,/^ord_[a-f0-9]{24}$/);
 assert.equal(confirmation.status,'RECEIVED');
 const record=JSON.parse(e.STUDIO_ORDERS.map.get('order:'+confirmation.id));
 assert.equal(record.contact,'@test_123');
 assert.equal(record.script,body.script);
 assert.equal(record.paymentVerified,false);
 assert.equal(record.priceCents,null);
 assert.equal(record.status,'RECEIVED');
 assert.equal(record.expiresAt,new Date(now+TTL_SECONDS*1000).toISOString());
 assert.ok(!JSON.stringify(record).includes('192.0.2.17'));
 assert.equal(e.STUDIO_ORDERS.puts.length,2);
 assert.equal(e.STUDIO_ORDERS.puts.find(x=>x.key.startsWith('order:')).opts.expirationTtl,TTL_SECONDS);
 assert.match(response.headers.get('Cache-Control'),/no-store/);
});
test('origin, mandatory storage consent, bot field and rate limits fail closed',async()=>{
 const e=env(),now=Date.now();
 assert.equal((await writeOrder(req(ROOT+'/api/orders',{origin:'https://evil.com'}),e,{now})).status,403);
 assert.equal((await writeOrder(req(ROOT+'/api/orders',{data:{...body,storageConsent:false}}),e,{now})).status,400);
 assert.equal((await writeOrder(req(ROOT+'/api/orders',{data:{...body,website:'http://spam'}}),e,{now})).status,400);
 assert.equal((await writeOrder(req(ROOT+'/api/orders',{ip:null}),e,{now})).status,503);
 assert.equal(e.STUDIO_ORDERS.map.size,0);
 assert.equal((await writeOrder(req(),e,{now})).status,201);
 assert.equal((await writeOrder(req(),e,{now:now+1000})).status,429);
 // Simulated sparse customer requests eventually reach free-tier per-IP cap.
 for(let i=1;i<MAX_PER_DAY;i++)
  assert.equal((await writeOrder(req(),e,{now:now+(i*25000)})).status,201);
 assert.equal((await writeOrder(req(),e,{now:now+(MAX_PER_DAY*25000)})).status,429);
});
test('admin token hides orders from strangers and controls status without payment',async()=>{
 const e=env(),now=Date.now();
 const created=await writeOrder(req(),e,{now});
 const id=(await created.json()).id;
 const url=ROOT+'/api/order-admin';
 const bad=await adminGet({request:req(url,{method:'GET',token:'wrong'}),env:e});
 assert.equal(bad.status,401);
 const ok=await listOrders(req(url,{method:'GET',token:SECRET}),e);
 assert.equal(ok.status,200);
 const list=await ok.json();
 assert.equal(list.orders.length,1);
 assert.equal(list.orders[0].id,id);
 assert.equal(list.orders[0].paymentVerified,false);
 const updated=await updateOrder(req(url,{data:{id,status:'REVIEWING'},token:SECRET}),e);
 assert.equal(updated.status,200);
 assert.equal((await updated.json()).status,'REVIEWING');
 const record=JSON.parse(e.STUDIO_ORDERS.map.get('order:'+id));
 assert.equal(record.paymentVerified,false);
 const deleted=await updateOrder(req(url,{data:{id,action:'delete'},token:SECRET}),e);
 assert.equal(deleted.status,200);
 assert.equal(e.STUDIO_ORDERS.map.has('order:'+id),false);
});
test('API calls never leak admin secret; owner UI does not cache credentials',async()=>{
 const names=[
  '../functions/api/orders.js','../functions/api/order-admin.js',
  '../free-start/order-admin.js','../free-start/orders-admin.html',
  '../free-start/order-client.js','../free-start/order.html'
 ];
 const files=await Promise.all(names.map(x=>readFile(new URL(x,import.meta.url),'utf8')));
 for(const src of files){
  assert.ok(!src.includes(SECRET));
  assert.ok(!src.includes('localStorage'));
 }
 assert.match(files[2],/credentials:'omit'/);
 assert.match(files[4],/storageConsent:true/);
 assert.match(files[5],/id="storage-consent"/);
 const routes=JSON.parse(await readFile(new URL('../free-start/_routes.json',import.meta.url),'utf8'));
 assert.deepEqual(routes.include,['/api/*']);
 assert.deepEqual(routes.exclude,[]);
});
