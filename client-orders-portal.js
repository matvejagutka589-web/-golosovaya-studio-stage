// Client-only Studio orders. No access to owner staging code or project assets.
(function(){
'use strict';
const $=id=>document.getElementById(id);
let token='',loading=false,checkoutMode='disabled';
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
 if(order.status==='AWAITING_PAYMENT'&&quote?.checkoutAvailable){
  const pay=document.createElement('button');
  pay.type='button';
  pay.textContent=checkoutMode==='test'?'Открыть Stripe (ТЕСТ — без настоящих денег)':
    'Оплатить через Stripe Checkout';
  pay.addEventListener('click',async()=>{
   if(loading)return;
   if(!confirm(checkoutMode==='test'?'Открыть тестовую страницу оплаты Stripe? Реальные деньги не списываются.':
    'Перейти к безопасной оплате '+(quote.amountCents/100).toFixed(2)+' EUR через Stripe?'))return;
   loading=true;pay.disabled=true;
   try{
    const result=await api('checkout',{orderId:order.id});
    const url=new URL(result.url);
    if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')
     throw Error('Неверный домен платёжной страницы.');
    window.location.assign(url.href);
   }catch(error){note(error.message);loading=false;pay.disabled=false;}
  });
  box.append(pay,detail('Статус оплаты меняется только по подписанному уведомлению Stripe, не после возврата из браузера.'));
 }
 if(order.status==='AWAITING_PAYMENT'&&!quote?.checkoutAvailable&&!order.stripeCheckoutCreated){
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
 if(['QUOTE_REQUESTED','AWAITING_PAYMENT'].includes(order.status)&&!order.stripeCheckoutCreated){
  const cancel=document.createElement('button');cancel.className='secondary';cancel.type='button';cancel.textContent='Отменить заявку';
  cancel.addEventListener('click',async()=>{
   if(!confirm('Отменить эту заявку?'))return;
   try{await api('cancel',{orderId:order.id});await refresh();}catch(error){note(error.message);}
  });box.append(cancel);
 }
 const queue=order.production?.queue;
 if(queue?.status==='WAITING_EXTERNAL_GPU')
  box.append(detail('Подготовка: очередь №'+queue.position+
   '. Ожидается внешняя GPU. Срок пока неизвестен; запуск и списания не производятся.'));
 else if(queue?.status==='CANCELLED')
  box.append(detail('Ожидание GPU отменено владельцем; для дальнейших действий нужна отдельная договорённость.'));
 else if(order.status==='PAID_STRIPE_CONFIRMED')
  box.append(detail('Оплата подтверждена. Следующий этап — проверка бюджета и постановка владельцем в очередь.'));
 if(order.status==='PAYMENT_REVIEW_REQUIRED')
  box.append(detail('⚠ Платёж оспаривается или возвращается. Передача результата приостановлена.'));
 if(order.delivery?.ready&&order.status==='PAID_STRIPE_CONFIRMED'){
  const download=document.createElement('button');download.type='button';
  download.textContent='↓ Скачать мой готовый MP4';
  download.addEventListener('click',async()=>{
   download.disabled=true;
   try{
    const response=await fetch('/api/studio-orders/client/delivery?'+
     new URLSearchParams({orderId:order.id}),{
     cache:'no-store',headers:{Authorization:'Bearer '+token}
    });
    if(!response.ok){
     const info=await response.json().catch(()=>({}));
     throw Error(info.error||'Результат недоступен: '+response.status);
    }
    const file=await response.blob();
    if(file.type!=='video/mp4'||file.size<4096||file.size>40*1024*1024)
     throw Error('Сервер вернул некорректный MP4.');
    const url=URL.createObjectURL(file);
    const a=document.createElement('a');a.href=url;
    a.download='golosovaya-'+order.id+'.mp4';document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),15000);
    note('Скачивание готового ролика началось. Доступен только твой заказ.');
   }catch(error){note('Скачивание: '+String(error.message||error));}
   finally{download.disabled=false;}
  });box.append(download);
 }
 box.append(detail(order.note));
 return box;
}
async function refresh(){
 if(!token)return;const result=await api('list');
 $('customer-name').textContent='Мои заявки · '+result.client.label;
 checkoutMode=result.readiness?.environment||'disabled';
 const target=$('orders');target.replaceChildren();
 if(!result.orders.length)target.append(detail('Заявок пока нет.'));
 for(const order of result.orders)target.append(card(order));
 note('Заявок: '+result.orders.length+'. Stripe: '+
  (checkoutMode==='disabled'?'не подключён':checkoutMode==='test'?'только тест':'подключён')+
  '. GPU пока отключён.');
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
