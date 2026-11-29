import {account,requireAccount} from './accounts.js';
import {json,fail,data,sameOrigin,throttle,ipKey} from './http.js';
import {billingReady,bepaidReady} from './plans.js';
import {runBackup,backupExport} from './backup.js';
export function releaseChecks(env){return [
 ['tts','Официальный TTS',Boolean(env.AZURE_SPEECH_KEY&&env.AZURE_SPEECH_REGION)],
 ['mail','Письма и восстановление',Boolean(env.RESEND_API_KEY&&env.MAIL_FROM)],
 ['billing','Приём оплаты',billingReady(env)||bepaidReady(env)],
 ['seller','Данные продавца',Boolean(env.MERCHANT_NAME&&env.MERCHANT_COUNTRY&&env.SUPPORT_EMAIL)],
 ['protection','Защита регистрации',Boolean(env.TURNSTILE_SITE_KEY&&env.TURNSTILE_SECRET_KEY)],
 ['admin','Доступ владельца',Boolean(env.ADMIN_USER_ID)],
 ['backup','Зашифрованные резервные копии',Boolean(env.BACKUP_KEY)],
 ['deviceQA','Проверки Android / iPhone / CapCut',env.DEVICE_QA_APPROVED==='true'],
 ['paymentQA','Проверка реальных платёжных сценариев',env.PAYMENTS_QA_APPROVED==='true'],
 ['voiceQA','Слушательская проверка голосов',env.VOICE_QA_APPROVED==='true'],
 ['legalQA','Проверка условий продавцом',env.LEGAL_REVIEW_APPROVED==='true'],
 ['alerts','Уведомления об ошибках',Boolean(env.ALERT_EMAIL&&env.RESEND_API_KEY&&env.MAIL_FROM)]
 ].map(([id,label,ready])=>({id,label,ready}));}
export async function operationalAlert(env,kind,message){const id=new Date().toISOString().slice(0,10)+':'+kind;const result=await env.DB.prepare('INSERT OR IGNORE INTO operational_alerts (id,kind,message,created) VALUES (?,?,?,?)').bind(id,kind,message.slice(0,500),Date.now()).run();if(!result.meta?.changes||!env.ALERT_EMAIL||!env.RESEND_API_KEY||!env.MAIL_FROM)return;
 try{const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'ops-'+id},body:JSON.stringify({from:env.MAIL_FROM,to:[env.ALERT_EMAIL],subject:'Голосовая: '+kind,text:message+'\nПроверь панель владельца. Сценарии и аудио в это письмо не включены.'}),signal:AbortSignal.timeout(10000)});if(response.ok)await env.DB.prepare('UPDATE operational_alerts SET delivered=1 WHERE id=?').bind(id).run();}catch{}
}
export async function maintenance(env){await runBackup(env);const day=Date.now()-86400000;const row=await env.DB.prepare("SELECT COUNT(*) AS total,SUM(state='failed') AS failed FROM generation_usage WHERE created>?").bind(day).first();if(row.total>=20&&row.failed/row.total>.05)await operationalAlert(env,'generation-errors','За последние 24 часа неудачных генераций: '+row.failed+' из '+row.total+'.');const failed=await env.DB.prepare("SELECT id FROM backup_runs WHERE state='failed' AND created>? LIMIT 1").bind(day).first();if(failed)await operationalAlert(env,'backup-failed','Резервная копия не завершилась. Проверь ошибку и запусти новый снимок.');}
function tarHeader(name,size){const bytes=new Uint8Array(512),encoder=new TextEncoder();const put=(at,length,value)=>bytes.set(encoder.encode(value).subarray(0,length),at);put(0,100,name);put(100,8,'0000600\0');put(108,8,'0000000\0');put(116,8,'0000000\0');put(124,12,size.toString(8).padStart(11,'0')+'\0');put(136,12,Math.floor(Date.now()/1000).toString(8).padStart(11,'0')+'\0');bytes.fill(32,148,156);bytes[156]=48;put(257,6,'ustar\0');put(263,2,'00');const checksum=bytes.reduce((a,b)=>a+b,0);put(148,8,checksum.toString(8).padStart(6,'0')+'\0 ');return bytes;}
export async function releaseApi(request,env,url){
 if(url.pathname==='/api/health'){if(request.method!=='GET')fail('Используй GET.',405);return json({status:'beta',checks:releaseChecks(env),supportEmail:env.SUPPORT_EMAIL||null,merchant:{name:env.MERCHANT_NAME||null,country:env.MERCHANT_COUNTRY||null},message:'Ранний доступ. Платные продажи откроются после подключения и проверки сервисов.'});}
 if(url.pathname==='/api/support'){if(request.method!=='POST')fail('Используй POST.',405);sameOrigin(request);await throttle(env,'support:'+await ipKey(request),5,3600);const user=await account(request,env),input=await data(request,5000),email=user?.email||String(input.email||'').trim().toLowerCase(),message=String(input.message||'').trim();if(!/^[^\s@]{1,64}@[^\s@]{1,180}\.[^\s@]{2,30}$/.test(email)||message.length<10||message.length>3000||(!user&&input.consent!==true))fail('Укажи почту, сообщение от 10 до 3 000 символов и согласие на обработку обращения.');const id=crypto.randomUUID();await env.DB.prepare('INSERT INTO support_requests (id,user_id,email,message,category,created) VALUES (?,?,?,?,?,?)').bind(id,user?.id||null,email,message,input.category==='device-test'?'device-test':'support',Date.now()).run();return json({id,message:'Обращение сохранено. Сохрани номер: '+id+'.'});}
 const user=await requireAccount(request,env);if(!env.ADMIN_USER_ID||user.id!==env.ADMIN_USER_ID)fail('Нет доступа.',403);
 if(url.pathname==='/api/admin/waitlist'&&request.method==='GET'){
  const offset=Number(url.searchParams.get('offset')||0);if(!Number.isSafeInteger(offset)||offset<0||offset>10000)fail('Некорректная страница.',400);
  const counts=await env.DB.prepare("SELECT plan,status,COUNT(*) AS total FROM studio_waitlist GROUP BY plan,status").all();
  const {results}=await env.DB.prepare('SELECT email,plan,currency,created,campaign,status,contacted_at FROM studio_waitlist ORDER BY created DESC LIMIT 101 OFFSET ?').bind(offset).all();
  return json({counts:counts.results,rows:results.slice(0,100),nextOffset:results.length>100?offset+100:null});
 }
 if(url.pathname==='/api/admin/waitlist/status'&&request.method==='POST'){
  sameOrigin(request);await throttle(env,'waitlist-admin:'+user.id,120,3600);
  const {email,plan,status}=await data(request,512);
  if(!/^[^\s@]{1,64}@[^\s@]{1,180}\.[^\s@]{2,30}$/.test(email||'')||!['creator','pro'].includes(plan)||!['new','contacted'].includes(status))fail('Некорректная заявка.',400);
  const result=await env.DB.prepare('UPDATE studio_waitlist SET status=?,contacted_at=? WHERE email=? AND plan=?').bind(status,status==='contacted'?Date.now():null,email,plan).run();
  if(!result.meta?.changes)fail('Заявка не найдена.',404);return json({ok:true});
 }
 if(url.pathname==='/api/admin/waitlist.csv'&&request.method==='GET'){
  const {results}=await env.DB.prepare('SELECT email,plan,currency,created,campaign,status,contacted_at FROM studio_waitlist ORDER BY created DESC LIMIT 5001').all();
  if(results.length>5000)fail('Заявок больше 5 000: выгрузи данные через резервную копию.',413);
  const cell=value=>{const safe=String(value??'');return '"'+(/^[=+\-@\t\r]/.test(safe)?"'":'')+safe.replaceAll('"','""')+'"';};
  const lines=['email,plan,currency,created,campaign,status,contacted_at',...results.map(row=>[row.email,row.plan,row.currency,new Date(row.created).toISOString(),row.campaign,row.status,row.contacted_at?new Date(row.contacted_at).toISOString():''].map(cell).join(','))];
  return new Response('\ufeff'+lines.join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="golosovaya-waitlist.csv"','Cache-Control':'no-store'}});
 }
 if(url.pathname==='/api/admin/release'&&request.method==='GET'){const backups=await env.DB.prepare('SELECT id,state,error,created,cursor,planned FROM backup_runs ORDER BY created DESC LIMIT 8').all(),alerts=await env.DB.prepare('SELECT * FROM operational_alerts ORDER BY created DESC LIMIT 20').all(),support=await env.DB.prepare('SELECT id,email,message,category,state,created FROM support_requests ORDER BY created DESC LIMIT 40').all();return json({checks:releaseChecks(env),backups:backups.results,alerts:alerts.results,support:support.results});}
 if(url.pathname==='/api/admin/backup-key'&&request.method==='POST'){sameOrigin(request);await throttle(env,'backup-key:'+user.id,3,3600);if(!env.BACKUP_KEY)fail('Ключ не настроен.',503);return json({key:env.BACKUP_KEY});}
 if(url.pathname==='/api/admin/backup'&&request.method==='POST'){sameOrigin(request);await throttle(env,'backup:'+user.id,12,3600);if(!env.BACKUP_KEY)fail('Ключ шифрования резервных копий не настроен.',503);await runBackup(env,{force:true});return json({message:'Обработана очередная часть снимка. Проверь состояние и при необходимости продолжи.'});}
 if(url.pathname.startsWith('/api/admin/backup/')&&request.method==='GET'){const id=url.pathname.split('/').at(-1);const row=await env.DB.prepare('SELECT * FROM backup_runs WHERE id=?').bind(id).first();if(!row||row.state!=='ready')fail('Готовая копия не найдена.',404);const archive=await backupExport(env,row);const iterator=archive.entries();let buffer=[],finished=false;const stream=new ReadableStream({async pull(controller){try{if(buffer.length){controller.enqueue(buffer.shift());return;}if(finished){controller.close();return;}const next=await iterator.next();if(next.done){finished=true;controller.enqueue(new Uint8Array(1024));return;}const {name,bytes}=next.value;controller.enqueue(tarHeader(name,bytes.length));buffer.push(bytes);if(bytes.length%512)buffer.push(new Uint8Array(512-bytes.length%512));}catch(error){controller.error(error);}},async cancel(){await iterator.return?.();}});return new Response(stream,{headers:{'Content-Type':'application/x-tar','Content-Disposition':'attachment; filename="golosovaya-backup-'+id+'.tar"','Cache-Control':'no-store'}});}
 fail('Маршрут не найден.',404);
}
