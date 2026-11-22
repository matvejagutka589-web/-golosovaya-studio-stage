import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { alignScriptWithWhisper, speechIntervalsFromSilenceLog } from './script-align.mjs';

const MODEL=process.env.STUDIO_ASR_MODEL||'/opt/studio-asr/ggml-base-q5_1.bin';
const BINARY=process.env.STUDIO_ASR_BIN||'/usr/local/bin/whisper-cli';
const MAX_SECONDS=66;
export function asrAvailable(){return existsSync(MODEL)&&existsSync(BINARY);}
function tc(seconds){
 const ms=Math.max(0,Math.round(seconds*1000));
 return String(Math.floor(ms/3600000)).padStart(2,'0')+':'+String(Math.floor(ms/60000)%60).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+','+String(ms%1000).padStart(3,'0');
}
function sec(str){
 const t=str.replace('.',',').split(/[:,]/).map(Number);
 if(t.length!==4||t.some(v=>!Number.isFinite(v)))return NaN;
 return t[0]*3600+t[1]*60+t[2]+t[3]/1000;
}
export function buildTimedSrt(raw,duration,wordsPerCard=4){
 const blocks=String(raw).replace(/^\uFEFF/,'').replace(/\r/g,'').trim().split(/\n\s*\n/);
 if(!Number.isFinite(duration)||duration<0.5||duration>MAX_SECONDS)throw Error('Неверная длительность записи');
 if(blocks.length>2000)throw Error('Слишком много фрагментов распознавания');
 const entries=[];
 for(const block of blocks){
  const lines=block.trim().split('\n').map(x=>x.trim()).filter(Boolean);
  const idx=lines.findIndex(x=>x.includes('-->'));
  if(idx<0)continue;
  const times=lines[idx].match(/^(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/);
  if(!times)continue;
  const start=sec(times[1]),end=sec(times[2]);
  const phrase=lines.slice(idx+1).join(' ').replace(/<[^>]*>/g,'').replace(/\{[^}]*\}/g,'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
  if(!phrase||!Number.isFinite(start)||!Number.isFinite(end)||start>=duration||end<=start)continue;
  // Whisper's word timing is approximate. Keep its measured boundaries, never redistribute by character count.
  entries.push({start:Math.max(0,start),end:Math.min(duration,end),text:phrase});
 }
 if(!entries.length)throw Error('Whisper не распознал речь — попробуй другую запись');
 entries.sort((a,b)=>a.start-b.start);
 const maxWords=Math.max(1,Math.min(5,Number(wordsPerCard)||4));
 const cards=[];
 let current=null;
 function flush(){
  if(!current)return;
  const text=current.texts.join(' ').trim();
  if(text)cards.push({start:current.start,end:current.end,text});
  current=null;
 }
 for(const item of entries){
  const bits=item.text.split(/\s+/).filter(Boolean);
  if(!bits.length)continue;
  if(current&&(current.words+bits.length>maxWords||item.start-current.end>0.5||item.end-current.start>2.3))flush();
  if(!current)current={start:item.start,end:item.end,words:0,texts:[]};
  current.end=Math.max(current.end,item.end);
  current.words+=bits.length;current.texts.push(item.text);
 }
 flush();
 if(!cards.length)throw Error('Не удалось создать субтитры из распознанной речи');
 // Remove major overlaps and clamp to audio duration. No fabricated timestamp interpolation.
 let prior=0;
 const lines=[];
 for(const c of cards){
  const start=Math.max(prior,c.start),end=Math.min(duration,c.end);
  if(end<=start+0.025)continue;
  lines.push({start,end,text:c.text.slice(0,160)});
  prior=end;
 }
 if(!lines.length)throw Error('Временные метки распознавания недействительны');
 return {
  srt:lines.map((x,i)=>(i+1)+'\n'+tc(x.start)+' --> '+tc(x.end)+'\n'+x.text+'\n').join('\n'),
  lineCount:lines.length,
  wordCount:lines.reduce((sum,x)=>sum+x.text.split(/\s+/).length,0)
 };
}
function runProcess(program,args,timeoutMs=190000){
 return new Promise((resolve,reject)=>{
  const proc=spawn(program,args,{stdio:['ignore','ignore','pipe']});
  let stderr='',done=false;
  const timer=setTimeout(()=>{if(!done)proc.kill('SIGKILL');},timeoutMs);
  proc.stderr.on('data',chunk=>{stderr=(stderr+chunk.toString()).slice(-3500);});
  proc.on('error',e=>{if(!done){done=true;clearTimeout(timer);reject(e);}});
  proc.on('close',code=>{if(done)return;done=true;clearTimeout(timer);
   if(code===0)resolve();else reject(Error(code===null?'Время распознавания истекло':'Ошибка модели: '+stderr.slice(-500)));
  });
 });
}
// Detect speech and true pauses on the mono recording. It does not need
// accurate speech recognition and never sends audio to external services.
// With noisy recordings, we safely fall back to an unsplit interval.
async function measureSpeechIntervals(wav,duration){
 return new Promise(resolve=>{
  const proc=spawn('ffmpeg',['-hide_banner','-nostats','-nostdin','-i',wav,
   '-vn','-af','silencedetect=noise=-38dB:d=0.20','-f','null','-'],
   {stdio:['ignore','ignore','pipe']});
  let log='',settled=false;
  const finish=(value)=>{
   if(settled)return;settled=true;clearTimeout(timer);
   resolve(value||[{start:0,end:duration}]);
  };
  const timer=setTimeout(()=>{proc.kill('SIGKILL');finish(null);},20000);
  proc.stderr.on('data',chunk=>{log=(log+chunk.toString()).slice(-22000)});
  proc.on('error',()=>finish(null));
  proc.on('close',code=>{
   if(code!==0)return finish(null);
   try{finish(speechIntervalsFromSilenceLog(log,duration))}
   catch{finish(null)}
  });
 });
}

export async function transcribeVoice({file,basePath,duration,language='ru',wordsPerCard=4,alignmentMode='whisper',scriptText=''}){
 if(!asrAvailable())throw Error('Whisper ещё не установлен на сервере');
 if(!['ru','en','auto'].includes(language))throw Error('Неподдерживаемый язык');
 const wav=basePath+'.wav',output=basePath+'.srt';
 await runProcess('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y','-i',file,'-vn','-ac','1','-ar','16000','-c:a','pcm_s16le','-t',String(Math.min(duration,MAX_SECONDS)),wav],30000);
 const out=basePath+'-raw';
 await runProcess(BINARY,['-ng','-m',MODEL,'-f',wav,'-t','2','-l',language,'-ml','1','-sow','-osrt','-of',out,'-np'],185000);
 const raw=await readFile(out+'.srt','utf8');
 const recognized=buildTimedSrt(raw,duration,wordsPerCard);
 const speechIntervals=alignmentMode==='script'&&scriptText.trim()?await measureSpeechIntervals(wav,duration):null;
 const result=alignmentMode==='script'&&scriptText.trim()
  ?alignScriptWithWhisper(raw,duration,wordsPerCard,scriptText,{speechIntervals}):recognized;
 const rawTranscript=recognized.srt.replace(/^\d+\n/gm,'').replace(/^\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->.*$/gm,'').replace(/\s+/g,' ').trim().slice(0,3200);
 await writeFile(output,result.srt,'utf8');
 return {...result,file:output,model:'whisper.cpp base multilingual q5_1',wordTimestamps:'estimated',rawTranscript,captionSource:result.captionSource||'whisper'};
}
