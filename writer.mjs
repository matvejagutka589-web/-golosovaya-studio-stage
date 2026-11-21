// Protected Cloudflare Workers AI writing adapter. No API token leaves this server.
// Users trigger each metered request explicitly from Studio's scenario/board buttons.
export const WRITER_MODEL='@cf/google/gemma-4-26b-a4b-it';
const squeeze=(x,max=1000)=>String(x??'').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
export function writerConfigured(env=process.env){
 return env.STUDIO_TEXT_GENERATION_ENABLED==='1'
  && /^[0-9a-f]{32}$/i.test(String(env.CLOUDFLARE_ACCOUNT_ID||''))
  && String(env.CLOUDFLARE_API_TOKEN||'').length>=30;
}
function jsonFromModel(content){
 if(typeof content!=='string')throw Error('ИИ не вернул текст');
 const text=content.replace(/<think>[\s\S]*?<\/think>/gi,'').trim();
 const start=text.indexOf('{'),end=text.lastIndexOf('}');
 if(start<0||end<=start||end-start>65000)throw Error('Модель не вернула JSON');
 try{return JSON.parse(text.slice(start,end+1));}
 catch{throw Error('Модель вернула некорректный JSON — попробуй ещё раз');}
}
export async function completeWriting({system,user,maxTokens=3200,env=process.env,fetcher=fetch}){
 if(!writerConfigured(env))throw Error('ИИ-сценарист ещё не включён на сервере');
 if(typeof user!=='string'||user.length>7500||user.length<12)throw Error('Некорректное описание истории');
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),56000);
 try{
  const uri='https://api.cloudflare.com/client/v4/accounts/'+env.CLOUDFLARE_ACCOUNT_ID+'/ai/v1/chat/completions';
  const response=await fetcher(uri,{method:'POST',headers:{Authorization:'Bearer '+env.CLOUDFLARE_API_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({
   model:WRITER_MODEL,temperature:0.5,max_completion_tokens:Math.min(5600,Math.max(500,maxTokens)),stream:false,
   chat_template_kwargs:{enable_thinking:false},response_format:{type:'json_object'},
   messages:[{role:'system',content:system},{role:'user',content:user}]
  }),signal:controller.signal});
  const text=await response.text();
  if(text.length>90000)throw Error('Слишком большой ответ ИИ');
  let parsed;try{parsed=JSON.parse(text)}catch{throw Error('Cloudflare вернул некорректный ответ');}
  if(!response.ok){
   if(response.status===429)throw Error('Достигнут лимит запросов Cloudflare');
   throw Error('Cloudflare AI HTTP '+response.status+': '+squeeze(parsed.errors?.[0]?.message||parsed.error?.message||'ошибка',140));
  }
  const message=parsed.choices?.[0]?.message?.content;
  const plain=typeof message==='string'?message:Array.isArray(message)?message.filter(x=>x?.type==='text').map(x=>x.text).join(''):'';
  return jsonFromModel(plain);
 }catch(e){
  if(e?.name==='AbortError')throw Error('ИИ-сценарист не успел ответить. Попробуй ещё раз');
  throw e;
 }finally{clearTimeout(timeout);}
}
export async function generateScript(input,options={}){
 const topic=squeeze(input?.topic,300);
 if(topic.length<6)throw Error('Тема должна содержать не менее шести символов');
 const duration=Number(input?.duration);
 if(!Number.isInteger(duration)||duration<15||duration>65)throw Error('Длительность 15–65 секунд');
 const genre=squeeze(input?.genre,30),pace=squeeze(input?.pace,30);
 const system='You are a top-tier Russian-language short-form video writer and fact-conscious editor. Only output a valid JSON object, no markdown. Never make up factual details, quotes or citations. Never put fake source claims in the script. Do not use calendar dates or years. One continuous paragraph, no line breaks, no ad blocks. Start with a powerful first-sentence hook, sustain tension, give a meaningful ending. Especially for history, distinguish evidence from legend. Output keys: title (string), hook (string), hooks (array of 3 distinct strong Russian hooks), script (single string in Russian), factCheckNotes (array of 2-5 specific points to verify before publishing).';
 const user='Topic: '+topic+'\nLength: '+duration+' seconds. Target '+Math.round(duration*2.45)+' spoken Russian words (tolerance ±15%). Genre: '+genre+'. Pace: '+pace+'. Write an original engaging documentary-style video for TikTok with human actions and strong first 3 seconds. No years, no dates. Use hooks aimed at broad audiences, avoid exaggerated unsupported facts.';
 const data=await completeWriting({system,user,maxTokens:1850,...options});
 const script=squeeze(data.script,5500),title=squeeze(data.title,120),hook=squeeze(data.hook,300);
 if(script.length<90||title.length<4||hook.length<12)throw Error('ИИ вернул слишком короткий сценарий');
 const hooks=(Array.isArray(data.hooks)?data.hooks:[]).slice(0,3).map(x=>squeeze(x,280)).filter(x=>x.length>10);
 const notes=(Array.isArray(data.factCheckNotes)?data.factCheckNotes:[]).slice(0,6).map(x=>squeeze(x,300)).filter(Boolean);
 return {source:'ai',title,hook,hooks,script,factCheckNotes:notes,model:WRITER_MODEL};
}
export async function generateStoryboards(input,options={}){
 const topic=squeeze(input?.topic,300),script=squeeze(input?.script,5500),style=squeeze(input?.style,40),duration=Number(input?.duration);
 if(topic.length<6||script.length<40||!Number.isInteger(duration)||duration<15||duration>65)throw Error('Некорректные параметры раскадровки');
 const count=Math.max(3,Math.min(13,Math.ceil(duration/5)));
 const system='You are an elite cinematographer and visual director for vertical short videos. Return exactly one JSON object {"concepts":[{"description":"...","world":"...","scenes":[{"shot":"...","prompt":"..."}]}]} with exactly 3 concepts and exactly '+count+' scenes in each concept. Worlds and every prompt must be written in English. Prompts must be detailed, physically believable and coherent. Continuity of faces, clothing, era, materials and lighting across scenes within each concept. No split screen, words, subtitles, logos or watermarks, no famous real person names in generation prompts. Three concepts must be VISUALLY different and use dynamic camera framing and visible human action. No unsupported specifics. Never output markdown.';
 const user='Create three distinct directing plans for this video. Topic: '+topic+'. Total duration '+duration+'s. Style '+style+'. Exact scene count per concept '+count+'. Script: '+script+'. Output short shot labels (max 110 chars) and concise but precise cinematic prompts (about 35-65 English words) with convincing character motion and a concrete action in every scene. Provide one English continuity world bible per concept (90-150 words).';
 const data=await completeWriting({system,user,maxTokens:5500,...options});
 if(!Array.isArray(data.concepts)||data.concepts.length!==3)throw Error('ИИ не предоставил три раскадровки');
 const concepts=data.concepts.map((c,i)=>{
  const world=squeeze(c?.world,1700),description=squeeze(c?.description,260);
  if(world.length<40||!Array.isArray(c?.scenes)||c.scenes.length!==count)throw Error('ИИ вернул неполный план сцен в варианте '+(i+1));
  const scenes=c.scenes.map((sc,j)=>{
   const shot=squeeze(sc?.shot,130),prompt=squeeze(sc?.prompt,1900);
   if(shot.length<5||prompt.length<45)throw Error('Недостаточно подробный кадр '+(j+1));
   return {shot,prompt};
  });
  return {description,world,scenes};
 });
 return {source:'ai',model:WRITER_MODEL,concepts};
}
