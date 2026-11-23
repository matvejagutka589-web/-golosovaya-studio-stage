// Optional BYO-GPU bridge: one-click offline Z-Image kit ZIP export, and
// human-reviewed import of outputs into EMPTY Studio scenes only.
// No remote GPU API calls, billing endpoint, API keys or automatic publishing.
(function(global){
'use strict';
const $=id=>document.getElementById(id);
let getModel=()=>({}),getCode=()=>'',flash=()=>{},askCode=()=>{},refreshAssets=async()=>{};
let busy=false,session=null,drafts=[],urls=[];
const note=text=>{const n=$('gpu-kit-status');if(n)n.textContent=String(text||'').slice(0,420);};
function same(){
 const m=getModel();
 return session&&m?.id===session.projectId&&Number(m.director)===session.conceptIndex;
}
function sync(){
 const review=$('gpu-kit-import-review'),discard=$('gpu-kit-import-discard'),exportBtn=$('gpu-kit-export');
 if(review)review.disabled=busy||!drafts.some(x=>x.accepted);
 if(discard)discard.disabled=busy||!drafts.length;
 if(exportBtn)exportBtn.disabled=busy;
}
function clear(){
 for(const url of urls)global.URL?.revokeObjectURL?.(url);
 urls=[];drafts=[];session=null;
 $('gpu-kit-gallery')?.replaceChildren?.();
 const picker=$('gpu-kit-import-files');if(picker)picker.value='';
 sync();
}
function compareManifest(received,expected){
 if(!received||received.schema!==expected.schema||received.model!==expected.model||
   received.projectId!==expected.projectId||received.conceptIndex!==expected.conceptIndex||
   received.width!==720||received.height!==1280||!Array.isArray(received.scenes)||
   received.scenes.length!==expected.scenes.length)
  throw Error('GPU-манифест принадлежит другой версии проекта или не соответствует формату Studio.');
 for(let i=0;i<expected.scenes.length;i++){
  const a=received.scenes[i],b=expected.scenes[i];
  if(!a||a.index!==b.index||a.file!==b.file||a.seed!==b.seed||a.prompt!==b.prompt)
   throw Error('Раскадровка или промпт сцены '+(i+1)+' изменились. Создай новый GPU-пакет.');
 }
 return true;
}
async function pngDimensions(file){
 if(file?.type!=='image/png'||!file.size||file.size<120||file.size>24*1024*1024)
  throw Error('Нужен PNG до 24 МБ: '+String(file?.name||''));
 const bytes=new Uint8Array(await file.slice(0,24).arrayBuffer());
 if(bytes.length<24||bytes[0]!==137||bytes[1]!==80||bytes[2]!==78||bytes[3]!==71||
   bytes[4]!==13||bytes[5]!==10||bytes[6]!==26||bytes[7]!==10||
   bytes[12]!==73||bytes[13]!==72||bytes[14]!==68||bytes[15]!==82)
  throw Error('Файл не является PNG: '+file.name);
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const width=view.getUint32(16,false),height=view.getUint32(20,false);
 if(width!==720||height!==1280)
  throw Error('Неверный размер '+file.name+': требуется ровно 720×1280.');
 return {width,height};
}
function draw(){
 const target=$('gpu-kit-gallery');if(!target)return;
 target.replaceChildren();
 for(const d of drafts){
  const card=document.createElement('div');
  card.style.cssText='padding:9px;border-radius:10px;border:1px solid #546952;background:#122318;display:flex;flex-direction:column;gap:7px';
  const name=document.createElement('strong');
  name.textContent='Сцена '+(d.index+1)+' · Z-Image AI-иллюстрация';
  const img=document.createElement('img');
  img.src=d.url;img.alt='Сгенерированная Z-Image иллюстрация сцены '+(d.index+1);
  img.style.cssText='width:100%;height:215px;object-fit:contain;border-radius:8px;background:#0c1711';
  const q=d.quality;
  if(q?.checked){
   const summary=document.createElement('small');
   summary.style.cssText='font-size:10px;line-height:1.6;color:'+(
    q.critical?'#ffb4a2':q.flags?.length?'#f1d49b':'#b5e7c8');
   summary.textContent=(q.critical?'✕ Технический брак · ':q.flags?.length?'△ Проверь · ':'✓ Кадр прошёл технический контроль · ')+
    (q.flags?.join('; ')||'контраст и уникальность кадров приемлемы');
   card.append(summary);
  }else if(q?.checked===false){
   const unverified=document.createElement('small');
   unverified.textContent='Техническая оценка недоступна на этом устройстве — проверь вручную';
   unverified.style.cssText='font-size:10px;color:#f1d49b';
   card.append(unverified);
  }
  const box=document.createElement('label');box.style.cssText='font-size:11px;display:flex;gap:7px;align-items:start';
  const chk=document.createElement('input');chk.type='checkbox';chk.checked=d.accepted;
  chk.disabled=Boolean(d.quality?.critical);
  chk.addEventListener('change',()=>{d.accepted=!d.quality?.critical&&chk.checked;sync();});
  const txt=document.createElement('span');txt.textContent=d.quality?.critical?
   'Кадр заблокирован: перегенерируй без однотонности и дублей':
   'Проверил сюжет, лица и анатомию. Использовать как AI-реконструкцию';
  box.append(chk,txt);card.append(name,img,box);target.append(card);
 }
 sync();
}
async function exportKit(){
 if(busy)return {ok:false,blocked:'busy'};
 const kit=global.__studioGpuKit;
 if(!kit){note('Модуль GPU-пакета не загружен.');return {ok:false,blocked:'missing-module'};}
 let m;
 try{m=kit.manifest(getModel());}
 catch(error){note('Подготовка: '+String(error?.message||error));return {ok:false,blocked:'storyboard'};}
 if(!confirm('Скачать один ZIP с '+m.scenes.length+' промптами и локальным GPU-скриптом Z-Image-Turbo? Studio НЕ запускает GPU и НЕ оплачивает вычисления. Для генерации нужна собственная или оплаченная клиентом видеокарта (~16 ГБ).'))return {ok:false,blocked:'declined'};
 busy=true;sync();
 try{
  const r=await fetch('/gpu-zimage-runner.py',{cache:'no-store'});
  if(!r.ok)throw Error('GPU-скрипт недоступен (HTTP '+r.status+').');
  const runner=await r.text();
  const output=kit.packageKit(getModel(),runner);
  if(output.manifest.projectId!==m.projectId||
    JSON.stringify(output.manifest.scenes)!==JSON.stringify(m.scenes))
   throw Error('Проект изменился во время экспорта. Архив не скачан.');
  const url=global.URL.createObjectURL(new Blob([output.bytes],{type:'application/zip'}));
  const a=document.createElement('a');a.href=url;a.download=output.filename;
  document.body.append(a);a.click();a.remove();
  // Android file picker may need a brief moment to start its save operation.
  setTimeout(()=>global.URL.revokeObjectURL(url),15000);
  note('✓ ZIP создан: '+m.scenes.length+' сцен. На Railway GPU не запускается. Запусти runner на своей GPU и верни полученные PNG сюда.');
  return {ok:true,scenes:m.scenes.length,bytes:output.bytes.length};
 }catch(error){note('GPU-пакет: '+String(error?.message||error));return {ok:false,blocked:'export-error'};}
 finally{busy=false;sync();}
}
async function review(){
 if(busy)return {prepared:0,blocked:'busy'};
 const kit=global.__studioGpuKit,files=Array.from($('gpu-kit-import-files')?.files||[]);
 clear();
 if(!kit||!files.length){note('Выбери GPU-манифест и готовые PNG-файлы.');return {prepared:0,blocked:'files'};}
 const manifestFiles=files.filter(f=>f.name==='studio-gpu-manifest.json');
 if(manifestFiles.length!==1){
  note('Для безопасного импорта выбери ровно один studio-gpu-manifest.json вместе с изображениями.');
  return {prepared:0,blocked:'manifest'};
 }
 busy=true;sync();
 try{
  if(manifestFiles[0].size>200000)throw Error('GPU-манифест слишком большой.');
  const received=JSON.parse(await manifestFiles[0].text());
  const expected=kit.manifest(getModel());
  compareManifest(received,expected);
  const picked=files.filter(f=>f.name!=='studio-gpu-manifest.json');
  if(!picked.length||picked.length>10)throw Error('Выбери от 1 до 10 PNG-файлов.');
  const known=new Set();
  const draftsNew=[];const prior=[];
  const qualityTool=global.__studioImageQuality;
  for(const f of picked){
   const matched=/^scene_(0[1-9]|10)\.png$/.exec(f.name);
   if(!matched)throw Error('Неизвестный файл '+f.name+'. Нужен scene_01.png и т.д.');
   const index=Number(matched[1])-1;
   if(index>=expected.scenes.length||known.has(index))throw Error('Неверная или повторная сцена '+f.name);
   known.add(index);
   await pngDimensions(f);
   let quality={checked:false,critical:false,flags:['Автоматическая проверка недоступна']};
   if(typeof qualityTool?.inspectBlob==='function'){
    quality=await qualityTool.inspectBlob(f,prior);
    if(quality.checked&&quality.fingerprint)prior.push({scene:index,fingerprint:quality.fingerprint});
   }
   draftsNew.push({index,file:f,accepted:!quality.critical,quality});
  }
  if(getModel().id!==expected.projectId||Number(getModel().director)!==expected.conceptIndex)
   throw Error('Проект изменился при проверке файлов.');
  session=expected;
  for(const item of draftsNew){
   item.url=global.URL.createObjectURL(item.file);
   urls.push(item.url);drafts.push(item);
  }
  drafts.sort((a,b)=>a.index-b.index);draw();
  const rejected=drafts.filter(x=>x.quality?.critical).length;
  note('GPU-кадры: '+drafts.length+'; технически забраковано: '+rejected+
    '. Бракованные, однотонные и почти повторяющиеся кадры нельзя импортировать; '+
    'остальные просмотри на ошибки лиц и рук. Загруженные фото/MP4 не будут перезаписаны.');
  return {prepared:drafts.length};
 }catch(error){clear();note('Проверка GPU-результатов: '+String(error?.message||error));return {prepared:0,blocked:'invalid'};}
 finally{busy=false;sync();}
}
async function assets(projectId){
 const response=await fetch('/api/video/render/assets?'+new URLSearchParams({projectId}),{
  headers:{'X-Video-Access':getCode()},cache:'no-store'
 });
 const body=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(body.error||'Не удалось проверить занятые сцены.');
 return body;
}
async function accept(){
 if(busy||!drafts.length||!same())return {uploaded:0,blocked:'no-valid-review'};
 if(!getCode()){askCode();return {uploaded:0,blocked:'access'};}
 const selected=drafts.filter(x=>x.accepted&&!x.quality?.critical);
 if(!selected.length)return {uploaded:0,blocked:'nothing-selected'};
 let actual;
 try{actual=global.__studioGpuKit.manifest(getModel());
  compareManifest(session,actual);
 }catch(error){note('Проект изменился: '+String(error?.message||error));return {uploaded:0,blocked:'storyboard-changed'};}
 if(!confirm('Загрузить '+selected.length+' выбранных AI-иллюстраций только в ПУСТЫЕ сцены Studio? Не выдавай их за архивные снимки. Публикация и платные GPU API не запускаются.'))return {uploaded:0,blocked:'declined'};
 busy=true;sync();let uploaded=0,skipped=0,error='';
 try{
  const existing=await assets(session.projectId),occupied=new Set(existing.clips||[]);
  for(const item of selected){
   if(!same()||JSON.stringify(global.__studioGpuKit.manifest(getModel()).scenes)!==
      JSON.stringify(session.scenes)){error='Проект изменился при загрузке.';break;}
   const key=session.conceptIndex+'-'+item.index;
   if(occupied.has(key)){skipped++;continue;}
   note('Загружаем AI-кадр '+(item.index+1)+' в свободную сцену…');
   const q=new URLSearchParams({projectId:session.projectId,kind:'clip',
    conceptIndex:String(session.conceptIndex),index:String(item.index),ifAbsent:'1'});
   const response=await fetch('/api/video/render/upload?'+q,{
    method:'POST',headers:{'X-Video-Access':getCode(),'Content-Type':'image/png'},
    body:item.file,cache:'no-store'
   });
   const result=await response.json().catch(()=>({}));
   if(response.status===409){skipped++;occupied.add(key);continue;}
   if(!response.ok){error=result.error||'HTTP '+response.status;break;}
   uploaded++;occupied.add(key);
  }
  if(uploaded){await refreshAssets();flash('Импортировано '+uploaded+' GPU-кадров без перезаписи.');}
  note('GPU-импорт: '+uploaded+' кадр(ов), пропущено '+skipped+
   (error?', остановлено: '+error:'.')+' Проверь результат перед монтажом.');
 }catch(ex){error=String(ex?.message||ex);note('GPU-импорт: '+error);}
 finally{busy=false;clear();}
 return {uploaded,skipped,error};
}
function init(options){
 getModel=options.getModel;getCode=options.getCode;flash=options.flash;
 askCode=options.askCode;refreshAssets=options.refreshAssets;
 $('gpu-kit-export')?.addEventListener('click',exportKit);
 $('gpu-kit-import-files')?.addEventListener('change',review);
 $('gpu-kit-import-review')?.addEventListener('click',accept);
 $('gpu-kit-import-discard')?.addEventListener('click',()=>{clear();note('Предпросмотр удалён. На сервер ничего не отправлено.');});
 sync();note('Экспортируй один ZIP для собственной GPU или импортируй готовые AI-кадры с манифестом.');
}
global.__studioGpuKitUI=Object.freeze({init,exportKit,review,accept,clear,compareManifest,pngDimensions});
})(window);
