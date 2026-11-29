import {tagMatches,stripSpeechTags,concatPcm} from './speech-effects.js';

export function sentences(text){
 if(typeof Intl.Segmenter==='function')return [...new Intl.Segmenter('ru',{granularity:'sentence'}).segment(text)].map(s=>s.segment.trim()).filter(Boolean);
 return text.match(/[^.!?]+(?:[.!?]+|$)/g)?.map(s=>s.trim()).filter(Boolean)||[];
}
export function auditScript(text){
 const accepted=tagMatches(text),issues=[];
 for(const match of text.matchAll(/\[[^\]\n]*\]?|<[^>\n]*>?/g)){if(/^\[[AB]\]$/i.test(match[0]))continue;if(!accepted.some(item=>item.index===match.index&&item[0]===match[0]))issues.push({type:'tag',at:match.index,text:match[0],message:'Неизвестная или незакрытая ремарка'});}
 const clean=stripSpeechTags(text);
 for(const match of clean.matchAll(/[A-Za-z][A-Za-z0-9'-]*/g))issues.push({type:'latin',text:match[0],message:'Проверь произношение латиницы в словаре'});
 for(const sentence of sentences(clean))if(sentence.split(/\s+/).length>30)issues.push({type:'long',text:sentence.slice(0,70),message:'Длинное предложение: попробуй разбить для более живой подачи'});
 return issues.slice(0,60);
}
export function durationAdvice(text,seconds,target){
 if(!Number.isFinite(seconds)||seconds<=0)return 'Добавь текст для расчёта.';
 const words=stripSpeechTags(text).match(/[\p{L}\p{N}]+/gu)?.length||0,difference=seconds-target;
 if(Math.abs(difference)<1)return 'Сценарий близок к цели. До генерации это приблизительный расчёт.';
 const change=Math.max(1,Math.round(words*Math.abs(difference)/seconds));
 return difference>0?'Убери примерно '+change+' слов или сократи паузы. Нужный темп ≈ '+(seconds/target).toFixed(2)+'×.':'Можно добавить примерно '+change+' слов или оставить больше воздуха в паузах.';
}
export function shortenDraft(text,fraction){
 const paragraphs=text.split(/\n+/);return paragraphs.map(line=>{const parts=sentences(line);if(parts.length<3)return line;const desired=Math.max(2,Math.ceil(parts.length*fraction));return [...parts.slice(0,desired-1),parts.at(-1)].join(' ');}).join('\n');
}
export function splicePhrase(part,cue,replacement){
 const from=Math.round(cue.start*part.rate),to=Math.round(cue.end*part.rate);
 if(!Number.isFinite(from)||!Number.isFinite(to)||from<0||to<=from||to>part.samples.length||replacement.rate!==part.rate)throw new Error('Границы фразы недоступны. Переозвучь фрагмент целиком.');
 const delta=replacement.samples.length/part.rate-(cue.end-cue.start);
 const cues=(part.cues||[]).flatMap(item=>item===cue?(replacement.cues?.length?replacement.cues.map(c=>({...c,start:c.start+cue.start,end:c.end+cue.start})):[{start:cue.start,end:cue.start+replacement.samples.length/part.rate,text:cue.text}]):[{...item,start:item.start>=cue.end?item.start+delta:item.start,end:item.end>=cue.end?item.end+delta:item.end}]);
 return {...part,samples:concatPcm([part.samples.subarray(0,from),replacement.samples,part.samples.subarray(to)]),cues};
}
export function trimPart(part,start,end,gain=1){
 const duration=part.samples.length/part.rate;if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>duration+.001||end-start<.05||!Number.isFinite(gain)||gain<0||gain>2)throw new Error('Проверь границы обрезки и громкость.');
 const samples=part.samples.slice(Math.round(start*part.rate),Math.round(end*part.rate));for(let i=0;i<samples.length;i++)samples[i]=Math.round(Math.max(-32768,Math.min(32767,samples[i]*gain)));
 const fade=Math.min(Math.round(.005*part.rate),Math.floor(samples.length/2));for(let i=0;i<fade;i++){samples[i]=Math.round(samples[i]*i/fade);samples[samples.length-1-i]=Math.round(samples[samples.length-1-i]*i/fade);}
 const cues=part.cues?.filter(c=>c.end>start&&c.start<end).map(c=>({...c,start:Math.max(0,c.start-start),end:Math.min(end-start,c.end-start)}));
 return {...part,samples,cues,trimmed:true};
}
export function snapshotTake(take){return take?{...take,voices:[...take.voices],subtitleCues:take.subtitleCues?.map(c=>({...c})),parts:take.parts.map(p=>({...p,cues:p.cues?.map(c=>({...c})),variants:p.variants?.map(v=>({...v}))}))}:undefined;}
export class EditHistory{
 constructor(limit=12,maxBytes=48*1024*1024){this.limit=limit;this.maxBytes=maxBytes;this.entries=[];this.position=-1;}
 reset(){this.entries=[];this.position=-1;}
 bytes(){const buffers=new Set();for(const entry of this.entries){if(entry.take?.music?.samples)buffers.add(entry.take.music.samples.buffer);for(const part of entry.take?.parts||[]){buffers.add(part.samples.buffer);for(const v of part.variants||[])if(v.samples)buffers.add(v.samples.buffer);}}return [...buffers].reduce((n,b)=>n+b.byteLength,0);}
 push(value){this.entries.splice(this.position+1);this.entries.push({...value,take:snapshotTake(value.take)});this.position=this.entries.length-1;while(this.entries.length>1&&(this.entries.length>this.limit||this.bytes()>this.maxBytes)){this.entries.shift();this.position--;}}
 move(step){const next=this.position+step;if(next<0||next>=this.entries.length)return;this.position=next;const entry=this.entries[next];return {...entry,take:snapshotTake(entry.take)};}
}
export function activeWord(cue,time){const words=cue.text.split(/\s+/);return Math.max(0,Math.min(words.length-1,Math.floor((time-cue.from)/Math.max(.001,cue.to-cue.from)*words.length)));}
export function cueOptions(take){return {...{font:'sans',size:take?.subtitleStyle==='minimal'?44:take?.subtitleStyle==='cinema'?46:54,position:74,highlight:false,safe:true},...take?.captionOptions};}
export function paintCaption(ctx,cue,time,width,height,options={},style='dynamic'){
 const o=cueOptions({subtitleStyle:style,captionOptions:options}),font=Math.max(28,Math.min(80,Number(o.size)||54)),x=width*.47,y=height*Math.min(80,Math.max(20,Number(o.position)))/100,maxWidth=width*.78;
 ctx.font='800 '+font+'px '+(o.font==='serif'?'Georgia, serif':'Arial, sans-serif');ctx.textAlign='left';ctx.textBaseline='middle';ctx.lineWidth=6;ctx.strokeStyle='#0b0d0c';ctx.lineJoin='round';
 const words=cue.text.split(/\s+/),lines=[];let line=[],length=0;words.forEach((word,index)=>{const size=ctx.measureText(word+' ').width;if(length+size>maxWidth&&line.length){lines.push(line);line=[];length=0;}line.push({word,index,size});length+=size;});if(line.length)lines.push(line);
 const selected=activeWord(cue,time);lines.forEach((line,i)=>{let left=x-line.reduce((s,w)=>s+w.size,0)/2;for(const w of line){const top=y+(i-(lines.length-1)/2)*font*1.2;ctx.fillStyle=o.highlight&&w.index===selected?'#caff85':style==='cinema'?'#f1e7ff':'#ffffff';ctx.strokeText(w.word,left,top);ctx.fillText(w.word,left,top);left+=w.size;}});
}
