// Owner-only invitation and manual reconciliation dashboard.
// Client tokens never grant staging code or access to owner project files.
(function(global){
'use strict';
const $=id=>document.getElementById(id);
let getCode=()=>'',showCode=()=>{},busy=false;
const note=text=>{const e=$('client-admin-status');if(e)e.textContent=String(text||'').slice(0,430);};
async function request(action,payload=null){
 const code=getCode();if(!code){showCode();throw Error('Сначала введи код владельца Studio.');}
 const response=await fetch('/api/studio-orders/admin/'+action,{
  method:payload===null?'GET':'POST',cache:'no-store',
  headers:{'X-Video-Access':code,...(payload===null?{}:{'Content-Type':'application/json'})},
  ...(payload===null?{}:{body:JSON.stringify(payload)})
 });
 const body=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(body.error||'HTTP '+response.status);
 return body;
}
const item=(tag,text)=>{const n=document.createElement(tag);n.textContent=String(text??'');return n;};
function button(text,callback){
 const b=document.createElement('button');
 b.type='button';b.className='ghost-btn';b.textContent=text;
 b.addEventListener('click',callback);
 return b;
}
function row(order){
 const container=document.createElement('article');
 container.style.cssText='padding:11px 0;border-top:1px solid #45604c;font-size:11px;line-height:1.65';
 container.append(item('strong',order.clientLabel+' · '+order.title));
 container.append(item('p',order.id+' · '+order.statusLabel+' · '+order.durationSeconds+' сек. / '+order.sceneCount+' сцен'));
 container.append(item('p',order.brief));
 if(order.quote)container.append(item('p','Предложение: '+(order.quote.amountCents/100).toFixed(2)+' EUR. '+
  (order.quote.checkoutAvailable?'Stripe Checkout доступен клиенту.':
   order.stripeCheckoutCreated?'Stripe-сессия уже создана; цена заблокирована.':
    'Платёжной ссылки пока нет.')));
 if(['QUOTE_REQUESTED','AWAITING_PAYMENT'].includes(order.status)&&!order.stripeCheckoutCreated){
  const quoteInput=document.createElement('input');
  quoteInput.type='number';quoteInput.min='1';quoteInput.max='10000';quoteInput.step='.01';
  quoteInput.value=order.quote?(order.quote.amountCents/100).toFixed(2):'';
  quoteInput.placeholder='Цена в EUR';
  quoteInput.style.cssText='width:120px;display:inline-block;margin:5px 7px 7px 0;padding:8px;background:#102218;color:#efffe9;border:1px solid #56785e;border-radius:7px';
  container.append(quoteInput,button('Назначить стоимость',async()=>{
   const entered=Number(quoteInput.value),cents=Math.round(entered*100);
   if(!Number.isFinite(entered)||Math.abs(entered*100-cents)>0.000001){note('Введите стоимость с точностью до цента.');return;}
   if(!confirm('Назначить цену '+entered.toFixed(2)+' EUR? Это НЕ выставляет счёт и НЕ принимает оплату.'))return;
   try{await request('quote',{orderId:order.id,amountCents:cents});await refresh();}
   catch(error){note(error.message);}
  }));
 }
 if(order.status==='PAYMENT_CLAIMED'){
  container.append(item('p','⚠ КЛИЕНТ СООБЩИЛ об оплате (НЕ проверено): '+order.paymentReference));
  const reference=document.createElement('input');
  reference.type='text';reference.maxLength=120;reference.placeholder='Ввести проверенный номер транзакции';
  reference.style.cssText='width:220px;max-width:100%;padding:8px;background:#102218;color:#efffe9;border:1px solid #56785e;border-radius:7px;margin-bottom:8px';
  container.append(reference,button('Подтвердить полученные средства вручную',async()=>{
   if(reference.value!==order.paymentReference){note('Номер не совпадает с заявлением клиента.');return;}
   if(!confirm('Сверил внешний банковский/платёжный аккаунт и ФАКТИЧЕСКИ видишь поступление '+(order.quote.amountCents/100).toFixed(2)+' EUR? Это НЕ автоматически проверенный платёж и не запустит GPU.'))return;
   try{await request('verify',{orderId:order.id,externalReference:reference.value,confirmation:'EXTERNAL_FUNDS_VERIFIED_MANUALLY'});await refresh();}
   catch(error){note(error.message);}
  }));
  const reason=document.createElement('input');
  reason.type='text';reason.maxLength=180;reason.placeholder='Причина отклонения (8+ символов)';
  reason.style.cssText='display:block;width:90%;max-width:400px;padding:8px;background:#102218;color:#efffe9;border:1px solid #56785e;border-radius:7px;margin:8px 0';
  container.append(reason,button('Отклонить заявление',async()=>{
   if(!confirm('Отклонить неподтверждённое заявление клиента?'))return;
   try{await request('reject',{orderId:order.id,reason:reason.value});await refresh();}
   catch(error){note(error.message);}
  }));
 }
 if(order.status==='PAID_REVIEWED')
  container.append(item('small','Отмечено только после ручной проверки владельцем. GPU-запуск не разрешён.'));
 if(order.status==='PAID_STRIPE_CONFIRMED')
  container.append(item('small','✓ Подтверждено подписанным Stripe webhook; GPU-запуск всё ещё заблокирован.'));
 return container;
}
async function refresh(){
 if(busy)return;
 busy=true;
 try{
  const info=await request('list');
  const customers=$('client-admin-customers'),orders=$('client-admin-orders');
  customers.replaceChildren();orders.replaceChildren();
  for(const c of info.clients){
   const r=document.createElement('div');
   r.style.cssText='padding:8px 0;border-top:1px solid #355340;font-size:11px';
   r.append(item('span',c.label+' · '+c.id+(c.enabled?' · действует':' · отозван')));
   if(c.enabled)r.append(button('Отозвать доступ',async()=>{
    if(!confirm('Отозвать индивидуальный ключ '+c.label+'? Клиент потеряет доступ к заявкам.'))return;
    try{await request('revoke',{clientId:c.id});await refresh();}catch(error){note(error.message);}
   }));
   customers.append(r);
  }
  for(const order of info.orders)orders.append(row(order));
  if(!info.clients.length)customers.append(item('small','Клиентских приглашений пока нет.'));
  if(!info.orders.length)orders.append(item('small','Заявок пока нет.'));
  note('Клиентов: '+info.clients.length+' · заявок: '+info.orders.length+
   '. Stripe: '+(info.readiness?.environment||'disabled')+'. GPU не запускается.');
 }catch(error){note('Клиентские заявки: '+error.message);}
 finally{busy=false;}
}
async function invite(){
 if(busy)return;
 const label=$('client-admin-label').value.trim();
 if(label.length<2){note('Укажи имя или название клиента от двух символов.');return;}
 if(!confirm('Выдать индивидуальный ключ для '+label+'? Он разрешает только просмотр и создание заявок в личном кабинете, не доступ к Studio.'))return;
 busy=true;
 try{
  const result=await request('invite',{label});
  $('client-admin-invite-token').value=result.token;
  $('client-admin-invite-token').hidden=false;
  $('client-admin-portal-link').hidden=false;
  note('Приглашение создано. Передай ключ клиенту в защищённом канале — он показан только сейчас.');
 }catch(error){note(error.message);}
 finally{busy=false;}
 await refresh();
}
function init({getAccess,askCode}={}){
 getCode=getAccess||getCode;showCode=askCode||showCode;
 $('client-admin-create')?.addEventListener('click',invite);
 $('client-admin-refresh')?.addEventListener('click',refresh);
 $('client-admin-copy')?.addEventListener('click',async()=>{
  const secret=$('client-admin-invite-token').value;
  if(!secret)return;
  try{await navigator.clipboard.writeText(secret);note('Ключ клиента скопирован. Не публикуй его в открытом доступе.');}
  catch(error){note('Не получилось скопировать: выдели и скопируй ключ вручную.');}
 });
 note('Приглашения и заявления об оплате. Платёжного шлюза и автоматического GPU пока нет.');
}
global.__studioClientAdmin=Object.freeze({init,refresh,invite});
})(window);
