import {TtsSession} from '@mintplex-labs/piper-tts-web';
const $=id=>document.getElementById(id);
const button=$('generate'),output=$('download'),player=$('player'),send=$('send-to-editor');
let session=null,objectUrl=null,loadedVoice=null,lastWav=null,lastText='';
function status(message){$('status').textContent=String(message||'').slice(0,400);}
function clearResult(){
 lastWav=null;lastText='';send.hidden=true;
 if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
 output.hidden=true;output.removeAttribute('href');
 player.pause();player.hidden=true;player.removeAttribute('src');player.load();
}
const voiceSelect=$('voice');
const supported=new Set(['ru_RU-denis-medium','ru_RU-dmitri-medium']);
function refreshCounter(){
 $('char-counter').textContent=$('text').value.replace(/\s+/g,' ').trim().length+' / 500';
}
$('text').addEventListener('input',()=>{refreshCounter();clearResult();});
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
button.addEventListener('click',async()=>{
 const text=$('text').value.replace(/\s+/g,' ').trim();
 const selected=voiceSelect.value;
 if(!supported.has(selected)){status('Неизвестный голос.');return;}
 if(!text){status('Вставь текст для озвучки.');return;}
 if(text.length>500){status('Текст слишком длинный. Максимум 500 символов.');return;}
 clearResult();button.disabled=true;voiceSelect.disabled=true;
 try{
  if(!session||loadedVoice!==selected){
   TtsSession._instance=null;
   status('Загружаем русскую модель голоса. Объём загрузки может быть большим — используй Wi-Fi.');
   session=await TtsSession.create({
    voiceId:selected,wasmPaths:paths,
    progress:p=>{
      if(p?.total>0)status('Загрузка голоса: '+Math.floor(100*p.loaded/p.total)+'%.');
      else status('Загружаем модель русского голоса...');
    }
   });
   loadedVoice=selected;
  }
  status('Генерация речи на устройстве...');
  const wav=await session.predict(text);
  if(!(wav instanceof Blob)||wav.size<128)throw Error('Модель не вернула звуковой файл.');
  lastWav=wav;lastText=text;
  objectUrl=URL.createObjectURL(wav);
  player.src=objectUrl;player.hidden=false;
  output.href=objectUrl;send.hidden=false;output.download=selected==='ru_RU-dmitri-medium'?'golosovaya-dmitri.wav':'golosovaya-denis.wav';output.hidden=false;
  status('WAV готов. Прослушай и скачай файл. Текст и звук не загружались на наш сервер.');
 }catch(e){
  status('Не удалось создать озвучку: '+String(e?.message||e).slice(0,180)+'. Проверь память, интернет при первом запуске или открой сайт в Chrome.');
  session=null;loadedVoice=null;
  TtsSession._instance=null;
 }finally{button.disabled=false;voiceSelect.disabled=false;}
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
window.addEventListener('pagehide',()=>{if(objectUrl)URL.revokeObjectURL(objectUrl);});
