// Client-side Qwen3: inference occurs on the user's own WebGPU device.
// Downloads an open model and runtime, not an inference API. No API token,
// login, generated text or script is sent to our server.
(function(global){
 'use strict';
 const MODEL='Qwen3-0.6B-q4f16_1-MLC';
 const RUNTIME='https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/lib/index.js';
 let enginePromise=null,engine=null;
 const listeners=new Set();
 const clean=(value,max=5500)=>String(value??'').replace(/<think>[\s\S]*?<\/think>/gi,'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
 function supported(){
  return global.isSecureContext!==false&&Boolean(global.navigator?.gpu?.requestAdapter);
 }
 function message(text){
  for(const listener of listeners){try{listener(String(text).slice(0,180));}catch{}}
 }
 async function initialize(){
  if(!supported())throw Error('Для локальной Qwen нужен браузер с WebGPU (актуальный Chrome или Edge).');
  if(engine)return engine;
  if(enginePromise)return enginePromise;
  enginePromise=(async()=>{
   message('Проверяем видеоускоритель устройства…');
   const adapter=await global.navigator.gpu.requestAdapter();
   if(!adapter)throw Error('WebGPU недоступен на этом устройстве.');
   if(!adapter.features?.has('shader-f16'))throw Error('Видеоускоритель не поддерживает shader-f16, необходимый для этой модели Qwen. Можно использовать шаблон без ИИ.');
   message('Загружаем бесплатную Qwen3 в память устройства; первый запуск требует загрузки модели…');
   const library=await import(RUNTIME);
   if(typeof library.CreateMLCEngine!=='function')throw Error('Библиотека WebLLM недоступна.');
   const loaded=await library.CreateMLCEngine(MODEL,{
    initProgressCallback:report=>message(report?.text||'Загружаем модель…')
   });
   engine=loaded;
   message('Qwen3 готова. Текст генерируется прямо на устройстве.');
   return loaded;
  })().catch(error=>{enginePromise=null;message('Qwen3: '+String(error?.message||error));throw error;});
  return enginePromise;
 }
 function decode(raw){
  const text=String(raw??'').replace(/<think>[\s\S]*?<\/think>/gi,'').replace(/\x60\x60\x60(?:json)?/gi,'').trim();
  const first=text.indexOf('{'),last=text.lastIndexOf('}');
  if(first<0||last<=first)throw Error('Qwen не вернула структурированный сценарий. Попробуй ещё раз.');
  let result;try{result=JSON.parse(text.slice(first,last+1));}
  catch{throw Error('Qwen вернула некорректный JSON. Попробуй повторно.');}
  const script=clean(result.script,5500),title=clean(result.title,120);
  const hook=clean(result.hook||result.hooks?.[0]||script.split(/[.!?]/)[0],300);
  if(script.length<120||title.length<5||hook.length<12)throw Error('Qwen вернула неполный сценарий. Попробуй ещё раз.');
  const hooks=Array.isArray(result.hooks)?result.hooks.map(x=>clean(x,280)).filter(x=>x.length>12).slice(0,3):[hook];
  const notes=Array.isArray(result.factCheckNotes)?result.factCheckNotes.map(x=>clean(x,230)).filter(Boolean).slice(0,5):[];
  return {source:'ai',model:MODEL,execution:'device',cost:'no-metered-api',title,hook,hooks,script,
    factCheckNotes:notes.length?notes:['Проверь исторические имена, факты и первоисточники перед публикацией.']};
 }
 async function generateScript({topic,duration=40,genre='story',pace='cinematic',onProgress}={}){
  const idea=clean(topic,320);
  if(idea.length<6)throw Error('Напиши тему минимум из шести символов.');
  const length=Math.min(60,Math.max(15,Math.round(Number(duration)||40)));
  if(onProgress)listeners.add(onProgress);
  try{
   const core=await initialize();
   message('Qwen3 пишет сценарий локально, без платных API…');
   const user=[
    'Напиши оригинальный короткий сценарий на русском языке для вертикального ролика.',
    'Тема: '+idea+'. Длительность: '+length+' секунд. Жанр: '+clean(genre,28)+'. Темп: '+clean(pace,28)+'.',
    'Нужно примерно '+Math.round(length*2.35)+' русских слов, одна строка, без абзацев и годов.',
    'Первые три секунды — сильный, правдоподобный хук. Действия людей и развитие интриги.',
    'Никаких выдуманных цитат, сенсаций, дат и недоказанных фактов.',
    'Только один JSON-объект, без Markdown, с полями title,hook,hooks,script,factCheckNotes.',
    'hooks — массив из трёх вариантов начала; factCheckNotes — что проверить до публикации.',
    'Поля title,hook,script и элементы массивов — на русском языке.'
   ].join('\n');
   const response=await core.chat.completions.create({
    messages:[
     {role:'system',content:'Ты профессиональный русскоязычный сценарист документальных коротких видео. Возвращай только валидный JSON, без рассуждений и пояснений.'},
     {role:'user',content:user}
    ],
    temperature:0.65,top_p:0.9,max_tokens:1200,stream:false,
    extra_body:{enable_thinking:false}
   });
   const output=response?.choices?.[0]?.message?.content;
   const result=decode(output);
   message('Сценарий создан локально. Проверь факты и текст.');
   return result;
  }finally{if(onProgress)listeners.delete(onProgress);}
 }
 global.__studioFreeQwen=Object.freeze({model:MODEL,supported,initialize,generateScript,decode,status:()=>engine?'ready':enginePromise?'loading':'not_loaded'});
})(window);
