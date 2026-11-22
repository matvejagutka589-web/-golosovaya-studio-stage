import {buildClientRequest,formatRequestText,requestFileName}
 from './order-request.mjs';

const $=id=>document.getElementById(id);
const form=$('request-form'),service=$('service'),result=$('result'),message=$('request-preview');
let request=null,linkUrl=null,text='',serverReady=false,submitting=false,receipt=null;
const status=value=>{$('request-status').textContent=String(value||'').slice(0,450);};
function release(){
 if(linkUrl){URL.revokeObjectURL(linkUrl);linkUrl=null;}
 $('download-request').removeAttribute('href');
 request=null;text='';receipt=null;result.hidden=true;
 $('storage-consent').checked=false;$('storage-consent').disabled=false;
 $('submit-server').disabled=false;$('server-status').textContent='';
}
function updateFields(){
 const video=service.value!=='voice';
 $('video-block').hidden=!video;
 $('script-block').hidden=service.value==='edit';
}
form.addEventListener('input',()=>{release();status('Черновик изменён. Подготовь заявку ещё раз перед отправкой.');});
form.addEventListener('change',()=>{release();updateFields();});
updateFields();
function randomId(){
 const bytes=new Uint8Array(12);
 if(!globalThis.crypto?.getRandomValues)
  throw Error('Нужен защищённый браузер для создания номера заявки.');
 crypto.getRandomValues(bytes);
 return 'req_'+Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
}
function formData(){
 return {
  service:service.value,title:$('title').value,contact:$('contact').value,
  brief:$('brief').value,script:$('script').value,voice:$('voice-choice').value,
  durationSeconds:$('duration').value,sceneCount:$('scenes').value,
  subtitles:$('subtitles').checked,music:$('music').checked,
  consent:$('consent').checked
 };
}
form.addEventListener('submit',event=>{
 event.preventDefault();
 release();
 try{
  request=buildClientRequest(formData(),{id:randomId(),createdAt:new Date().toISOString()});
  text=formatRequestText(request);
  message.value=text;
  linkUrl=URL.createObjectURL(new Blob([JSON.stringify(request,null,2)+'\n'],{type:'application/json'}));
  $('download-request').href=linkUrl;
  $('download-request').download=requestFileName(request);
  result.hidden=false;
  status('Заявка сформирована в браузере. Она НЕ отправлена и НЕ оплачена. Выбери приложение для отправки либо скопируй сообщение.');
  result.scrollIntoView({behavior:'smooth',block:'start'});
 }catch(error){status('Проверь заявку: '+String(error?.message||error).slice(0,220));}
});
$('share').addEventListener('click',async()=>{
 if(!request)return;
 if(!navigator.share){
  status('На этом устройстве нет меню «Поделиться». Используй «Скопировать сообщение» или «Скачать JSON».');
  return;
 }
 try{
  await navigator.share({title:'Запрос на расчёт — Голосовая Studio',text});
  status('Открыто меню отправки. Получение заявки исполнителем НЕ подтверждено.');
 }catch(e){
  status(e?.name==='AbortError'?'Отправка отменена. Черновик сохранён на странице.':
   'Не удалось поделиться: '+String(e?.message||e).slice(0,160)+'. Скопируй заявку вручную.');
 }
});
$('copy').addEventListener('click',async()=>{
 if(!request)return;
 try{
  if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
  else{
   message.focus();message.select();
   if(!document.execCommand('copy'))throw Error('Нет разрешения на копирование');
  }
  status('Текст скопирован. Теперь вставь и ОТПРАВЬ его исполнителю в выбранном приложении.');
 }catch(e){status('Не удалось скопировать автоматически. Выдели текст заявки и скопируй вручную.');}
});

async function detectIntake(){
 try{
  const res=await fetch('/api/orders',{method:'GET',cache:'no-store',credentials:'omit'});
  const data=await res.json().catch(()=>({}));
  serverReady=res.ok&&data.enabled===true;
 }catch{serverReady=false;}
 $('server-panel').hidden=!serverReady;
 if(!serverReady)status('Заявка подготовится локально. Прямой приём ещё не настроен — используй ручную отправку.');
}
detectIntake();
$('submit-server').addEventListener('click',async()=>{
 if(!request||submitting||receipt)return;
 if(!serverReady)return status('Приём заявок сейчас не подключён. Отправь сообщение вручную.');
 if(!$('storage-consent').checked){
  $('server-status').textContent='Для серверного приёма нужно отдельное согласие на хранение данных.';
  return;
 }
 submitting=true;$('submit-server').disabled=true;
 $('server-status').textContent='Отправляем заявку на сервер…';
 try{
  const payload={...formData(),storageConsent:true,website:$('website').value};
  const res=await fetch('/api/orders',{
   method:'POST',cache:'no-store',credentials:'omit',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
  });
  const data=await res.json().catch(()=>({}));
  if(!res.ok||data.accepted!==true||!/^ord_[a-f0-9]{24}$/.test(data.id||''))
   throw Error(data.error||'Сервер не подтвердил сохранение.');
  receipt=data;
  $('storage-consent').disabled=true;
  $('server-status').textContent='Заявка принята сервером: '+data.id+
   '. Сохрани номер. Оплата не подтверждена; срок выполнения согласуется отдельно.';
  status('Заявка № '+data.id+' сохранена на сервере. Можно дополнительно скопировать её текст.');
  // The draft's original status NOT_SUBMITTED is no longer shown as the receipt.
  text='ЗАЯВКА ПРИНЯТА НА СЕРВЕРЕ STUDIO\nНомер: '+data.id+
   '\nСтатус: ожидает рассмотрения\n'+formatRequestText(request)
    .replace('Это черновик для ручной отправки, не зарегистрированный заказ.',
      'Копия ранее подготовленного запроса.');
  message.value=text;
  if(linkUrl)URL.revokeObjectURL(linkUrl);
  const saved={...request,status:'RECEIVED',serverReceipt:data};
  linkUrl=URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)+'\n'],{type:'application/json'}));
  $('download-request').href=linkUrl;
  $('download-request').download='golosovaya-'+data.id+'.json';
 }catch(e){
  $('server-status').textContent='Сервер не подтвердил приём: '+String(e?.message||e).slice(0,200)+
   '. Не отправляй повторно без проверки — возможен дубликат. Можешь отправить сообщение вручную.';
  $('submit-server').disabled=false;
 }finally{submitting=false;}
});

window.addEventListener('pagehide',()=>{if(linkUrl)URL.revokeObjectURL(linkUrl);});
