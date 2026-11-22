// Client-only Studio orders. No access to owner staging code or project assets.
(function(){
'use strict';
const $=id=>document.getElementById(id);
let token='',loading=false;
const note=text=>{$('status').textContent=String(text).slice(0,300);};
const show=logged=>{
 $('signin').classList.toggle('hide',logged);
 $('workspace').classList.toggle('hide',!logged);
};
async function api(action,payload=null){
 const response=await fetch('/api/studio-orders/client/'+action,{
  method:payload===null?'GET':'POST',cache:'no-store',
  headers:{Authorization:'Bearer '+token,...(payload===null?{}:{'Content-Type':'application/json'})},
  ...(payload===null?{}:{body:JSON.stringify(payload)})
 });
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(result.error||'Ошибка сервера '+response.status);
 return result;
}
function detail(value){const p=document.createElement('p');p.textContent=String(value??'');return p;}
function card(order){
 const box=document.createElement('div');box.className='item';
 const strong=document.createElement('strong');strong.textContent=order.title;
 box.append(strong,detail(order.statusLabel||order.status));
 box.append(detail('Заявка '+order.id+' · '+order.durationSeconds+' сек. · '+order.sceneCount+' сцен'));
 const quote=order.quote;
 if(quote){
  box.append(detail('Стоимость: '+(quote.amountCents/100).toFixed(2)+' EUR · '+
   (quote.checkoutAvailable?'Оплата доступна':'Платёжной ссылки пока нет')));
 }
 if(order.status==='AWAITING_PAYMENT'){
  const form=document.createElement('form');
  const label=document.createElement('label');label.textContent='Номер внешнего платежа (только если действительно оплатили)';
  const input=document.createElement('input');input.required=true;input.minLength=6;input.maxLength=120;
  input.placeholder='Идентификатор внешней транзакции';
  const submit=document.createElement('button');submit.type='submit';submit.textContent='Сообщить об оплате — без автоматического подтверждения';
  form.append(label,input,submit);
  form.addEventListener('submit',async event=>{
   event.preventDefault();
   if(!confirm('Подтверждаешь, что платёж уже совершён вне этого сайта? Это только сообщение владельцу, а не подтверждение поступления средств.'))return;
   try{await api('claim',{orderId:order.id,reference:input.value});await refresh();}
   catch(error){note(error.message);}
  });box.append(form);
 }
 if(['QUOTE_REQUESTED','AWAITING_PAYMENT'].includes(order.status)){
  const cancel=document.createElement('button');cancel.className='secondary';cancel.type='button';cancel.textContent='Отменить заявку';
  cancel.addEventListener('click',async()=>{
   if(!confirm('Отменить эту заявку?'))return;
   try{await api('cancel',{orderId:order.id});await refresh();}catch(error){note(error.message);}
  });box.append(cancel);
 }
 box.append(detail(order.note));
 return box;
}
async function refresh(){
 if(!token)return;const result=await api('list');
 $('customer-name').textContent='Мои заявки · '+result.client.label;
 const target=$('orders');target.replaceChildren();
 if(!result.orders.length)target.append(detail('Заявок пока нет.'));
 for(const order of result.orders)target.append(card(order));
 note('Заявок: '+result.orders.length+'. Оплата и автоматический GPU сейчас отключены.');
 show(true);
}
async function login(){
 if(loading)return;
 const value=$('customer-key').value.trim();
 if(!/^[A-Za-z0-9_-]{43}$/.test(value)){note('Неверный формат клиентского ключа.');return;}
 loading=true;$('login').disabled=true;
 try{
  token=value;await refresh();sessionStorage.setItem('studio-client-token',token);$('customer-key').value='';
 }catch(error){token='';show(false);note(error.message);}
 finally{loading=false;$('login').disabled=false;}
}
function logout(){
 token='';sessionStorage.removeItem('studio-client-token');
 $('customer-key').value='';$('orders').replaceChildren();
 show(false);note('Выполнен выход из клиентского кабинета.');
}
$('login').addEventListener('click',login);
$('logout').addEventListener('click',logout);
$('refresh').addEventListener('click',()=>refresh().catch(error=>note(error.message)));
$('order-form').addEventListener('submit',async event=>{
 event.preventDefault();
 if(loading)return;loading=true;$('order-submit').disabled=true;
 try{
  await api('create',{title:$('order-title').value,brief:$('order-brief').value,
   durationSeconds:Number($('order-duration').value),sceneCount:Number($('order-scenes').value)});
  $('order-form').reset();await refresh();note('Заявка отправлена владельцу. Стоимость ещё не назначена.');
 }catch(error){note(error.message);}
 finally{loading=false;$('order-submit').disabled=false;}
});
const remembered=sessionStorage.getItem('studio-client-token');
if(remembered&&/^[A-Za-z0-9_-]{43}$/.test(remembered)){
 token=remembered;refresh().catch(error=>{logout();note(error.message);});
}
})();
