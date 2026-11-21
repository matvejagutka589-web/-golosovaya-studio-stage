import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';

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
// When a narration was generated from the project's script, preserve its exact words.
// Whisper supplies an imperfect speech time map; we interpolate the script over it.
// Not a true forced aligner: users still should verify pauses/timestamps.
export function alignScriptWithWhisper(raw,duration,wordsPerCard,scriptText){
 const script=String(scriptText||'').replace(/<[^>]*>/g,' ').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
 if(script.length<12||script.length>5500)throw Error('Сценарий должен содержать от 12 до 5500 символов');
 const expected=script.split(' ').filter(Boolean);
 if(expected.length<3||expected.length>650)throw Error('Некорректная длина сценария');
 const rough=buildTimedSrt(raw,duration,1);
 const pairs=[];
 const rawBlocks=rough.srt.trim().split(/\n\s*\n/);
 for(const block of rawBlocks){
  const lines=block.split('\n');
  const time=lines.find(x=>x.includes('-->'));
  if(!time)continue;
  const m=time.match(/^(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/);
  if(!m)continue;
  const start=sec(m[1]),end=sec(m[2]);
  const words=lines.slice(lines.indexOf(time)+1).join(' ').split(/\s+/).filter(Boolean);
  const total=words.reduce((a,w)=>a+Math.max(1,w.length),0);
  let c=0;
  for(const word of words){
   const begin=c/total;c+=Math.max(1,word.length);const finish=c/total;
   pairs.push({start:start+(end-start)*begin,end:start+(end-start)*finish,text:word});
  }
 }
 if(!pairs.length)throw Error('Whisper не смог измерить речь');
 const asrLen=pairs.reduce((a,p)=>a+Math.max(1,p.text.length),0);
 let units=0;
 const anchors=[{progress:0,time:0}];
 for(const p of pairs){
  const from=units/asrLen;units+=Math.max(1,p.text.length);const to=units/asrLen;
  anchors.push({progress:from,time:p.start},{progress:to,time:p.end});
 }
 anchors.push({progress:1,time:duration});
 anchors.sort((a,b)=>a.progress-b.progress||a.time-b.time);
 function atProgress(value){
  if(value<=0)return 0;
  if(value>=1)return duration;
  let i=0;while(i+1<anchors.length&&anchors[i+1].progress<=value)i++;
  const a=anchors[i],b=anchors[Math.min(i+1,anchors.length-1)];
  if(b.progress<=a.progress+.000001)return Math.min(duration,a.time);
  return Math.max(0,Math.min(duration,a.time+(b.time-a.time)*(value-a.progress)/(b.progress-a.progress)));
 }
 const totalChars=expected.reduce((a,w)=>a+Math.max(1,w.length),0);
 let offset=0;
 const wordTimes=expected.map(word=>{
  const begin=offset/totalChars;offset+=Math.max(1,word.length);
  const end=offset/totalChars;
  return {text:word,start:atProgress(begin),end:atProgress(end)};
 });
 const limit=Math.max(1,Math.min(5,Number(wordsPerCard)||4));
 const cards=[];let current=null;
 function flush(){if(current){cards.push(current);current=null;}}
 for(const word of wordTimes){
  if(current&&(current.words.length>=limit||word.start-current.end>.50||word.end-current.start>2.40))flush();
  if(!current)current={start:word.start,end:word.end,words:[]};
  current.end=Math.max(word.end,current.end);current.words.push(word.text);
 }
 flush();
 let last=0;const lines=[];
 for(const card of cards){
  const start=Math.min(duration,Math.max(last,card.start)),end=Math.min(duration,Math.max(start+.040,card.end));
  if(end<=start)continue;
  lines.push((lines.length+1)+'\n'+tc(start)+' --> '+tc(end)+'\n'+card.words.join(' ')+'\n');
  last=end;
 }
 if(!lines.length)throw Error('Не удалось сопоставить слова со временем');
 return {srt:lines.join('\n'),lineCount:lines.length,wordCount:expected.length,captionSource:'script',timing:'estimated-by-whisper'};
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
export async function transcribeVoice({file,basePath,duration,language='ru',wordsPerCard=4,alignmentMode='whisper',scriptText=''}){
 if(!asrAvailable())throw Error('Whisper ещё не установлен на сервере');
 if(!['ru','en','auto'].includes(language))throw Error('Неподдерживаемый язык');
 const wav=basePath+'.wav',output=basePath+'.srt';
 await runProcess('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y','-i',file,'-vn','-ac','1','-ar','16000','-c:a','pcm_s16le','-t',String(Math.min(duration,MAX_SECONDS)),wav],30000);
 const out=basePath+'-raw';
 await runProcess(BINARY,['-ng','-m',MODEL,'-f',wav,'-t','2','-l',language,'-ml','1','-sow','-osrt','-of',out,'-np'],185000);
 const raw=await readFile(out+'.srt','utf8');
 const recognized=buildTimedSrt(raw,duration,wordsPerCard);
 const result=alignmentMode==='script'&&scriptText.trim()
  ?alignScriptWithWhisper(raw,duration,wordsPerCard,scriptText):recognized;
 const rawTranscript=recognized.srt.replace(/^\d+\n/gm,'').replace(/^\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->.*$/gm,'').replace(/\s+/g,' ').trim().slice(0,3200);
 await writeFile(output,result.srt,'utf8');
 return {...result,file:output,model:'whisper.cpp base multilingual q5_1',wordTimestamps:'estimated',rawTranscript,captionSource:result.captionSource||'whisper'};
}
