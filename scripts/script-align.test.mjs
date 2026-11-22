import test from 'node:test';
import assert from 'node:assert/strict';
import {alignScriptWithWhisper,speechIntervalsFromSilenceLog} from '../script-align.mjs';
const stamp=s=>{
 const ms=Math.round(s*1000);
 return '00:00:'+String(Math.floor(ms/1000)).padStart(2,'0')+','+String(ms%1000).padStart(3,'0');
};
const raw=(words,start=0,dt=.5)=>words.map((word,i)=>
 (i+1)+'\n'+stamp(start+i*dt)+' --> '+stamp(start+(i+1)*dt)+'\n'+word+'\n').join('\n');
const cues=srt=>String(srt).trim().split(/\n\s*\n/).map(block=>{
 const lines=block.split('\n');
 const times=lines[1].split(' --> ').map(t=>t.split(/[:,]/).map(Number))
  .map(a=>a[0]*3600+a[1]*60+a[2]+a[3]/1000);
 return {start:times[0],end:times[1],text:lines.slice(2).join(' ').trim()};
});
const words=srt=>cues(srt).map(c=>c.text).join(' ');
test('speech detector respects silence at beginning, end, and middle',()=>{
 const log=[
 '[silencedetect @ test] silence_start: 0',
 '[silencedetect @ test] silence_end: 1.2 | silence_duration: 1.2',
 '[silencedetect @ test] silence_start: 3.1',
 '[silencedetect @ test] silence_end: 5.0 | silence_duration: 1.9',
 '[silencedetect @ test] silence_start: 8.0',
 '[silencedetect @ test] silence_end: 10.0 | silence_duration: 2.0'
 ].join('\n');
 assert.deepEqual(speechIntervalsFromSilenceLog(log,10),[
  {start:1.2,end:3.1},{start:5,end:8}
 ]);
 assert.deepEqual(speechIntervalsFromSilenceLog('no silence found',8),[{start:0,end:8}]);
});
test('severe Whisper hallucination does not spread script captions over a long silent pause',()=>{
 const script='Эта необычная история началась в старой школе утром. Никто не ожидал услышать за дверью странные громкие звуки.';
 const bad=raw(['не','это','набор','неправильных','слов'],.8,.35);
 const result=alignScriptWithWhisper(bad,10,3,script,{
  speechIntervals:[{start:.65,end:2.85},{start:5.6,end:9.5}]
 });
 assert.equal(result.captionSource,'script');
 assert.equal(result.timing,'speech-pauses');
 assert.equal(result.anchorCount,0);
 assert.equal(result.wordCount,script.split(' ').length);
 assert.equal(words(result.srt),script);
 const all=cues(result.srt);
 assert.ok(all.every(c=>c.start>=.65 && c.end<=9.5));
 assert.ok(all.every(c=>!(c.start<5.6&&c.end>2.85)),'A caption spans the silent interval');
 assert.ok(all.some(c=>c.end<=2.85));
 assert.ok(all.some(c=>c.start>=5.6));
});
test('reliable Whisper words supply time anchors without changing original script',()=>{
 const script='Один исследователь заметил яркий свет за окном дома. Он быстро вышел на улицу и увидел необычную находку.';
 const recognized=['Один','исследователь','заметил','яркий','свет','за','окном','дома','Он','быстро','вышел','на','улицу','и','увидел','необычную','находку'];
 const result=alignScriptWithWhisper(raw(recognized,.5,.48),10,4,script,{
  speechIntervals:[{start:.4,end:9.1}]
 });
 assert.equal(result.wordCount,script.split(' ').length);
 assert.equal(words(result.srt),script);
 assert.equal(result.timing,'speech-pauses-and-recognized-words');
 assert.ok(result.anchorCount>=7);
 const all=cues(result.srt);
 for(let i=1;i<all.length;i++){
  assert.ok(all[i].start>=all[i-1].end-.002,'Overlapping subtitle cards');
 }
});
test('exact script words survive more speech intervals than words',()=>{
 const script='Ужасная тайна была раскрыта';
 const result=alignScriptWithWhisper(raw(['другой','голос','без','смысла']),6,1,script,{
  speechIntervals:Array.from({length:9},(_,i)=>({start:i*.65,end:i*.65+.25}))
 });
 assert.equal(words(result.srt),script);
 assert.ok(cues(result.srt).every(c=>c.end>c.start));
});
test('invalid subtitle inputs are safely rejected',()=>{
 const rawSrt=raw(['один','два','три'],0,.4);
 assert.throws(()=>alignScriptWithWhisper(rawSrt,8,4,'маленький'),/Сценарий/);
 assert.throws(()=>alignScriptWithWhisper('',8,4,'Здесь написан хороший сценарий для озвучки'),/Whisper/);
 assert.throws(()=>alignScriptWithWhisper(rawSrt,90,4,'Здесь написан хороший сценарий для озвучки'),/длительность/);
});
