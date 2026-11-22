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
 if(order.status==='PAID_STRIPE_CONFIRMED'||order.status==='STRIPE_TEST_CONFIRMED'){
  container.append(item('small',order.status==='STRIPE_TEST_CONFIRMED'?
   'Только Stripe TEST — реального поступления денег нет; GPU недоступен.':
   '✓ Подтверждено подписанным LIVE Stripe webhook; GPU-запуск всё ещё заблокирован.'));
  if(order.reviewAudit?.mode==='test'){
   container.append(item('p','ТЕСТОВАЯ оплата: бюджет GPU нельзя резервировать как для реального заказа.'));
  }else if(order.production?.status==='AWAITING_FUNDED_GPU_PROVIDER'){
   container.append(item('p','GPU-план: оценка '+(order.production.estimatedGpuCostCents/100).toFixed(2)+
    ' EUR, потолок '+(order.production.maxGpuCostCents/100).toFixed(2)+
    ' EUR. Ожидает внешний предоплаченный GPU. Расходы и задания не запускаются.'));
  }else if(order.reviewAudit?.mode==='live'){
   const estimate=document.createElement('input'),limit=document.createElement('input');
   for(const field of [estimate,limit]){
    field.type='number';field.step='.01';field.min='1';
    field.style.cssText='width:115px;max-width:100%;margin:7px;padding:7px;background:#102218;color:#efffe9;border:1px solid #56785e;border-radius:7px';
   }
   estimate.placeholder='Оценка GPU EUR';limit.placeholder='Максимум EUR';
   container.append(estimate,limit,button('Записать бюджет (без запуска)',async()=>{
    const a=Number(estimate.value),b=Number(limit.value);
    if(!Number.isFinite(a)||!Number.isFinite(b)||a<=0||b<=0||
     Math.abs(a*100-Math.round(a*100))>1e-6||
     Math.abs(b*100-Math.round(b*100))>1e-6){
     note('Введи обе суммы в евро с точностью до цента.');return;
    }
    if(!confirm('Записать предварительный бюджет GPU? ЭТО НЕ заказ видеокарты и НЕ расход средств. Даже после записи запуск останется выключен.'))return;
    try{
     await request('plan',{orderId:order.id,
      estimatedGpuCostCents:Math.round(a*100),
      maxGpuCostCents:Math.round(b*100),
      ownerConfirmation:'GPU_BUDGET_REVIEWED_NO_SPEND'});
     await refresh();
    }catch(error){note(error.message);}
   }));
  }
 }
 const queue=order.production?.queue;
 if(queue?.status==='WAITING_EXTERNAL_GPU'){
  container.append(item('p','GPU-очередь №'+queue.position+
   ' · ожидает внешнее оборудование. Лимит '+(queue.maxGpuCostCents/100).toFixed(2)+
   ' EUR. Расходы: 0. Автоматический запуск выключен.'));
  container.append(button('Скачать техническое задание JSON',async()=>{
   try{
    const ticket=await request('ticket',{orderId:order.id});
    if(ticket.gpuDispatchAuthorized!==false||ticket.executable!==false||
      ticket.orderId!==order.id)throw Error('Сервер вернул небезопасное задание.');
    const blob=new Blob([JSON.stringify(ticket,null,2)+'\n'],{type:'application/json'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='studio-work-'+order.id+'.json';
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),12000);
    note('JSON с техническим заданием сохранён. GPU не запущен и расходы не списаны.');
   }catch(error){note('Задание: '+error.message);}
  }));
  container.append(button('Отменить ожидание GPU',async()=>{
   const reason=prompt('Причина отмены ожидания (8+ символов). Это не возвращает деньги автоматически.');
   if(reason===null)return;
   if(!confirm('Отменить только запись ожидания? Деньги, выплаты, GPU и клиентские проекты это действие не затрагивает.'))return;
   try{await request('cancel-queue',{orderId:order.id,reason});await refresh();}
   catch(error){note(error.message);}
  }));
 }else if(queue?.status==='CANCELLED'){
  container.append(item('small','Ожидание внешнего GPU отменено. Перезапуск требует отдельной проверки.'));
 }else if(!queue&&order.status==='PAID_STRIPE_CONFIRMED'&&
  order.production?.status==='AWAITING_FUNDED_GPU_PROVIDER'){
  container.append(button('Добавить в очередь ожидания (без расходов)',async()=>{
   if(!confirm('Поставить заказ в очередь для ВНЕШНЕГО GPU? Никакая видеокарта сейчас не заказывается, вычисления не запускаются, списаний нет.'))return;
   try{
    const queued=await request('enqueue',{
     orderId:order.id,confirmation:'QUEUE_OFFLINE_ONLY_NO_GPU_SPEND'
    });
    if(queued.gpuDispatchAuthorized!==false)throw Error('GPU ошибочно разрешён.');
    await refresh();
   }catch(error){note(error.message);}
  }));
 }
 if(order.status==='PAYMENT_REVIEW_REQUIRED')
  container.append(item('p','⚠ Stripe сообщил о возврате/споре. Выдача MP4 и GPU-очередь заблокированы; требуется разбор у провайдера.'));
 if(order.status==='PAID_STRIPE_CONFIRMED'){
  if(order.delivery?.ready){
   container.append(item('p','✓ Финальный MP4 загружен ('+
    (order.delivery.bytes/1024/1024).toFixed(1)+' МБ). Клиент может скачать его в своём кабинете.'));
  }else{
   const select=document.createElement('input');
   select.type='file';select.accept='video/mp4,.mp4';
   select.style.cssText='display:block;max-width:100%;font-size:11px;margin:10px 0';
   const upload=button('Проверить и передать финальный MP4 клиенту',async()=>{
    const file=select.files?.[0];
    if(!file){note('Сначала выбери готовый MP4.');return;}
    if(file.size<4096||file.size>40*1024*1024){
     note('Требуется MP4 размером от 4 КБ до 40 МБ.');return;
    }
    if(!confirm('Ты проверил финальный ролик '+order.title+
      ' — озвучку, монтаж, права на материалы и соответствие заказу? После загрузки файл станет доступен этому клиенту, замена запрещена. GPU не запускается.'))return;
    upload.disabled=true;
    try{
     const code=getCode();if(!code){showCode();throw Error('Нет кода владельца.');}
     note('Проверяем финальный MP4 · '+order.id+'…');
     const url='/api/studio-orders/admin/delivery-upload?'+new URLSearchParams({orderId:order.id});
     const response=await fetch(url,{
      method:'POST',cache:'no-store',
      headers:{'X-Video-Access':code,'X-Studio-Delivery-Review':'OWNER_REVIEWED_FINAL_MP4',
       'Content-Type':'video/mp4'},
      body:file
     });
     const result=await response.json().catch(()=>({}));
     if(!response.ok)throw Error(result.error||'Ошибка загрузки: '+response.status);
     if(result.gpuDispatchAuthorized!==false)throw Error('Неожиданный ответ сервера.');
     note('✓ Готовый MP4 проверен и передан в личный кабинет клиента без запуска GPU.');
     await refresh();
    }catch(error){note('Загрузка MP4: '+String(error.message||error));}
    finally{upload.disabled=false;}
   });
   container.append(item('p','Результат можно передать вручную после монтажа: H.264, 720×1280, аудио, 20–60 FPS, до 40 МБ.'),select,upload);
  }
 }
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
   ' · очередь GPU: '+(info.queue?.waiting||0)+' (только ожидание). Stripe: '+
   (info.readiness?.environment||'disabled')+'. GPU не запускается.');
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
