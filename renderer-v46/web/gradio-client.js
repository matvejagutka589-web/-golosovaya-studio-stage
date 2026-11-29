export const cloudLimitMs=90_000;
export const sseLimit=512*1024;
export const publicSpaces=[
 {id:'chatterbox-v3',name:'Chatterbox Multilingual V3',provider:'chatterbox',url:'https://resembleai-chatterbox-multilingual-tts-v3.hf.space',endpoint:'generate_tts_audio'},
 {id:'chatterbox-multilingual',name:'Chatterbox Multilingual',provider:'chatterbox',url:'https://resembleai-chatterbox-multilingual-tts.hf.space',endpoint:'generate_tts_audio'},
 {id:'qwen-official',name:'Qwen3-TTS · основной сервер',provider:'qwen',url:'https://qwen-qwen3-tts.hf.space',endpoint:'generate_voice_clone'},
 {id:'qwen-community',name:'Qwen3-TTS · запасной сервер',provider:'qwen',url:'https://litagin-qwen3-tts.hf.space',endpoint:'generate_voice_clone'}
];
export function cloudError(message,{retryable=false,status}={}){return Object.assign(new Error(message),{cloudFailure:true,retryable,status});}
export function qwenConditioning(referenceText,duration){
 const words=(String(referenceText).match(/[\p{L}\p{N}]+/gu)||[]).length;
 const pace=words/Math.max(1,duration);
 return {xvectorOnly:words>=6&&(pace>4.2||pace<.65),words,pace};
}
export function gradioError(value){
 if(value===null||value==='')return Object.assign(cloudError('Публичный сервер Qwen прервал вычисление без объяснения. Это сбой ZeroGPU, а не ошибка твоего образца.',{retryable:true}),{newJob:true,emptyProviderError:true});
 const raw=typeof value==='string'?value:JSON.stringify(value?.error||value?.message||value||'Сервер не указал причину.');
 const reason=raw.replace(/[\u0000-\u001f]/g,' ').slice(0,500);
 if(/quota|zerogpu|gpu.*(?:duration|limit|exceed|alloc)|exceed.*gpu|daily.*limit/i.test(reason))return cloudError('Лимит ZeroGPU на бесплатном сервере исчерпан. Попробуй позже или подключи свой API-ключ Fish Audio / Replicate. Ответ сервера: '+reason);
 if(/queue.*(?:full|busy)|overload|too many|capacity|concurren/i.test(reason))return cloudError('Очередь бесплатного сервера переполнена. Попробуй через минуту или подключи свой API-ключ Fish Audio / Replicate. Ответ сервера: '+reason);
 return cloudError('Gradio: '+reason);
}
export function buildGradioInputs(parameters,{file,referenceText,text,extra=[],manual=false,similarity=false,xvectorOnly=false,modelSize='0.6B'}){
 if(manual)return [file,referenceText,text,...extra];
 if(!Array.isArray(parameters))throw cloudError('Сервер не публикует схему выбранного метода. Укажи правильный метод из View API или ручной порядок аргументов.');
 return parameters.map(parameter=>{const name=parameter.parameter_name?.toLowerCase();
  if(['text','text_input','gen_text','gen_text_input','target_text'].includes(name))return text;
  if(['audio_prompt_path_input','audio_prompt_path','ref_audio','ref_audio_input','ref_audio_orig','reference_audio','prompt_wav'].includes(name))return file;
  if(['language_id','language_id_input','language'].includes(name)){const choices=parameter.type?.enum;const language=choices?.includes('Russian')?'Russian':'ru';if(choices&&!choices.includes(language))throw cloudError('Этот Space не поддерживает русский язык. Выбери другой сервер.');return language;}
  if(['ref_text','ref_text_input','reference_text','reference_text_input'].includes(name))return referenceText||'';
  if(name==='use_xvector_only')return xvectorOnly;
  if(name==='model_size')return modelSize;
  if(name==='remove_silence')return false;
  if(similarity&&['exaggeration_input','exaggeration'].includes(name))return .5;
  if(similarity&&['temperature_input','temperature'].includes(name))return .65;
  if(similarity&&['seed_num_input','seed_num','seed'].includes(name))return 42;
  if(similarity&&['cfgw_input','cfg_weight','cfgw'].includes(name))return .5;
  if(parameter.parameter_has_default)return parameter.parameter_default;
  throw cloudError('Метод требует неизвестный параметр «'+(name||parameter.label)+'». Проверь View API: запрос не отправлен.');
 });
}
export async function readGradioEvents(response,{signal,report=()=>{},limit=sseLimit}={}){
 const reader=response.body?.getReader();if(!reader)throw cloudError('Gradio вернул пустой поток.',{retryable:true});
 const decoder=new TextDecoder();let pending='',total=0;
 function parse(frame){let event='message',lines=[];for(const line of frame.split(/\r?\n/)){if(line.startsWith('event:'))event=line.slice(6).trim();if(line.startsWith('data:'))lines.push(line.slice(5).trimStart());}let value;const raw=lines.join('\n');try{value=JSON.parse(raw);}catch{value=raw;}
  if(event==='error')throw gradioError(value);
  if(event==='complete'){if(!value||(Array.isArray(value)&&!value.length))throw Object.assign(cloudError('Gradio завершил запрос с пустым результатом.',{retryable:true}),{newJob:true});return {complete:true,value};}
  if(['heartbeat','generating','progress','queue'].includes(event)){const rank=value?.rank??value?.queue_position;report('Ожидаем очередь GPU / синтез речи'+(Number.isInteger(rank)?' · место '+(rank+1):'')+' · до 90 секунд…');}return {};
 }
 try{while(true){signal?.throwIfAborted();let next;try{next=await reader.read();}catch(error){if(signal?.aborted)throw signal.reason;if(error?.name==='AbortError')throw error;throw cloudError('Соединение Gradio оборвалось во время ожидания.',{retryable:true});}const {value,done}=next;if(value){total+=value.byteLength;if(total>limit)throw cloudError('Поток очереди Gradio превысил 512 КБ. Попробуй другой Space.');pending+=decoder.decode(value,{stream:true});}if(done)pending+=decoder.decode();let at;while((at=pending.search(/\r?\n\r?\n/))>=0){const boundary=pending.slice(at).match(/^\r?\n\r?\n/)[0];const result=parse(pending.slice(0,at));pending=pending.slice(at+boundary.length);if(result.complete)return result.value;}if(done){if(pending.trim()){const result=parse(pending);if(result.complete)return result.value;}throw cloudError('Соединение Gradio закрылось без аудио.',{retryable:true});}}}
 finally{reader.cancel().catch(()=>{});reader.releaseLock();}
}
export function gradioFileResult(value){
 if(value&&typeof value==='object'&&!Array.isArray(value)&&(typeof value.url==='string'||typeof value.path==='string'))return value;
 if(Array.isArray(value))for(const item of value){const found=gradioFileResult(item);if(found)return found;}
 return null;
}
