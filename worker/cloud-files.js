import {requireAccount} from './accounts.js';
import {currentPlan} from './plans.js';
import {json,fail,data,sameOrigin,body} from './http.js';
export async function cloudFiles(request,env,url){
 const user=await requireAccount(request,env);if(!env.BUCKET)fail('Облачное хранилище пока недоступно.',503);
 const id=url.pathname.split('/')[3];
 if(request.method==='GET'){
  if(!id){const rows=await env.DB.prepare('SELECT id,kind,name,bytes,updated,summary FROM cloud_files WHERE user_id=? ORDER BY updated DESC').bind(user.id).all();return json({files:rows.results.map(row=>({...row,metadata:JSON.parse(row.summary),summary:undefined}))});}
  const row=await env.DB.prepare('SELECT object_key FROM cloud_files WHERE user_id=? AND id=?').bind(user.id,id).first();if(!row)fail('Файл не найден.',404);const object=await env.BUCKET.get(row.object_key);if(!object)fail('Файл не найден.',404);return new Response(object.body,{headers:{'Content-Type':'application/json','Cache-Control':'private, no-store'}});
 }
 sameOrigin(request);if(!/^[a-zA-Z0-9_-]{8,110}$/.test(id||''))fail('Некорректный идентификатор.');
 const existing=await env.DB.prepare('SELECT * FROM cloud_files WHERE user_id=? AND id=?').bind(user.id,id).first();
 if(request.method==='DELETE'){if(existing){await env.BUCKET.delete(existing.object_key);await env.DB.prepare('DELETE FROM cloud_files WHERE user_id=? AND id=?').bind(user.id,id).run();}return json({ok:true});}
 if(request.method!=='PUT')fail('Метод не поддерживается.',405);
 const raw=await body(request,12000000);let payload;try{payload=JSON.parse(new TextDecoder().decode(raw));}catch{fail('Некорректный файл.');}
 const {kind,name,content}=payload;if(!['project','clone','take'].includes(kind)||typeof name!=='string'||name.length>100||!content||typeof content!=='object')fail('Проверь содержимое файла.');
 if(existing&&existing.kind!==kind)fail('Тип сохранённого файла нельзя изменить.');
 const plan=currentPlan(user);const stats=await env.DB.prepare('SELECT SUM(bytes) AS bytes, SUM(CASE WHEN kind=? THEN 1 ELSE 0 END) AS count FROM cloud_files WHERE user_id=?').bind(kind,user.id).first();
 const max=kind==='clone'?plan.clones:kind==='take'?20:plan.projects;
 if(!existing&&stats.count>=max)fail('Достигнут лимит облачных '+(kind==='clone'?'клонов':'проектов')+' для тарифа.',403);
 if((stats.bytes||0)-(existing?.bytes||0)+raw.length>plan.storage)fail('Облачное хранилище заполнено. Удали старые проекты.',413);
 const summary=JSON.stringify(kind==='project'?content.project:kind==='take'?{id:content.id,script:content.script,created:content.created,voices:content.voices,incomplete:content.incomplete}:{});if(summary.length>50000)fail('Описание проекта слишком большое.');
 const objectKey='files/'+user.id+'/'+id+'/'+crypto.randomUUID();await env.BUCKET.put(objectKey,raw,{httpMetadata:{contentType:'application/json'}});
 const saved=await env.DB.prepare("INSERT INTO cloud_files (id,user_id,kind,name,object_key,summary,bytes,updated) SELECT ?,?,?,?,?,?,?,? WHERE ((SELECT COUNT(*) FROM cloud_files WHERE user_id=? AND kind=?)<? OR EXISTS (SELECT 1 FROM cloud_files WHERE user_id=? AND id=?)) AND (SELECT COALESCE(SUM(bytes),0) FROM cloud_files WHERE user_id=?)-COALESCE((SELECT bytes FROM cloud_files WHERE user_id=? AND id=?),0)+?<=? ON CONFLICT(user_id,id) DO UPDATE SET name=excluded.name,object_key=excluded.object_key,summary=excluded.summary,bytes=excluded.bytes,updated=excluded.updated").bind(id,user.id,kind,name,objectKey,summary,raw.length,Date.now(),user.id,kind,max,user.id,id,user.id,user.id,id,raw.length,plan.storage).run();if(!saved.meta?.changes){await env.BUCKET.delete(objectKey);fail('Лимит облачного хранилища достигнут.',403);}if(existing?.object_key)await env.BUCKET.delete(existing.object_key);
 return json({ok:true});
}
