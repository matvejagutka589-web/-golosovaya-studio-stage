// Pure, portable client enquiry formatting. NO payment, server submission,
// database, authentication, or promises of a confirmed order.
export const SERVICES=Object.freeze({
 voice:'Только озвучка WAV',
 edit:'Монтаж из готовых материалов',
 full:'Озвучка и монтаж видео'
});
export const REQUEST_SCHEMA='golosovaya-quote-request-v1';
const clean=(input,max)=>String(input??'')
 .replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
function whole(value,min,max){
 const n=Number(value);
 if(!Number.isInteger(n)||n<min||n>max)throw Error('Недопустимая длительность или количество кадров.');
 return n;
}
export function normalizeOrderDraft(data={}){
 if(!data||typeof data!=='object')throw Error('Некорректная заявка.');
 const service=String(data.service||'');
 if(!Object.hasOwn(SERVICES,service))throw Error('Выбери тип услуги.');
 const title=clean(data.title,80);
 const brief=clean(data.brief,1200);
 const script=clean(data.script,2500);
 const contact=clean(data.contact,100);
 if(!title||title.length<3)throw Error('Укажи название заказа (от 3 символов).');
 if(!brief||brief.length<12)throw Error('Опиши задачу хотя бы в 12 символах.');
 if(!contact||contact.length<3)throw Error('Укажи, как с тобой связаться для согласования.');
 if(!/^[\p{L}\p{N}@._+\-:/ ]{3,100}$/u.test(contact))
  throw Error('В контакте недопустимые символы.');
 if(service!=='edit'&&!script)throw Error('Добавь текст озвучки.');
 if(String(data.script||'').replace(/\s+/g,' ').trim().length>2500)
  throw Error('Для первого этапа не больше 2500 символов озвучки.');
 if(String(data.brief||'').replace(/\s+/g,' ').trim().length>1200)
  throw Error('Сократи описание заказа до 1200 символов.');
 const video=service!=='voice';
 const durationSeconds=video?whole(data.durationSeconds,10,65):null;
 const sceneCount=video?whole(data.sceneCount,1,30):null;
 const voice=service!=='edit'?(data.voice==='dmitri'?'dmitri':'denis'):null;
 if(data.consent!==true)throw Error('Нужно подтвердить отправку заявки вручную.');
 return {
  service,title,brief,contact,script:service==='edit'?'':script,
  durationSeconds,sceneCount,voice,
  subtitles:video&&data.subtitles===true,
  music:video&&data.music===true
 };
}
export function buildClientRequest(raw,{id,createdAt}={}){
 const input=normalizeOrderDraft(raw);
 if(typeof id!=='string'||!/^req_[a-f0-9]{16,40}$/.test(id))
  throw Error('Не удалось создать безопасный идентификатор заявки.');
 if(typeof createdAt!=='string'||!Number.isFinite(Date.parse(createdAt)))
  throw Error('Неверная дата заявки.');
 return Object.freeze({
  schema:REQUEST_SCHEMA,
  id,
  createdAt:new Date(createdAt).toISOString(),
  status:'NOT_SUBMITTED',
  price:{state:'NOT_QUOTED',amount:null,currency:null},
  delivery:{state:'NOT_STARTED'},
  ...input
 });
}
export function formatRequestText(data){
 if(!data||data.schema!==REQUEST_SCHEMA||data.status!=='NOT_SUBMITTED')
  throw Error('Неизвестная заявка.');
 const voice={denis:'Денис',dmitri:'Дмитрий'}[data.voice]||'Не требуется';
 return [
  'ЗАПРОС НА РАСЧЁТ — ГОЛОСОВАЯ STUDIO',
  'Номер: '+data.id,
  'Услуга: '+SERVICES[data.service],
  'Проект: '+data.title,
  'Связаться: '+data.contact,
  'Задача: '+data.brief,
  ...(data.service!=='edit'?['Голос: '+voice,'Текст озвучки: '+data.script]:[]),
  ...(data.service!=='voice'?[
   'Ориентир длительности: '+data.durationSeconds+' сек.',
   'Количество кадров: '+data.sceneCount,
   'Субтитры: '+(data.subtitles?'да':'нет'),
   'Музыка: '+(data.music?'да':'нет')
  ]:[]),
  '',
  'Стоимость не рассчитана и оплата не подтверждена.',
  'Это черновик для ручной отправки, не зарегистрированный заказ.'
 ].join('\n');
}
export function requestFileName(request){
 if(!request||!/^req_[a-f0-9]{16,40}$/.test(request.id))
  throw Error('Некорректная заявка.');
 return 'golosovaya-'+request.id+'.json';
}
