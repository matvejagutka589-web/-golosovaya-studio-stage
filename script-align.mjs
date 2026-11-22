// Timing for an exact narration script, informed by measured speech/silence and
// Whisper word timestamps. When recognition is unreliable, do NOT treat the
// fraction of letters in the hallucinated transcript as an accurate timeline.
// All timings are estimates; no paid models or remote services are involved.
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const secs=str=>{
 const t=String(str||'').replace('.',',').split(/[:,]/).map(Number);
 return t.length===4&&t.every(Number.isFinite)?t[0]*3600+t[1]*60+t[2]+t[3]/1000:NaN;
};
const tc=s=>{
 const ms=Math.max(0,Math.round(s*1000));
 return String(Math.floor(ms/3600000)).padStart(2,'0')+':'
  +String(Math.floor(ms/60000)%60).padStart(2,'0')+':'
  +String(Math.floor(ms/1000)%60).padStart(2,'0')+','
  +String(ms%1000).padStart(3,'0');
};
const norm=x=>String(x||'').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'');
function rawWords(raw,duration){
 const blocks=String(raw||'').replace(/^\uFEFF/,'').replace(/\r/g,'').split(/\n\s*\n/).slice(0,2100);
 const words=[];
 for(const block of blocks){
  const lines=block.trim().split('\n').map(x=>x.trim()).filter(Boolean);
  const pos=lines.findIndex(line=>line.includes('-->'));if(pos<0)continue;
  const match=lines[pos].match(/^(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/);
  if(!match)continue;
  const start=secs(match[1]),end=secs(match[2]);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||start>=duration)continue;
  const text=lines.slice(pos+1).join(' ').replace(/<[^>]*>/g,' ').replace(/\{[^}]*\}/g,' ')
   .replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
  const tokens=text.split(' ').filter(Boolean);if(!tokens.length)continue;
  const weights=tokens.map(w=>Math.max(1,norm(w).length));
  const total=weights.reduce((a,b)=>a+b,0);let offset=0;
  const from=clamp(start,0,duration),to=clamp(end,0,duration);
  for(let i=0;i<tokens.length;i++){
   const a=from+(to-from)*offset/total;offset+=weights[i];
   const b=from+(to-from)*offset/total;
   words.push({text:tokens[i],normalized:norm(tokens[i]),start:a,end:b});
  }
 }
 return words.sort((a,b)=>a.start-b.start);
}
function cleanIntervals(raw,duration){
 if(!Array.isArray(raw)||!raw.length)return [{start:0,end:duration}];
 const candidates=raw.slice(0,350).map(x=>({
  start:clamp(Number(x?.start)||0,0,duration),end:clamp(Number(x?.end)||0,0,duration)
 })).filter(x=>x.end-x.start>=.08).sort((a,b)=>a.start-b.start);
 const output=[];
 for(const item of candidates){
  const last=output.at(-1);
  if(last&&item.start-last.end<.10)last.end=Math.max(last.end,item.end);
  else output.push({...item});
 }
 return output.length?output:[{start:0,end:duration}];
}
// silencedetect uses log-order events rather than literal positions of lines.
// A silence at t=0 removes leading padding, and long pauses remain uncaptained.
export function speechIntervalsFromSilenceLog(stderr,duration){
 if(!Number.isFinite(duration)||duration<.5||duration>66)throw Error('Invalid audio duration');
 const event=/silence_(start|end):\s*(-?\d+(?:\.\d+)?)/g;
 let opened=0,silence=false,hasEvent=false;const speech=[];
 for(const match of String(stderr||'').matchAll(event)){
  hasEvent=true;
  const t=clamp(Number(match[2]),0,duration);
  if(match[1]==='start'&&!silence){
   if(t-opened>=.08)speech.push({start:opened,end:t});
   silence=true;
  }else if(match[1]==='end'&&silence){
   opened=t;silence=false;
  }else if(match[1]==='end'&&opened===0){
   opened=t;
  }
 }
 if(!silence&&duration-opened>=.08)speech.push({start:opened,end:duration});
 return cleanIntervals(hasEvent?speech:[],duration);
}
const weight=x=>clamp(norm(x).length,2,13);
function lcsMatches(scriptWords,recognized){
 const a=scriptWords.map(norm),b=recognized.map(w=>w.normalized);
 const n=a.length,m=b.length;
 if(!m||m>3000)return [];
 const cols=m+1,dp=new Uint16Array((n+1)*cols);
 const suitable=(x,y)=>x.length>=4&&x===y;
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--){
  const idx=i*cols+j;
  dp[idx]=suitable(a[i],b[j])?1+dp[(i+1)*cols+j+1]
   :Math.max(dp[(i+1)*cols+j],dp[i*cols+j+1]);
 }
 let i=0,j=0;const matches=[];
 while(i<n&&j<m){
  if(suitable(a[i],b[j])&&dp[i*cols+j]===1+dp[(i+1)*cols+j+1]){
   matches.push({scriptIndex:i,recognized:recognized[j]});i++;j++;
  }else if(dp[(i+1)*cols+j]>=dp[i*cols+j+1])i++;else j++;
 }
 return matches;
}
function allocateAcrossIntervals(expected,intervals){
 let spans=intervals.map(x=>({...x}));
 // There cannot be more word-carrying spans than spoken words.
 while(spans.length>expected.length){
  let closest=0,smallest=Infinity;
  for(let i=0;i<spans.length-1;i++){
   const gap=spans[i+1].start-spans[i].end;
   if(gap<smallest){smallest=gap;closest=i;}
  }
  spans[closest]={start:spans[closest].start,end:spans[closest+1].end};
  spans.splice(closest+1,1);
 }
 const weights=expected.map(weight),total=weights.reduce((a,b)=>a+b,0);
 const cumulative=[0];for(const w of weights)cumulative.push(cumulative.at(-1)+w);
 const durations=spans.map(x=>x.end-x.start),totalDur=durations.reduce((a,b)=>a+b,0);
 let current=0,used=0;
 return spans.map((span,k)=>{
  used+=durations[k];
  const min=current+1,max=expected.length-(spans.length-k-1);
  let boundary=max;
  if(k<spans.length-1){
   const goal=total*used/totalDur;
   let best=Infinity;
   for(let at=min;at<=max;at++){
    const difference=Math.abs(cumulative[at]-goal);
    if(difference<best){best=difference;boundary=at;}
   }
  }
  const chunk={...span,first:current,last:boundary};current=boundary;return chunk;
 });
}
function timedWords(script,spans,matches,trustAnchors){
 const weights=script.map(weight),wordTimes=Array(script.length);
 for(let spanIndex=0;spanIndex<spans.length;spanIndex++){
  const {first,last,start,end}=spans[spanIndex];
  const anchors=new Map([[first,[start]],[last,[end]]]);
  if(trustAnchors)for(const match of matches){
   const i=match.scriptIndex,rec=match.recognized;
   if(i<first||i>=last||rec.start<start-.15||rec.end>end+.15||rec.end<=rec.start)continue;
   if(i>first&&i<last){
    const values=anchors.get(i)||[];values.push(clamp(rec.start,start,end));anchors.set(i,values);
   }
   if(i+1<last){
    const values=anchors.get(i+1)||[];values.push(clamp(rec.end,start,end));anchors.set(i+1,values);
   }
  }
  const candidates=[...anchors.entries()].map(([idx,values])=>({
   idx,time:values.reduce((a,b)=>a+b,0)/values.length
  })).sort((a,b)=>a.idx-b.idx);
  const points=[candidates[0]];
  // Reject out-of-order anchors, including false matches from repeated words.
  for(const point of candidates.slice(1,-1)){
   const prev=points.at(-1);
   if(point.time-prev.time<.035*(point.idx-prev.idx))continue;
   if(end-point.time<.035*(last-point.idx))continue;
   points.push(point);
  }
  points.push({idx:last,time:end});
  const timeAt=Array(last-first+1);
  for(let segment=0;segment<points.length-1;segment++){
   const a=points[segment],b=points[segment+1];
   let total=0;for(let i=a.idx;i<b.idx;i++)total+=weights[i];
   let used=0;
   for(let i=a.idx;i<b.idx;i++){
    timeAt[i-first]=a.time+(b.time-a.time)*used/total;
    used+=weights[i];
   }
   timeAt[b.idx-first]=b.time;
  }
  for(let i=first;i<last;i++)wordTimes[i]={
   text:script[i],start:timeAt[i-first],end:timeAt[i-first+1],spanIndex
  };
 }
 return wordTimes;
}
export function alignScriptWithWhisper(raw,duration,wordsPerCard,scriptText,{speechIntervals}={}){
 const script=String(scriptText||'').replace(/<[^>]*>/g,' ').replace(/[\u0000-\u001f\u007f]/g,' ')
  .replace(/\s+/g,' ').trim();
 if(script.length<12||script.length>5500)throw Error('Сценарий должен содержать от 12 до 5500 символов');
 if(!Number.isFinite(duration)||duration<.5||duration>66)throw Error('Неверная длительность записи');
 const expected=script.split(' ').filter(Boolean);
 if(expected.length<3||expected.length>650)throw Error('Некорректная длина сценария');
 const recognized=rawWords(raw,duration);
 if(!recognized.length)throw Error('Whisper не смог измерить речь');
 const spans=allocateAcrossIntervals(expected,cleanIntervals(speechIntervals,duration));
 const matches=lcsMatches(expected,recognized);
 const trustAnchors=matches.length>=4&&matches.length/expected.length>=.30&&matches.length/recognized.length>=.40;
 const wordTimes=timedWords(expected,spans,matches,trustAnchors);
 const maxWords=clamp(Number(wordsPerCard)||4,1,5);
 let current=null,previous=0;const cards=[];
 const flush=()=>{
  if(!current)return;
  const start=clamp(Math.max(previous,current.start),0,duration);
  const end=clamp(Math.max(start+.035,current.end),0,duration);
  if(end>start){
   cards.push({start,end,text:current.words.join(' ')});
   previous=end;
  }
  current=null;
 };
 for(const word of wordTimes){
  if(current&&(current.words.length>=maxWords||word.spanIndex!==current.spanIndex
    ||word.start-current.end>.40||word.end-current.start>2.35))flush();
  if(!current)current={start:word.start,end:word.end,words:[],spanIndex:word.spanIndex};
  current.words.push(word.text);current.end=Math.max(current.end,word.end);
 }
 flush();
 if(!cards.length)throw Error('Не удалось сопоставить слова со временем');
 const srt=cards.map((c,i)=>(i+1)+'\n'+tc(c.start)+' --> '+tc(c.end)+'\n'+c.text+'\n').join('\n');
 return {
  srt,lineCount:cards.length,wordCount:expected.length,captionSource:'script',
  timing:trustAnchors?'speech-pauses-and-recognized-words':'speech-pauses',
  anchorCount:trustAnchors?matches.length:0,
  speechIntervalCount:spans.length
 };
}
