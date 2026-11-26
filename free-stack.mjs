// Zero-metered-AI execution policy and CPU-only narration fallback.
// No provider API keys, paid model endpoints, shell evaluation or external HTTP.
import {spawn} from 'node:child_process';
import {stat,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';

export const offlineVoiceEngine='espeak-ng';
export function paidAIAllowed(env=process.env){
  // The legacy STUDIO_*_GENERATION_ENABLED toggles are NOT permission to spend.
  // Explicit double-gate: the entire Studio is free-only by default, even
  // if an old paid-AI feature flag or credential remains in the environment.
  return env.STUDIO_FREE_ONLY==='0'&&env.STUDIO_ALLOW_METERED_AI==='1';
}
const voiceBinary=()=>[process.env.STUDIO_ESPEAK_BIN,'/usr/local/bin/espeak-ng','/usr/bin/espeak-ng'].find(file=>file&&path.isAbsolute(file)&&existsSync(file));
export function offlineVoiceAvailable(){
  return Boolean(voiceBinary());
}
export function normalizeNarration(value, minimum=40, allowForeign=false){
  if(typeof value!=='string')throw Error('Сценарий должен быть текстом');
  const text=value.replace(/<[^>]*>/g,' ').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim();
  if(text.length<minimum||text.length>1400)throw Error('Для бесплатной озвучки нужен текст от '+minimum+' до 1400 символов');
  if(!allowForeign&&!/[А-Яа-яЁё]/.test(text))throw Error('Тестовая бесплатная озвучка сейчас поддерживает русский текст');
  return text;
}
export function freeStackCapabilities({render=true,whisper=false,env=process.env}={}){
  const voice=offlineVoiceAvailable();
  return {
    freeOnly:!paidAIAllowed(env),
    providerApiKeysRequired:false,
    engines:{
      script:{engine:'qwen-local',status:'not_installed',quality:'ai',cost:'local-compute'},
      voice:{engine:offlineVoiceEngine,status:voice?'ready':'not_installed',quality:'basic-demo',cost:'cpu'},
      images:{engine:'flux-local',status:'not_installed',quality:'ai',cost:'gpu-required'},
      animation:{engine:'wan-local',status:'not_installed',quality:'ai',cost:'gpu-required'},
      music:{engine:'ace-step-local',status:'not_installed',quality:'ai',cost:'gpu-required'},
      captions:{engine:'whisper.cpp',status:whisper?'ready':'not_installed',quality:'speech-recognition',cost:'cpu'},
      montage:{engine:'ffmpeg',status:render?'ready':'not_installed',quality:'720p',cost:'cpu'},
      stillMotion:{engine:'ffmpeg-camera',status:render?'ready':'not_installed',quality:'2d-camera',cost:'cpu'}
    }
  };
}
export async function synthesizeOfflineVoice({text,output,rate=148,voice='ru',minimum=40,allowForeign=false}){
  const script=normalizeNarration(text,minimum,allowForeign);
  const binary=voiceBinary();
  if(!binary)throw Error('espeak-ng отсутствует на сервере');
  if(typeof output!=='string'||!path.isAbsolute(output)||!output.endsWith('.wav'))throw Error('Недопустимый путь для WAV');
  if(!Number.isInteger(rate)||rate<115||rate>185)throw Error('Некорректная скорость речи');
  if(!['ru','ru+f3','ru+m3'].includes(voice))throw Error('Некорректный голос');
  const args=['-v',voice,'-s',String(rate),'-a','150','-w',output,'--stdin'];
  try{
    await new Promise((resolve,reject)=>{
      const proc=spawn(binary,args,{stdio:['pipe','ignore','pipe']});
      let done=false,error='';
      const finish=(failure)=>{
        if(done)return;done=true;clearTimeout(timer);
        if(failure)reject(failure);else resolve();
      };
      const timer=setTimeout(()=>{proc.kill('SIGKILL');finish(Error('Локальная озвучка превысила время ожидания'));},45000);
      proc.on('error',finish);
      proc.stderr.on('data',bytes=>{error=(error+bytes.toString()).slice(-500);});
      proc.on('close',code=>finish(code===0?null:Error('espeak-ng: '+(error||'exit '+code))));
      proc.stdin.on('error',()=>{});
      proc.stdin.end(script,'utf8');
    });
    const data=await stat(output);
    if(data.size<(minimum===1?46:2000)||data.size>25*1024*1024)throw Error('Генератор вернул повреждённый WAV');
    return {file:output,bytes:data.size,engine:offlineVoiceEngine,quality:'basic-demo',externalCalls:0};
  }catch(error){
    await rm(output,{force:true}).catch(()=>{});
    throw error;
  }
}
