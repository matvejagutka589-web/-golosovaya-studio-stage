import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const code=await readFile(new URL('../free-start/logic.js',import.meta.url),'utf8');
function load(){
 const window={};
 runInNewContext(code,{window,globalThis:{}});
 return window.__studioFreeBrowserCore;
}
const core=load();
const file=(type,size=100000)=>({type,size,name:'asset'});
test('standalone browser-only core has no network or paid AI integration',()=>{
 assert.equal(typeof core.planImages,'function');
 assert.equal(typeof core.safeFiles,'function');
 assert.doesNotMatch(code,/\bfetch\s*\(|XMLHttpRequest|api\.stripe|api\.openai|api\.cloudflare|GPU_WORKER_URL/);
 assert.equal(core.MAX_SCENES,10);
 assert.equal(core.MAX_SECONDS,65);
});
test('prefer direct native MP4 when supported, else explicit WebM',()=>{
 assert.equal(core.chooseMime(type=>type==='video/mp4'),'video/mp4');
 assert.equal(core.chooseMime(type=>type==='video/webm;codecs=vp8,opus'),'video/webm;codecs=vp8,opus');
 assert.equal(core.chooseMime(()=>false),null);
 assert.equal(core.chooseMime(()=>{throw Error('unsupported')}),null);
 assert.equal(core.extension('video/mp4;codecs=avc1'),'mp4');
 assert.equal(core.extension('video/webm;codecs=vp9'),'webm');
});
test('10 consecutive image shots form exact continuous timeline and fade edges',()=>{
 const v=Array.from({length:10},(_,i)=>core.planImages(10,40,i*4+0.5));
 assert.deepEqual(v.map(x=>x.index),[0,1,2,3,4,5,6,7,8,9]);
 assert.equal(core.planImages(4,20,0).index,0);
 assert.equal(core.planImages(4,20,4.8).index,0);
 const blend=core.planImages(4,20,4.9);
 assert.equal(blend.next,1);
 assert.ok(blend.fade>0&&blend.fade<1);
 assert.equal(core.planImages(4,20,5).index,1);
 assert.equal(core.planImages(1,8,7).fade,0);
});
test('timeline rejects unbounded image counts and long audio',()=>{
 for(const count of [0,11,NaN,1.5]){
  assert.throws(()=>core.planImages(count,40,10));
 }
 for(const duration of [3,66,Infinity]){
  assert.throws(()=>core.planImages(3,duration,2));
 }
 assert.throws(()=>core.planImages(3,40,-1));
});
test('SRT parser returns cue times, cleans markup, and skips invalid timestamps',()=>{
 const input='1\n00:00:00,500 --> 00:00:02,800\nЭто <i>тест</i> субтитров\n\n'+
  '2\n00:00:03,200 --> 00:00:05,000\nВторая строка\n\n'+
  '3\n00:61:00,000 --> 00:61:02,000\nBAD\n';
 const parsed=core.parseSrt(input);
 assert.equal(parsed.length,2);
 assert.equal(parsed[0].start,0.5);
 assert.equal(parsed[0].end,2.8);
 assert.equal(parsed[0].text,'Это тест субтитров');
 assert.equal(core.captionAt(parsed,1),'Это тест субтитров');
 assert.equal(core.captionAt(parsed,2.8),'');
 assert.equal(core.captionAt(parsed,4),'Вторая строка');
 assert.equal(core.captionAt(parsed,6),'');
});
test('reject excessive SRT payloads or more than 100 cues',()=>{
 assert.throws(()=>core.parseSrt('a'.repeat(26000)),/слишком большой/i);
 const many=Array.from({length:102},(_,i)=>String(i+1)+'\n00:00:00,000 --> 00:00:00,500\nhello').join('\n\n');
 assert.throws(()=>core.parseSrt(many),/слишком много/i);
});
test('local files check enforces audio, media types and upper sizes',()=>{
 assert.equal(core.safeFiles([file('image/png'),file('image/jpeg')],{
  audio:file('audio/mpeg'),seconds:35
 }).sceneCount,2);
 assert.throws(()=>core.safeFiles([file('image/png')],{audio:null}));
 assert.throws(()=>core.safeFiles([file('image/gif')],{audio:file('audio/wav')}));
 assert.throws(()=>core.safeFiles([file('image/jpeg',9*1024*1024)],{audio:file('audio/wav')}));
 assert.throws(()=>core.safeFiles(Array(11).fill(file('image/png')),{audio:file('audio/wav')}));
 assert.throws(()=>core.safeFiles([file('image/png')],{audio:file('audio/wav'),seconds:66}));
});
test('text wrapping is deterministic and bounded by caption line count',()=>{
 const result=core.wrapWords('cinematic original documentary motion caption',txt=>txt.length,15,3);
 assert.ok(result.length<=3);
 assert.ok(result.every(line=>line.length<=15));
});
test('free-start page and app are self-contained and reference only local user media',async()=>{
 const html=await readFile(new URL('../free-start/index.html',import.meta.url),'utf8');
 const app=await readFile(new URL('../free-start/app.js',import.meta.url),'utf8');
 for(const id of ['images','image-order','voice','music','srt','script-text','quality','fps','canvas','render','output-preview','download','convert']){
  assert.ok(html.includes('id="'+id+'"'),'Missing input '+id);
 }
 assert.match(html,/<script src="\.\/logic\.js" defer><\/script>/);
 assert.match(html,/<script src="\.\/wasm\.js" defer><\/script>/);
 assert.match(html,/<script src="\.\/app\.js" defer><\/script>/);
 assert.match(app,/canvas\.captureStream\(fps\)/);
 assert.match(app,/createMediaStreamDestination\(\)/);
 assert.match(app,/new MediaRecorder\(stream/);
 assert.match(app,/\.\/vendor\/ffmpeg\/index\.js/);
 assert.match(app,/__studioFreeWasm\.loadLocalWasm/);
 assert.doesNotMatch(app,/import\(['"]https:\/\//);
 assert.doesNotMatch(app,/\/api\/video\/|\/api\/studio-orders\/|STUDIO_ALLOW_METERED_AI/);
 assert.doesNotMatch(app,/\bfetch\s*\(\s*['"]\/api\//);
});

test('browser engine detects real container bytes rather than trusting filename or advertised MIME',()=>{
 const mp4=new Uint8Array(20),webm=new Uint8Array(20),unknown=new Uint8Array(20);
 mp4.set([102,116,121,112],4);
 webm.set([0x1a,0x45,0xdf,0xa3],0);
 assert.equal(core.sniffContainer(mp4),'video/mp4');
 assert.equal(core.sniffContainer(webm),'video/webm');
 assert.equal(core.sniffContainer(unknown),null);
 assert.equal(core.sniffContainer(new Uint8Array()),null);
});
test('approximate captions are local, nonoverlapping and stay inside the narration duration',()=>{
 const source='Здесь начиналась необычная история. Работник станции открыл дверь. А потом исчез последний поезд.';
 const cues=core.approximateCaptions(source,18,{maxWords:4});
 assert.ok(cues.length>=2);
 assert.equal(cues[0].start,0.12);
 assert.ok(cues[cues.length-1].end<=18);
 assert.ok(cues.every((c,i)=>c.end>c.start&&c.text.length>0&&
  (i===0||c.start>=cues[i-1].end)));
 const restored=cues.map(c=>c.text).join(' ');
 assert.equal(restored,source);
 assert.equal(core.captionAt(cues,0),'');
 assert.equal(core.captionAt(cues,cues[0].start+0.02),cues[0].text);
});
test('approximate subtitles reject unbounded scripts and impossible audio lengths',()=>{
 assert.deepEqual(Array.from(core.approximateCaptions('',15)),[]);
 assert.throws(()=>core.approximateCaptions('word '.repeat(2000),15),/7500/);
 assert.throws(()=>core.approximateCaptions('коротко',70),/длительность/);
 assert.throws(()=>core.approximateCaptions('one two '.repeat(500),45),/слишком много/);
});
test('mobile editor offers deterministic scene reorder, caption fallback and corrupted-frame protection',async()=>{
 const app=await readFile(new URL('../free-start/app.js',import.meta.url),'utf8');
 assert.match(app,/selectedFiles\[i-1\],selectedFiles\[i\]/);
 assert.match(app,/core\.approximateCaptions\(script,duration\)/);
 assert.match(app,/srt\?core\.parseSrt/);
 assert.match(app,/core\.sniffContainer\(header\)/);
 assert.match(app,/wasHidden/);
 assert.match(app,/visibilitychange/);
 assert.match(app,/mediaRecorderFor/);
 assert.doesNotMatch(app,/\/api\/studio-orders\/|\/api\/video\//);
});
