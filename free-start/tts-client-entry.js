import {TtsSession} from '@mintplex-labs/piper-tts-web';
import {MAX_NARRATION_CHARS,normalizeNarration,splitNarration,joinWavBuffers} from './voice-output.mjs';
import {makeClientPackage} from './client-delivery.mjs';
const $=id=>document.getElementById(id);
const button=$('generate'),cancel=$('cancel'),output=$('download'),
      player=$('player'),send=$('send-to-editor'),voiceSelect=$('voice'),
      prepare=$('prepare-package'),zipLink=$('download-package'),orderName=$('order-name');
const supported=new Set(['ru_RU-denis-medium','ru_RU-dmitri-medium']);
let session=null,loadedVoice=null,objectUrl=null,lastWav=null,lastText='',lastMastered=false,zipURL=null;
let running=false,cancelRequested=false;
function status(message){$('status').textContent=String(message||'').slice(0,400);}
function clearPackage(){
 if(zipURL){URL.revokeObjectURL(zipURL);zipURL=null;}
 zipLink.hidden=true;zipLink.removeAttribute('href');
}
function clearResult(){
 clearPackage();prepare.hidden=true;
 lastWav=null;lastText='';lastMastered=false;send.hidden=true;send.disabled=false;
 if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
 output.hidden=true;output.removeAttribute('href');
 player.pause();player.hidden=true;player.removeAttribute('src');player.load();
}
function refreshCounter(){
 const n=normalizeNarration($('text').value).length;
 $('char-counter').textContent=n+' / '+MAX_NARRATION_CHARS;
 $('char-counter').style.color=n>MAX_NARRATION_CHARS?'#ffa0a0':'';
}
$('text').addEventListener('input',()=>{refreshCounter();clearResult();});
$('mastering').addEventListener('change',clearResult);
orderName.addEventListener('input',()=>{
 clearPackage();
 $('package-status').textContent='Название изменено. Создай новый ZIP из готового WAV.';
});
refreshCounter();
voiceSelect.addEventListener('change',()=>{
 clearResult();session=null;loadedVoice=null;TtsSession._instance=null;
 status('Голос изменён. При первом использовании загрузится его модель.');
});
const paths={
 onnxWasm:new URL('./vendor/onnx/',import.meta.url).href,
 piperData:new URL('./vendor/piper/piper_phonemize.data',import.meta.url).href,
 piperWasm:new URL('./vendor/piper/piper_phonemize.wasm',import.meta.url).href
};
cancel.addEventListener('click',()=>{
 cancelRequested=true;cancel.disabled=true;
 status('Останавливаем генерацию после текущей фразы. Неполный файл не будет выдан.');
});
button.addEventListener('click',async()=>{
 if(running)return;
 const text=normalizeNarration($('text').value),selected=voiceSelect.value;
 if(!supported.has(selected)){status('Неизвестный голос.');return;}
 let parts;
 try{parts=splitNarration(text);}catch(e){status(String(e?.message||e));return;}
 clearResult();running=true;cancelRequested=false;
 button.disabled=true;voiceSelect.disabled=true;$('text').disabled=true;
 $('mastering').disabled=true;cancel.hidden=false;cancel.disabled=false;
 try{
  if(!session||loadedVoice!==selected){
   TtsSession._instance=null;
   status('Загружаем русскую модель. Используй Wi-Fi, не закрывай вкладку.');
   session=await TtsSession.create({
    voiceId:selected,wasmPaths:paths,
    progress:p=>{
     if(p?.total>0)status('Загрузка модели: '+Math.round(100*p.loaded/p.total)+'%.');
     else status('Загружаем модель русского голоса...');
    }
   });
   loadedVoice=selected;
  }
  if(cancelRequested)throw Error('Остановлено пользователем.');
  const buffers=[];
  for(let i=0;i<parts.length;i++){
   if(cancelRequested)throw Error('Остановлено пользователем.');
   status('Генерируем речь локально: фраза '+(i+1)+' из '+parts.length+'.');
   const wav=await session.predict(parts[i]);
   if(!(wav instanceof Blob)||wav.size<128)
    throw Error('Модель не вернула корректный WAV.');
   buffers.push(await wav.arrayBuffer());
  }
  if(cancelRequested)throw Error('Остановлено пользователем.');
  status('Собираем цельный WAV и выравниваем звук...');
  const result=joinWavBuffers(buffers,{normalize:$('mastering').checked});
  const finalWav=new Blob([result],{type:'audio/wav'});
  if(finalWav.size<128||finalWav.size>35*1024*1024)
   throw Error('Готовый аудиофайл не прошёл проверку размера.');
  lastWav=finalWav;lastText=text;lastMastered=$('mastering').checked;
  prepare.hidden=false;
  objectUrl=URL.createObjectURL(finalWav);
  player.src=objectUrl;player.hidden=false;
  output.href=objectUrl;
  output.download=selected==='ru_RU-dmitri-medium'?'golosovaya-dmitri.wav':'golosovaya-denis.wav';
  const view=new DataView(result);
  const seconds=view.getUint32(40,true)/(view.getUint32(24,true)*2);
  const montageReady=seconds<=65;
  output.hidden=false;send.hidden=!montageReady;
  status('Готов один WAV-файл ('+Math.round(seconds)+' сек), '+parts.length+' фраз объединены. '+
   (montageReady?'Можно скачать или передать в монтаж.':'Можно скачать WAV. Видеомонтаж сейчас принимает озвучку только до 65 секунд.'));
 }catch(e){
  const stopped=cancelRequested;
  status(stopped?'Генерация остановлена. Неполный WAV не сохранён.':
   'Не удалось создать озвучку: '+String(e?.message||e).slice(0,190)+'. Проверь память телефона и интернет при первой загрузке.');
  if(!stopped){session=null;loadedVoice=null;TtsSession._instance=null;}
 }finally{
  running=false;button.disabled=false;voiceSelect.disabled=false;
  $('text').disabled=false;$('mastering').disabled=false;
  cancel.hidden=true;cancel.disabled=false;
 }
});
prepare.addEventListener('click',async()=>{
 if(!lastWav){$('package-status').textContent='Сначала создай WAV.';return;}
 const expectedWav=lastWav;
 prepare.disabled=true;clearPackage();
 $('package-status').textContent='Собираем ZIP локально. Файлы никуда не отправляются...';
 try{
  const result=await makeClientPackage({
   wav:expectedWav,script:lastText,voiceId:voiceSelect.value,
   title:orderName.value,normalize:lastMastered
  });
  if(lastWav!==expectedWav)return;
  zipURL=URL.createObjectURL(result.blob);
  zipLink.href=zipURL;
  zipLink.download=result.filename;
  zipLink.hidden=false;
  $('package-status').textContent='ZIP готов: WAV, текст и документы заказа. Нажми «Скачать пакет ZIP». Оплату и права на коммерческое использование проверь отдельно.';
 }catch(error){
  $('package-status').textContent='Не получилось собрать ZIP: '+String(error?.message||error).slice(0,200);
 }finally{prepare.disabled=false;}
});
send.addEventListener('click',async()=>{
 if(!lastWav){status('Сначала создай озвучку.');return;}
 if(!window.__golosovayaVoiceTransfer?.save){
  status('Локальная передача недоступна. Скачай WAV и выбери его в видеомонтаже.');
  return;
 }
 send.disabled=true;
 try{
  const filename=voiceSelect.value==='ru_RU-dmitri-medium'?'golosovaya-dmitri.wav':'golosovaya-denis.wav';
  await window.__golosovayaVoiceTransfer.save(lastWav,filename,lastText);
  window.location.assign('./index.html?importVoice=1');
 }catch(e){
  status('Передача не получилась: '+String(e?.message||e).slice(0,160)+'. Скачай WAV вручную.');
  send.disabled=false;
 }
});
window.addEventListener('pagehide',()=>{if(objectUrl)URL.revokeObjectURL(objectUrl);if(zipURL)URL.revokeObjectURL(zipURL);});
