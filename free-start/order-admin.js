// Browser owner UI for a KV-backed inbox, no storage of authentication token.
const $=id=>document.getElementById(id);
let token='',cursor=null,busy=false;
const status=msg=>{$('status').textContent=String(msg).slice(0,400);};
function clear(){
 token='';cursor=null;$('token').value='';$('items').replaceChildren();
 $('more').hidden=true;status('Доступ этой вкладки закрыт.');
}
async function callApi(method,payload=null,url='/api/order-admin'){
 if(!token)throw Error('Введи секрет администратора.');
 const res=await fetch(url,{
  method,credentials:'omit',cache:'no-store',
  headers:{
   Authorization:'Bearer '+token,
   ...(payload?{'Content-Type':'application/json'}:{})
  },
  ...(payload?{body:JSON.stringify(payload)}:{})
 });
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw Error(data.error||'Ошибка '+res.status);
 return data;
}
function node(tag,text){
 const elem=document.createElement(tag);
 elem.textContent=String(text??'');
 return elem;
}
function line(parent,text){parent.append(node('p',text));}
function actionButton(label,callback,kind='secondary'){
 const b=node('button',label);b.type='button';b.className=kind;
 b.addEventListener('click',callback);return b;
}
async function mutate(payload){
 if(busy)return;
 busy=true;status('Сохраняем изменение…');
 try{
  const value=await callApi('POST',payload);
  status(value.deleted?'Заявка удалена.':'Статус обновлён: '+value.status);
  await load(true);
 }catch(e){status('Ошибка: '+String(e?.message||e));}
 finally{busy=false;}
}
function card(order){
 const box=document.createElement('article');
 box.append(node('h2',order.title||'Без названия'));
 line(box,'№ '+order.id+' · '+new Date(order.createdAt).toLocaleString('ru-RU'));
 line(box,'Состояние: '+order.status+' · Оплата: не проверена');
 line(box,'Услуга: '+order.service+' · Контакт: '+order.contact);
 line(box,'Задача: '+order.brief);
 if(order.script)line(box,'Текст озвучки: '+order.script);
 if(order.durationSeconds)line(box,'Видео: '+order.durationSeconds+' сек. · '+order.sceneCount+' кадров');
 if(order.voice)line(box,'Голос: '+order.voice);
 line(box,'Срок автоматического удаления: '+new Date(order.expiresAt).toLocaleDateString('ru-RU'));
 const row=document.createElement('div');row.className='row';
 for(const [state,label] of [['REVIEWING','В работе'],['REPLIED','Ответили клиенту'],['CLOSED','Закрыть']]){
  row.append(actionButton(label,()=>mutate({id:order.id,status:state})));
 }
 row.append(actionButton('Удалить навсегда',()=>{
  if(confirm('Удалить заявку '+order.id+' и её данные из KV?'))mutate({id:order.id,action:'delete'});
 },'danger'));
 box.append(row);return box;
}
async function load(reset=false){
 if(busy&&reset)return;
 if(!token)return status('Введи секрет администратора.');
 $('load').disabled=true;$('more').disabled=true;
 try{
  const url='/api/order-admin'+(reset||!cursor?'':'?cursor='+encodeURIComponent(cursor));
  const data=await callApi('GET',null,url);
  if(reset)$('items').replaceChildren();
  for(const order of data.orders||[])$('items').append(card(order));
  cursor=data.cursor||null;$('more').hidden=!cursor;
  status('Заявки загружены. Отображено '+$('items').childElementCount+'.');
 }catch(e){
  status('Не удалось загрузить: '+String(e?.message||e).slice(0,200));
  if(reset)$('items').replaceChildren();
 }finally{$('load').disabled=false;$('more').disabled=false;}
}
$('load').addEventListener('click',()=>{
 token=$('token').value.trim();
 if(token.length<32)return status('Секрет должен содержать минимум 32 символа.');
 cursor=null;load(true);
});
$('clear').addEventListener('click',clear);
$('more').addEventListener('click',()=>load(false));
window.addEventListener('pagehide',clear);