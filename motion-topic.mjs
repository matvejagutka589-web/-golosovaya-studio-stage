import {normalizeNarration} from './free-stack.mjs';

const genres={
 history:'историческая реконструкция',documentary:'документальная миниатюра',
 science:'научно-популярное объяснение',education:'короткий урок',
 horror:'страшная история',motivation:'мотивационный сюжет',news:'новостная заметка',
 advert:'предметная реклама',entertainment:'развлекательная история',children:'детская анимация',
 film:'короткометражный фильм',cartoon:'стилизованный мультфильм',
 pixel:'сюжет для пиксельной анимации',infographic:'объяснение через инфографику'
};

export function motionWriterConfig(env=process.env){
 const port=Number(env.STUDIO_LOCAL_WRITER_PORT);
 const key=env.STUDIO_LOCAL_WRITER_KEY;
 return Number.isInteger(port)&&port>=1024&&port<=65535&&/^[a-zA-Z0-9_-]{24,128}$/.test(key||'')?{port,key}:null;
}

export function topicRequest(data){
 const topic=typeof data?.topic==='string'?data.topic.replace(/\s+/g,' ').trim():'';
 if(topic.length<6||topic.length>300)throw Error('Введи тему от 6 до 300 символов');
 if(!Object.hasOwn(genres,data.genre))throw Error('Выбери формат сценария');
 if(!Number.isInteger(data.seconds)||data.seconds<10||data.seconds>60)
  throw Error('Генерация по теме поддерживает длительность от 10 до 60 секунд');
 return {topic,genre:data.genre,seconds:data.seconds};
}

export async function writeMotionTopic({port,key},{topic,genre,seconds}){
 const words=Math.round(seconds*2.45),signal=AbortSignal.timeout(120000);
 let reason='Локальная модель не завершила сценарий.';
 for(const temperature of [.45,.22]){
  const response=await fetch('http://127.0.0.1:'+port+'/v1/chat/completions',{
   method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},redirect:'error',signal,
   body:JSON.stringify({
    messages:[{role:'user',content:
     'Напиши один абзац русской озвучки для ролика. Формат: '+genres[genre]+
     '. Цель — '+words+' слов. Начни с действия или вопроса, закончи коротким выводом. '+
     'Используй исходные факты, не добавляй даты, цифры, цены или гарантии. '+
     'Ответ должен содержать только реплики диктора без заголовка и ремарок. Тема и факты: '+topic
    }],
    chat_template_kwargs:{enable_thinking:false},reasoning_format:'none',
    temperature,top_p:.9,repeat_penalty:1.08,max_tokens:Math.ceil(words*5)+55,stream:false
   })
  });
  if(!response.ok)throw Error('Локальный сценарист недоступен (HTTP '+response.status+')');
  const choice=(await response.json())?.choices?.[0];
  if(choice?.finish_reason!=='stop')continue;
  const draft=choice.message?.content?.replace(/^\s*<think>[\s\S]*?<\/think>/,'')
   .replace(/^#{1,6}[^\n]*$/gm,'').replace(/\*\*([^*\n]+)\*\*/g,'$1').trim();
  try{
   if(!draft||/^[*-]\s/m.test(draft)||/[\x60]/.test(draft))throw Error('Локальная модель вернула ремарки вместо озвучки.');
   const script=normalizeNarration(/[.!?…][»”"]?$/.test(draft)?draft:draft+'.');
   const count=script.split(' ').length;
   if(count<Math.max(10,words*.60)||count>words*1.32)
    throw Error('Сценарий вышел за хронометраж.');
   return script;
  }catch(error){reason=error.message;}
 }
 throw Error(reason+' Уточни тему или введи свой текст.');
}
