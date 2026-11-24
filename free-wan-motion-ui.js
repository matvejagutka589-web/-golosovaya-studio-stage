// Genuine AI image-to-video workflow. The browser bundles only self-hosted
// ComfyUI tasks. GPUs DO NOT run on Railway; no paid cloud/API is called.
(function(global){
'use strict';
const $=id=>document.getElementById(id);
let getModel=()=>({}),getCode=()=>'',flash=()=>{},askCode=()=>{},refresh=async()=>{};
let batchPending=null,batchUrls=[];
let busy=false,assets={clips:[],clipFormats:{}},pending=null,previewUrl=null,session=null;
const note=message=>{const node=$('wan-status');if(node)node.textContent=String(message||'').slice(0,440);};
function modelKey(index){const m=getModel();return m.director+'-'+index;}
const sceneList=()=>getModel().concepts?.[getModel().director]?.scenes||[];
const query=(m,index)=>new URLSearchParams({projectId:m.id,conceptIndex:m.director,sceneIndex:index});
function release(){
 if(previewUrl)global.URL.revokeObjectURL(previewUrl);
 previewUrl=null;pending=null;session=null;
 const video=$('wan-preview');
 if(video){video.hidden=true;video.removeAttribute('src');video.load();}
 const input=$('wan-import-file');if(input)input.value='';
 if($('wan-confirm-reconstruction'))$('wan-confirm-reconstruction').checked=false;
}
async function sync(){
 if(!getModel().id||!getCode())return;
 const select=$('wan-scene');
 if(!select)return;
 const previous=select.value,plan=sceneList();
 select.replaceChildren();
 for(let i=0;i<plan.length;i++){
  const option=document.createElement('option');option.value=String(i);option.textContent='Сцена '+(i+1);select.append(option);
 }
 select.value=/^\d+$/.test(previous)&&Number(previous)<plan.length?previous:'0';
 try{
  const resp=await fetch('/api/video/render/assets?'+new URLSearchParams({projectId:getModel().id}),{
   headers:{'X-Video-Access':getCode()},cache:'no-store'});
  if(resp.ok)assets=await resp.json();
 }catch{/* preserve last verified local status */}
 const index=Number(select.value),key=modelKey(index),format=assets.clipFormats?.[key];
 const isGenerated=assets.originalArtScenes?.includes(key)||assets.illustrationScenes?.includes(key);
 const hasWan=assets.wanMotionScenes?.includes(key);
 const hasArchive=Boolean(assets.clipSources?.[key]);
 const hasStill=['jpg','png'].includes(format);
 if($('wan-batch'))$('wan-batch').disabled=busy||!batchEligible(getModel(),assets).length;
 if($('wan-proof-source'))$('wan-proof-source').disabled=busy||!hasStill||hasArchive||(!isGenerated&&!$('wan-own-ai')?.checked);
 if($('wan-proof-prompt'))$('wan-proof-prompt').disabled=busy||!hasStill||hasArchive||(!isGenerated&&!$('wan-own-ai')?.checked);
 $('wan-export').disabled=busy||!hasStill||hasArchive||(!isGenerated&&!$('wan-own-ai')?.checked);
 $('wan-import-file').disabled=busy||!hasStill||hasArchive||(!isGenerated&&!$('wan-own-ai')?.checked);
 $('wan-revert').disabled=busy||!hasWan;
 if($('wan-play'))$('wan-play').disabled=busy||!hasWan;
 if($('wan-inspect'))$('wan-inspect').disabled=busy||!hasWan;
 $('wan-import').disabled=busy||!pending||!$('wan-confirm-reconstruction')?.checked;
 const hint=$('wan-source-hint');
 if(hint)hint.textContent=hasWan?'Эта сцена уже анимирована настоящей AI-моделью; оригинал можно восстановить.':
  hasArchive?'Архивная хроника/фотография защищена. AI-реконструкцию нельзя выдавать за документальные кадры.':
  isGenerated?'Подходит: сцена создана как AI/авторская иллюстрация.':
  hasStill?'Загруженный JPG/PNG: отметь, что это твоя собственная AI-иллюстрация.':
  'Сначала создай или добавь изображение JPG/PNG в эту сцену.';
}
async function sourceHash(blob){
 if(!global.crypto?.subtle)throw Error('Для проверки исходников необходим безопасный HTTPS');
 const digest=await global.crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
 return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
}
async function jpgBytes(blob){
 if(blob.size<=1_850_000)return {bytes:new Uint8Array(await blob.arrayBuffer()),
  format:blob.type==='image/png'?'png':'jpg'};
 if(typeof createImageBitmap!=='function')throw Error('Кадр больше 2 МБ. На этом устройстве недоступна локальная оптимизация.');
 const bmp=await createImageBitmap(blob);
 try{
  const canvas=document.createElement('canvas');canvas.width=720;canvas.height=1280;
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.fillStyle='#101821';ctx.fillRect(0,0,720,1280);
  const scale=Math.min(720/bmp.width,1280/bmp.height);
  ctx.drawImage(bmp,(720-bmp.width*scale)/2,(1280-bmp.height*scale)/2,
   bmp.width*scale,bmp.height*scale);
  const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.9));
  if(!jpeg||jpeg.size>1_850_000)throw Error('Не удалось сохранить кадр до 2 МБ без потери качества');
  return {bytes:new Uint8Array(await jpeg.arrayBuffer()),format:'jpg'};
 }finally{bmp.close?.();}
}
async function proofSource(){
 if(busy||!getCode())return;
 const model=getModel(),index=Number($('wan-scene').value),code=getCode();
 await sync();const key=model.director+'-'+index;
 if(!['jpg','png'].includes(assets.clipFormats?.[key])||assets.clipSources?.[key]||
  (!assets.originalArtScenes?.includes(key)&&!assets.illustrationScenes?.includes(key)&&!$('wan-own-ai')?.checked))return note('Требуется собственная иллюстрация.');
 busy=true;
 try{
  const r=await fetch('/api/video/render/parallax-source?'+query(model,index),{headers:{'X-Video-Access':code},cache:'no-store'});
  if(!r.ok)throw Error('Исходник недоступен');
  if(model.id!==getModel().id||Number(model.director)!==Number(getModel().director))throw Error('Проект изменился');
  const frame=await jpgBytes(await r.blob()),url=global.URL.createObjectURL(new Blob([frame.bytes],{type:frame.format==='png'?'image/png':'image/jpeg'}));
  const a=document.createElement('a');a.href=url;a.download='scene-'+(index+1)+'.'+frame.format;document.body.append(a);a.click();a.remove();
  setTimeout(()=>global.URL.revokeObjectURL(url),15000);
  note('Исходник скачан. Внешний сервис получит его только если ты сам загрузишь изображение туда.');
 }catch(e){note(String(e.message||e))}
 finally{busy=false;await sync()}
}
async function proofPrompt(){
 const m=getModel(),i=Number($('wan-scene').value),scene=m.concepts?.[m.director]?.scenes?.[i];
 if(!scene)return;
 const prompt=global.__studioWanMotionKit.makePrompt(scene,m.topic);
 if($('wan-proof-text')){$('wan-proof-text').value=prompt;$('wan-proof-text').hidden=false;}
 try{await global.navigator.clipboard.writeText(prompt);note('Промпт скопирован.')}
 catch{note('Промпт доступен в текстовом поле.')}
}
async function exportKit(){
 if(busy)return {ok:false,reason:'busy'};
 const model=getModel(),index=Number($('wan-scene')?.value),key=modelKey(index);
 if(!getCode()){askCode();return {ok:false,reason:'auth'};}
 await sync();
 const generated=assets.originalArtScenes?.includes(key)||assets.illustrationScenes?.includes(key);
 if(!['jpg','png'].includes(assets.clipFormats?.[key])||
    assets.clipSources?.[key]||(!generated&&!$('wan-own-ai')?.checked))
  return note('Для Wan нужна собственная AI/авторская иллюстрация, не подлинный исторический кадр');
 if(!confirm('Экспортировать кадр и готовый Wan2.2 image-to-video workflow? Это НАСТОЯЩАЯ видеогенерация, но модель потребует внешнюю CUDA GPU. Studio и Railway ничего не оплачивают.'))
  return {ok:false,reason:'declined'};
 busy=true;$('wan-export').disabled=true;note('Сохраняем первый кадр и сценарий настоящей AI анимации…');
 try{
  const q=query(model,index);
  const response=await fetch('/api/video/render/parallax-source?'+q,{headers:{'X-Video-Access':getCode()},cache:'no-store'});
  if(!response.ok)throw Error('Исходный JPG/PNG недоступен: '+response.status);
  const frame=await jpgBytes(await response.blob());
  const runnerRes=await fetch('/gpu-wan-runner.py',{cache:'no-store'});
  if(!runnerRes.ok)throw Error('Скрипт локального Wan не развернут');
  const runner=await runnerRes.text();
  if(model.id!==getModel().id||Number(model.director)!==Number(getModel().director))
   throw Error('Проект изменился во время экспорта');
  const kit=await global.__studioWanMotionKit.pack(model,index,frame.bytes,frame.format,runner);
  const objectUrl=global.URL.createObjectURL(new Blob([kit.bytes],{type:'application/zip'}));
  const a=document.createElement('a');a.href=objectUrl;a.download=kit.filename;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>global.URL.revokeObjectURL(objectUrl),15000);
  note('✓ Wan-пакет для сцены '+(index+1)+' собран. Для настоящего движения запусти скрипт на локальной GPU с ComfyUI; затем верни анимированный MP4 сюда. GPU на Railway НЕ запускается.');
  return {ok:true,bytes:kit.bytes.length,scene:index+1};
 }catch(error){note('Wan export: '+String(error?.message||error).slice(0,280));return {ok:false,reason:'error'};}
 finally{busy=false;await sync();}
}
function batchEligible(model,assetList){
 return (model.concepts?.[model.director]?.scenes||[]).map((_,i)=>i).filter(i=>{
  const key=model.director+'-'+i;
  return ['jpg','png'].includes(assetList.clipFormats?.[key])&&!assetList.clipSources?.[key]&&
   (assetList.originalArtScenes?.includes(key)||assetList.illustrationScenes?.includes(key));
 });
}
async function exportBatch(){
 if(busy)return;
 if(!getCode()){askCode();return}
 const model=getModel(),code=getCode();
 await sync();
 const indices=batchEligible(model,assets);
 if(!indices.length)return note('Нет подходящих авторских JPG/PNG сцен для пакета.');
 if(!confirm('Подготовить '+indices.length+' сцен для локальной GPU? Платные API не используются. Запуск генерации отдельно, только при наличии GPU.'))return;
 busy=true;await sync();
 try{
  const response=await fetch('/gpu-wan-runner.py',{cache:'no-store'});
  if(!response.ok)throw Error('Скрипт Wan недоступен');
  const runner=await response.text(),entries=[];
  for(const index of indices){
   if(model.id!==getModel().id||Number(model.director)!==Number(getModel().director)||code!==getCode())throw Error('Проект изменился');
   note('Подготовка сцены '+(entries.length+1)+' из '+indices.length);
   const r=await fetch('/api/video/render/parallax-source?'+query(model,index),{headers:{'X-Video-Access':code},cache:'no-store'});
   if(!r.ok)throw Error('Исходник сцены '+(index+1)+' недоступен');
   const original=await r.blob();
   entries.push({index,sourceHash:await sourceHash(original),...await jpgBytes(original)});
  }
  const kit=global.__studioWanMotionKit.packBatch(model,entries,runner);
  const url=global.URL.createObjectURL(new Blob([kit.bytes],{type:'application/zip'}));
  const a=document.createElement('a');a.href=url;a.download=kit.filename;document.body.append(a);a.click();a.remove();
  setTimeout(()=>global.URL.revokeObjectURL(url),15000);
  note('Пакет '+entries.length+' сцен готов. Распакуй и запусти python gpu-wan-runner.py --dry-run для проверки, затем без флага на локальной GPU. Импорт MP4 после просмотра.');
 }catch(e){note('Пакет Wan: '+String(e.message||e).slice(0,260))}
 finally{busy=false;await sync()}
}
function releaseBatch(){
 for(const url of batchUrls)global.URL.revokeObjectURL(url);
 batchUrls=[];batchPending=null;
 $('wan-batch-preview')?.replaceChildren();
 if($('wan-batch-accept'))$('wan-batch-accept').disabled=true;
}
async function previewBatch(){
 if(busy)return;
 const file=$('wan-batch-file')?.files?.[0];releaseBatch();if(!file)return;
 if(!getCode()){askCode();return}
 if(file.size>128*1024*1024)return note('Архив превышает 128 МБ');
 busy=true;
 try{
  const model=getModel(),code=getCode(),id=model.id,concept=Number(model.director);
  const entries=global.__studioWanMotionKit.readResults(new Uint8Array(await file.arrayBuffer()),model);
  await sync();
  if(id!==getModel().id||concept!==Number(getModel().director)||code!==getCode())throw Error('Проект изменился');
  const eligible=batchEligible(model,assets),list=$('wan-batch-preview');
  for(const entry of entries){
   if(!eligible.includes(entry.index))continue;
   const card=document.createElement('div'),label=document.createElement('label'),check=document.createElement('input');
   const video=document.createElement('video'),blob=new Blob([entry.bytes],{type:'video/mp4'}),url=global.URL.createObjectURL(blob);
   batchUrls.push(url);video.src=url;video.controls=true;video.playsInline=true;video.preload='metadata';video.style.cssText='width:100%;max-width:180px;display:block;margin:8px 0';
   check.type='checkbox';label.append(check,document.createTextNode(' Сцена '+(entry.index+1)+' — просмотрена, AI-реконструкция'));
   card.append(video,label);list.append(card);entry.blob=blob;entry.check=check;
   check.addEventListener('change',()=>{$('wan-batch-accept').disabled=busy||!entries.some(e=>e.check?.checked)});
  }
  batchPending={id,concept,code,entries:entries.filter(e=>e.check)};
  if(!batchPending.entries.length)throw Error('Нет сцен, которые можно безопасно заменить');
  note('Просмотри '+batchPending.entries.length+' видео и отметь подходящие. Архивные и уже заменённые сцены пропущены.');
 }catch(e){releaseBatch();note('Импорт архива: '+String(e.message||e).slice(0,260))}
 finally{busy=false;await sync()}
}
async function acceptBatch(){
 if(busy||!batchPending)return;
 const job=batchPending,model=getModel();
 const same=()=>job.id===getModel().id&&job.concept===Number(getModel().director)&&job.code===getCode();
 if(!same())return note('Проект изменился; заново открой архив.');
 const selected=job.entries.filter(e=>e.check.checked);
 if(!selected.length||!confirm('Заменить '+selected.length+' просмотренных сцен? Исходники сохранятся.'))return;
 busy=true;$('wan-batch-accept').disabled=true;
 const report=[];
 try{
  for(const entry of selected){
   if(!same())throw Error('Проект изменился. Остальные сцены не загружены.');
   await sync();if(!same())throw Error('Проект изменился');
   if(!batchEligible(model,assets).includes(entry.index)){report.push('Сцена '+(entry.index+1)+': пропущена');continue}
   try{
    const q=query(model,entry.index),headers={'X-Video-Access':job.code};
    const original=await fetch('/api/video/render/parallax-source?'+q,{headers,cache:'no-store'});
    if(!original.ok||await sourceHash(await original.blob())!==entry.sourceHash)throw Error('Исходное изображение изменилось');
    if(!same())throw Error('Проект изменился');
    q.set('approved','1');q.set('reconstruction','1');q.set('sourceHash',entry.sourceHash);
    const result=await fetch('/api/video/render/wan-import?'+q,{method:'POST',headers:{...headers,'Content-Type':'video/mp4'},body:entry.blob,cache:'no-store'});
    const data=await result.json().catch(()=>({}));
    if(!result.ok)throw Error(data.error||'HTTP '+result.status);
    report.push('Сцена '+(entry.index+1)+': принята'+(data.quality?.warnings?.length?' с замечаниями':''));
    entry.check.checked=false;entry.check.disabled=true;
   }catch(e){report.push('Сцена '+(entry.index+1)+': '+String(e.message||e).slice(0,120))}
   note('Обработано '+report.length+' из '+selected.length);
  }
 }catch(e){report.push(String(e.message||e))}
 finally{
  busy=false;
  if(same()){await refresh();await sync()}
  $('wan-batch-report').textContent=report.join('\n');
  $('wan-batch-accept').disabled=!same()||!job.entries.some(e=>e.check.checked&&!e.check.disabled);
  note('Импорт завершён. Принятые сцены доступны в обычном монтаже Studio.');
 }
}
async function preview(){
 if(busy)return;
 const file=$('wan-import-file')?.files?.[0];
 release();
 if(!file)return;
 const model=getModel(),index=Number($('wan-scene').value);
 if(!/\.mp4$/i.test(file.name)||file.size<5000||file.size>24*1024*1024)
  return note('Требуется MP4 до 24 МБ с реальной нейросетевой анимацией');
 const key=modelKey(index);
 await sync();
 if(!['jpg','png'].includes(assets.clipFormats?.[key]))
  return note('В сцене нет оригинального JPG/PNG; сначала верни исходник.');
 if(assets.clipSources?.[key])return note('Подлинный архив нельзя автоматически превращать в фальшивую кинохронику.');
 previewUrl=global.URL.createObjectURL(file);
 const video=$('wan-preview');video.src=previewUrl;video.hidden=false;
 pending=file;session={id:model.id,concept:Number(model.director),index,source:assets.clipFormats?.[key]};
 note('Просмотри видео: движение должно происходить ВНУТРИ сцены. Проверь лица, руки, исторические детали, артефакты и соответствие первому кадру.');
 await sync();
}
async function accept(){
 if(busy||!pending||!session||!$('wan-confirm-reconstruction')?.checked)return {ok:false};
 if(!getCode()){askCode();return {ok:false};}
 const m=getModel(),{index}=session;
 if(m.id!==session.id||Number(m.director)!==session.concept||Number($('wan-scene').value)!==index)
  return note('Проект или сцена изменились. Подготовь новый MP4.');
 await sync();
 if(assets.clipFormats?.[modelKey(index)]!==session.source)
  return note('Исходный кадр сцены изменился. Импорт остановлен без перезаписи.');
 if(!confirm('Заменить JPG/PNG в сцене '+(index+1)+' просмотренным AI-видео? Оригинал сохранится для отката. Это реконструкция, не подлинная хроника.'))
  return {ok:false,reason:'declined'};
 busy=true;note('Проверяем реальный MP4, его кодек, длительность и разрешение перед импортом…');
 try{
  const q=query(m,index);q.set('approved','1');q.set('reconstruction','1');
  if($('wan-own-ai')?.checked)q.set('ownAiImage','1');
  if($('wan-normalize-external')?.checked)q.set('normalizeExternal','1');
  const resp=await fetch('/api/video/render/wan-import?'+q,{
   method:'POST',headers:{'X-Video-Access':getCode(),'Content-Type':'video/mp4'},
   body:pending,cache:'no-store'});
  const result=await resp.json().catch(()=>({}));
  if(!resp.ok)throw Error(result.error||'Неверный MP4: '+resp.status);
  release();await refresh();await sync();
  const warnings=result.quality?.warnings||[];
  note((warnings.length?'⚠ Анимация импортирована, но ИМЕЕТ ЗАМЕЧАНИЯ: ':'✓ Анимированный MP4 принят: ')+
   'сцена '+(index+1)+' ('+result.duration.toFixed(2)+' сек). '+
   (warnings.length?warnings.join('; '):'Обнаружено реальное движение; оригинал сохранён. Проверь лица и объекты вручную.'));
  const report=$('wan-quality-report');
  if(report)report.textContent='Контроль движения: '+(result.quality?.status||'НЕИЗВЕСТНО')+
   '. '+(warnings.length?warnings.join('; '):'Серьёзных временных дефектов не обнаружено; эстетика не подтверждена.');
  flash('AI-анимация добавлена в монтаж, исходник можно восстановить');
  return {ok:true,scene:index+1};
 }catch(error){note('Wan-import: '+String(error.message||error).slice(0,280));return {ok:false,reason:'failed'};}
 finally{busy=false;await sync();}
}
async function inspect(){
 if(busy||!getCode())return;
 const m=getModel(),index=Number($('wan-scene')?.value);
 const response=await fetch('/api/video/render/wan-quality?'+query(m,index),{
  headers:{'X-Video-Access':getCode()},cache:'no-store'});
 const data=await response.json().catch(()=>({}));
 const quality=data.motionQuality||{},warnings=quality.warnings||[];
 if(!response.ok)return note(String(data.error||'Отчёт недоступен').slice(0,200));
 const label='Контроль анимации: '+(quality.status||'UNKNOWN')+
  ' · '+(quality.samples||0)+' кадров проверки · движущийся пиксельный охват '+
  Math.round((quality.activePixelFractionP90||0)*100)+'% · вероятный глобальный зум/сдвиг: '+
  Math.round((quality.cameraOnlyLikelihood||0)*100)+'%. '+
  (warnings.length?warnings.join('; '):'Обнаружено движение, но лица и физику нужно проверить вручную.');
 if($('wan-quality-report'))$('wan-quality-report').textContent=label;
 note('Отчёт по сцене '+(index+1)+' прочитан. Автопроверка не подтверждает эстетическое качество.');
 return data;
}
async function play(){
 if(busy||!getCode())return;
 const m=getModel(),index=Number($('wan-scene')?.value);
 const r=await fetch('/api/video/render/wan-preview?'+query(m,index),{
  headers:{'X-Video-Access':getCode()},cache:'no-store'});
 if(!r.ok)return note('Не удалось получить MP4 анимации ('+r.status+')');
 if(previewUrl)global.URL.revokeObjectURL(previewUrl);
 previewUrl=global.URL.createObjectURL(await r.blob());
 const video=$('wan-preview');
 video.src=previewUrl;video.hidden=false;video.load();
 note('Готовый MP4 загружен в предпросмотр. Проверь выражение лица, руки, движение объектов и продолжительность.');
}
async function revert(){
 if(busy||!getCode())return;
 const m=getModel(),index=Number($('wan-scene').value),key=modelKey(index);
 await sync();if(!assets.wanMotionScenes?.includes(key))return note('Здесь нет сохранённой анимации Wan');
 if(!confirm('Восстановить оригинальный JPG/PNG в сцене '+(index+1)+'? Анимированный отрывок перестанет использоваться в новом монтаже.'))return;
 busy=true;
 try{
  const r=await fetch('/api/video/render/wan-revert?'+query(m,index),{
   method:'POST',headers:{'X-Video-Access':getCode()},cache:'no-store'});
  const result=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(result.error||'Ошибка восстановления');
  release();await refresh();
  note('✓ Оригинальный кадр восстановлен без повторной генерации.');
 }catch(error){note('Откат Wan: '+String(error.message||error).slice(0,220));}
 finally{busy=false;await sync();}
}
function init(options){
 getModel=options.getModel;getCode=options.getCode;flash=options.flash;
 askCode=options.askCode;refresh=options.refreshAssets;
 $('wan-scene')?.addEventListener('change',()=>{release();sync();});
 $('wan-own-ai')?.addEventListener('change',sync);
 $('wan-export')?.addEventListener('click',exportKit);
 $('wan-proof-source')?.addEventListener('click',proofSource);
 $('wan-proof-prompt')?.addEventListener('click',proofPrompt);
 $('wan-batch')?.addEventListener('click',exportBatch);
 $('wan-batch-file')?.addEventListener('change',previewBatch);
 $('wan-batch-accept')?.addEventListener('click',acceptBatch);
 $('wan-import-file')?.addEventListener('change',preview);
 $('wan-confirm-reconstruction')?.addEventListener('change',sync);
 $('wan-import')?.addEventListener('click',accept);
 $('wan-revert')?.addEventListener('click',revert);
 $('wan-inspect')?.addEventListener('click',inspect);
 $('wan-play')?.addEventListener('click',play);
 sync();
 note('Выбери сгенерированный кадр. Wan2.2 создаст настоящие новые кадры только на внешней GPU, не на сервере Studio.');
}
global.__studioWanMotionUI=Object.freeze({init,sync,exportKit,exportBatch,batchEligible,previewBatch,acceptBatch,releaseBatch,preview,accept,revert,inspect,play,release});
})(window);
