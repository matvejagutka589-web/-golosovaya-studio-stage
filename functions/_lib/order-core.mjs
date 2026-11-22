// Cloudflare Pages Functions: private order inbox backend, no paid APIs.
// Fails closed until KV binding and administrator secret are both configured.
import {normalizeOrderDraft} from '../../free-start/order-request.mjs';
export const TTL_SECONDS=30*24*60*60;
export const MAX_PER_DAY=6;
export const MAX_BODY_BYTES=12*1024;
const jsonHeaders={
 'Content-Type':'application/json; charset=utf-8',
 'Cache-Control':'private, no-store, max-age=0',
 'X-Content-Type-Options':'nosniff',
 'Referrer-Policy':'no-referrer'
};
export function respond(body,status=200){
 return new Response(JSON.stringify(body),{status,headers:jsonHeaders});
}
export function configured(env){
 return Boolean(env?.STUDIO_ORDERS &&
  typeof env.STUDIO_ORDERS.get==='function' &&
  typeof env.STUDIO_ORDERS.put==='function' &&
  typeof env.STUDIO_ORDERS.list==='function' &&
  typeof env.STUDIO_ADMIN_TOKEN==='string' &&
  env.STUDIO_ADMIN_TOKEN.length>=32);
}
export function sameOrigin(request){
 const incoming=request.headers.get('Origin');
 const url=new URL(request.url);
 return incoming===url.origin &&
  !['cross-site','same-site'].includes(request.headers.get('Sec-Fetch-Site'));
}
export async function parseBody(request){
 const contentType=request.headers.get('Content-Type')||'';
 if(!contentType.toLowerCase().startsWith('application/json'))
  throw Error('Используй JSON для передачи заявки.');
 const length=Number(request.headers.get('Content-Length')||0);
 if(Number.isFinite(length)&&length>MAX_BODY_BYTES)
  throw Error('Заявка слишком большая.');
 const raw=await request.text();
 if(new TextEncoder().encode(raw).byteLength>MAX_BODY_BYTES)
  throw Error('Заявка слишком большая.');
 let obj;
 try{obj=JSON.parse(raw);}catch{throw Error('Неверный формат JSON.');}
 if(!obj||Array.isArray(obj)||typeof obj!=='object')
  throw Error('Неверное содержимое заявки.');
 return obj;
}
export async function verifyAdmin(request,secret){
 const header=request.headers.get('Authorization')||'';
 const supplied=header.startsWith('Bearer ')?header.slice(7):'';
 if(typeof secret!=='string'||secret.length<32||supplied.length<32||supplied.length>200)
  return false;
 const bytes=new TextEncoder(),subtle=globalThis.crypto.subtle;
 const [a,b]=await Promise.all([
  subtle.digest('SHA-256',bytes.encode(supplied)),
  subtle.digest('SHA-256',bytes.encode(secret))
 ]);
 const x=new Uint8Array(a),y=new Uint8Array(b);
 let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];
 return diff===0;
}
export function orderKey(id){
 if(!/^ord_[a-f0-9]{24}$/.test(String(id||'')))
  throw Error('Неверный номер заказа.');
 return 'order:'+id;
}
function makeOrderId(){
 const bytes=new Uint8Array(12);
 globalThis.crypto.getRandomValues(bytes);
 return 'ord_'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
export async function writeOrder(request,env,{now=Date.now()}={}){
 if(!configured(env))return respond({enabled:false,error:'Приём заявок ещё не подключён. Используй ручную отправку.'},503);
 if(!sameOrigin(request))return respond({error:'Отправка разрешена только с сайта Studio.'},403);
 let raw,data;
 try{
  raw=await parseBody(request);
  if(raw.website)throw Error('Ошибка проверки формы.');
  if(raw.storageConsent!==true)throw Error('Необходимо согласие на хранение заявки.');
  data=normalizeOrderDraft(raw);
 }catch(e){return respond({error:String(e.message||e).slice(0,170)},400);}
 const ip=request.headers.get('CF-Connecting-IP');
 if(!ip||ip.length>64)return respond({error:'Не удалось проверить ограничение частоты запросов.'},503);
 // Only a salted hash of the IP is stored; it expires. No IP stored in order.
 const date=new Date(now).toISOString().slice(0,10);
 const material=env.STUDIO_ADMIN_TOKEN+'|'+date+'|'+ip;
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(material));
 const key='rate:'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 try{
  const recent=await env.STUDIO_ORDERS.get(key,'json')||{count:0,last:0};
  if(recent.count>=MAX_PER_DAY||now-recent.last<20000)
   return respond({error:'Слишком много запросов. Попробуй позднее или отправь заявку вручную.'},429);
  await env.STUDIO_ORDERS.put(key,JSON.stringify({count:recent.count+1,last:now}),{expirationTtl:86400});
  const id=makeOrderId(),createdAt=new Date(now).toISOString();
  const order={
   schema:'golosovaya-inbox-order-v1',id,createdAt,updatedAt:createdAt,
   expiresAt:new Date(now+TTL_SECONDS*1000).toISOString(),
   status:'RECEIVED',paymentVerified:false,priceCents:null,
   service:data.service,title:data.title,brief:data.brief,contact:data.contact,
   script:data.script,voice:data.voice,durationSeconds:data.durationSeconds,
   sceneCount:data.sceneCount,subtitles:data.subtitles,music:data.music
  };
  await env.STUDIO_ORDERS.put(orderKey(id),JSON.stringify(order),{expirationTtl:TTL_SECONDS});
  return respond({accepted:true,id,createdAt,status:'RECEIVED',message:'Заявка сохранена для ручного рассмотрения. Это не подтверждение оплаты или сроков.'},201);
 }catch{
  return respond({accepted:false,error:'Хранилище временно недоступно. Скопируй заявку и отправь вручную. Повторная отправка может создать дубликат.'},503);
 }
}
export async function listOrders(request,env){
 if(!configured(env))return respond({error:'Хранилище не подключено.'},503);
 if(!await verifyAdmin(request,env.STUDIO_ADMIN_TOKEN))
  return respond({error:'Неверный доступ.'},401);
 const cursor=new URL(request.url).searchParams.get('cursor');
 if(cursor&&(cursor.length>1024||!/^[A-Za-z0-9+/_=\-]+$/.test(cursor)))
  return respond({error:'Неверная страница.'},400);
 try{
  const query={prefix:'order:',limit:30,...(cursor?{cursor}:{})};
  const list=await env.STUDIO_ORDERS.list(query);
  const orders=(await Promise.all((list.keys||[]).map(async key=>{
   try{return await env.STUDIO_ORDERS.get(key.name,'json');}catch{return null;}
  }))).filter(Boolean).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
  return respond({orders,cursor:list.list_complete?null:list.cursor||null});
 }catch{return respond({error:'Не удалось открыть список заявок.'},503);}
}
const NEXT_STATUS=new Set(['REVIEWING','REPLIED','CLOSED']);
export async function updateOrder(request,env){
 if(!configured(env))return respond({error:'Хранилище не подключено.'},503);
 if(!sameOrigin(request))return respond({error:'Неверный источник запроса.'},403);
 if(!await verifyAdmin(request,env.STUDIO_ADMIN_TOKEN))
  return respond({error:'Неверный доступ.'},401);
 let body,key;
 try{
  body=await parseBody(request);
  key=orderKey(body.id);
  if(body.action!=='delete'&&!NEXT_STATUS.has(body.status))
   throw Error('Недопустимый статус.');
 }catch(e){return respond({error:String(e.message||e)},400);}
 try{
  const order=await env.STUDIO_ORDERS.get(key,'json');
  if(!order)return respond({error:'Заявка не найдена или срок хранения истёк.'},404);
  if(body.action==='delete'){
   await env.STUDIO_ORDERS.delete(key);
   return respond({ok:true,deleted:true});
  }
  if(order.status==='CLOSED'&&body.status!=='CLOSED')
   return respond({error:'Закрытую заявку нельзя повторно открыть без новой заявки.'},409);
  const updated={...order,status:body.status,updatedAt:new Date().toISOString()};
  // Keep the original expiry, rather than silently prolonging retention.
  const seconds=Math.max(60,Math.round((Date.parse(order.expiresAt)-Date.now())/1000));
  await env.STUDIO_ORDERS.put(key,JSON.stringify(updated),{expirationTtl:seconds});
  return respond({ok:true,id:order.id,status:updated.status});
 }catch{return respond({error:'Не получилось изменить заявку.'},503);}
}
