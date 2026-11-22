import {TtsSession} from '@mintplex-labs/piper-tts-web';
const $=id=>document.getElementById(id);
const button=$('generate'),output=$('download'),player=$('player');
let session=null,objectUrl=null;
function status(message){$('status').textContent=String(message||'').slice(0,400);}
function clearResult(){
 if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
 output.hidden=true;output.removeAttribute('href');
 player.pause();player.hidden=true;player.removeAttribute('src');player.load();
}
const paths={
 onnxWasm:new URL('./vendor/onnx/',import.meta.url).href,
 piperData:new URL('./vendor/piper/piper_phonemize.data',import.meta.url).href,
 piperWasm:new URL('./vendor/piper/piper_phonemize.wasm',import.meta.url).href
};
button.addEventListener('click',async()=>{
 const text=$('text').value.replace(/\s+/g,' ').trim();
 if(!text){status('Вставь текст для озвучки.');return;}
 if(text.length>500){status('Текст слишком длинный. Максимум 500 символов.');return;}
 clearResult();button.disabled=true;
 try{
  if(!session){
   status('Загружаем русскую модель голоса. Объём загрузки может быть большим — используй Wi-Fi.');
   session=await TtsSession.create({
    voiceId:'ru_RU-denis-medium',wasmPaths:paths,
    progress:p=>{
      if(p?.total>0)status('Загрузка голоса: '+Math.floor(100*p.loaded/p.total)+'%.');
      else status('Загружаем модель русского голоса...');
    }
   });
  }
  status('Генерация речи на устройстве...');
  const wav=await session.predict(text);
  if(!(wav instanceof Blob)||wav.size<128)throw Error('Модель не вернула звуковой файл.');
  objectUrl=URL.createObjectURL(wav);
  player.src=objectUrl;player.hidden=false;
  output.href=objectUrl;output.hidden=false;
  status('WAV готов. Прослушай и скачай файл. Текст и звук не загружались на наш сервер.');
 }catch(e){
  status('Не удалось создать озвучку: '+String(e?.message||e).slice(0,180)+'. Проверь память, интернет при первом запуске или открой сайт в Chrome.');
  session=null;
  TtsSession._instance=null;
 }finally{button.disabled=false;}
});
window.addEventListener('pagehide',()=>{if(objectUrl)URL.revokeObjectURL(objectUrl);});
