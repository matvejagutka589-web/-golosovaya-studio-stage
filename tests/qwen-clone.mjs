import assert from 'node:assert/strict';
import {gradioSynthesis,reliableGradio} from '../worker/gradio-tts.js';
import {makeWav} from '../web/wav.js';
import {publicSpaces,readGradioEvents,qwenConditioning} from '../web/gradio-client.js';
import {clearStale} from '../worker/usage.js';
import {cloneOutputProblem} from '../worker/clone-output.js';
import {DatabaseSync} from 'node:sqlite';

const space=publicSpaces.find(item=>item.id==='qwen-official');
assert.equal(space.url,'https://qwen-qwen3-tts.hf.space');
assert.equal(space.endpoint,'generate_voice_clone');
const audio=makeWav({rate:24000,samples:Int16Array.from({length:24000*5},(_,i)=>Math.round(6000*Math.sin(i/18)))});
const form=new FormData();
form.append('audio',audio,'reference.wav');form.append('referenceText','Привет, это моя запись.');form.append('text','Это проверка клона.');
const original=globalThis.fetch;
let submitted=false;
globalThis.fetch=async (target,options={})=>{
  const url=String(target);
  assert.equal(new URL(url).origin,space.url,'reference and transcript must reach only the selected Qwen Space');
  if(url.endsWith('/upload'))return Response.json(['/tmp/reference.wav']);
  if(url.endsWith('/info'))return Response.json({named_endpoints:{'/generate_voice_clone':{parameters:[
    {parameter_name:'ref_audio'},{parameter_name:'ref_text'},{parameter_name:'target_text'},
    {parameter_name:'language',type:{enum:['Auto','Russian','English']}},
    {parameter_name:'use_xvector_only'},{parameter_name:'model_size'}
  ]}}});
  if(options.method==='POST'){
    const {data}=JSON.parse(options.body);
    assert.deepEqual(data,[{path:'/tmp/reference.wav',orig_name:'reference.wav',meta:{_type:'gradio.FileData'}},'Привет, это моя запись.','Это проверка клона.','Russian',false,'0.6B']);
    submitted=true;return Response.json({event_id:'qwen-test'});
  }
  if(url.endsWith('/qwen-test'))return new Response('event: complete\ndata: [{"path":"/tmp/speech.wav"},"Voice clone generation completed successfully!"]\n\n');
  if(url.includes('/file='))return new Response(audio,{headers:{'Content-Type':'audio/wav'}});
  throw new Error('Unexpected Qwen request: '+url);
};
try{
  const result=await gradioSynthesis(form,{signal:AbortSignal.timeout(5000),preset:space.id});
  assert.equal(result.status,200);assert.equal(result.headers.get('X-Clone-Provider'),'qwen-official');
  assert.equal((await result.arrayBuffer()).byteLength,audio.size);assert.equal(submitted,true);
  const withoutTranscript=new FormData();withoutTranscript.append('audio',audio,'reference.wav');withoutTranscript.append('text','Проверка');
  await assert.rejects(gradioSynthesis(withoutTranscript,{signal:AbortSignal.timeout(5000),preset:space.id}),/точный русский текст/);
}finally{globalThis.fetch=original;}
console.log('PASS Qwen3-TTS: exact Space endpoint, Russian transcript, 0.6B conditioned clone, WAV and missing-transcript guard.');

const emptyError=new Response('event: error\ndata: null\n\n',{headers:{'Content-Type':'text/event-stream'}});
await assert.rejects(readGradioEvents(emptyError),error=>error.emptyProviderError&&error.retryable&&/ZeroGPU/.test(error.message));
console.log('PASS Qwen3-TTS: a silent upstream failure is identified as a provider failure.');

const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE token_buckets(user_id TEXT,period TEXT,used INTEGER);CREATE TABLE generation_usage(id TEXT,user_id TEXT,period TEXT,tokens INTEGER,state TEXT,provider TEXT,created INTEGER)');
db.prepare('INSERT INTO token_buckets VALUES (?,?,?)').run('test','free:2026-11',150);
const old=Date.now()-130000;
db.prepare('INSERT INTO generation_usage VALUES (?,?,?,?,?,?,?)').run('qwen','test','free:2026-11',50,'pending','qwen',old);
db.prepare('INSERT INTO generation_usage VALUES (?,?,?,?,?,?,?)').run('edge','test','free:2026-11',100,'pending','edge',old);
class Statement{constructor(sql,values=[]){this.sql=sql;this.values=values;}bind(...values){return new Statement(this.sql,values);}async first(){return db.prepare(this.sql).get(...this.values)||null;}async all(){return {results:db.prepare(this.sql).all(...this.values)};}run(){return db.prepare(this.sql).run(...this.values);}}
const env={DB:{prepare:sql=>new Statement(sql),async batch(statements){for(const item of statements)item.run();}}};
await clearStale(env,'test');
assert.equal(db.prepare("SELECT state FROM generation_usage WHERE id='qwen'").get().state,'failed');
assert.equal(db.prepare("SELECT state FROM generation_usage WHERE id='edge'").get().state,'pending');
assert.equal(db.prepare('SELECT used FROM token_buckets').get().used,100);
console.log('PASS Qwen timeout cleanup: canceled 90-second clone releases quota after two minutes; other longer jobs remain active.');

db.exec('CREATE TABLE clone_provider_health(provider TEXT PRIMARY KEY,failures INTEGER,error TEXT,updated INTEGER)');
const backup=publicSpaces.find(item=>item.id==='qwen-community');
assert.equal(backup.url,'https://litagin-qwen3-tts.hf.space');
assert.equal(backup.endpoint,space.endpoint);
form.append('preset','qwen-official');form.append('allowPool','yes');
const attempts=[];
globalThis.fetch=async (target,options={})=>{
 const url=new URL(target);attempts.push(url.hostname);
 assert.ok([new URL(space.url).hostname,new URL(backup.url).hostname].includes(url.hostname));
 if(url.pathname.endsWith('/upload'))return Response.json(['/tmp/reference.wav']);
 if(url.pathname.endsWith('/info'))return Response.json({named_endpoints:{'/generate_voice_clone':{parameters:['ref_audio','ref_text','target_text','language','use_xvector_only','model_size'].map(parameter_name=>({parameter_name,type:parameter_name==='language'?{enum:['Auto','Russian']}:undefined}))}}});
 if(options.method==='POST')return Response.json({event_id:'qwen-backup-test'});
 if(url.pathname.endsWith('/qwen-backup-test'))return new Response(url.hostname===new URL(space.url).hostname?'event: error\ndata: null\n\n':'event: complete\ndata: [{"path":"/tmp/speech.wav"},"Voice clone generation completed successfully!"]\n\n');
 if(url.pathname.includes('/file='))return new Response(audio,{headers:{'Content-Type':'audio/wav'}});
 throw new Error('Unexpected Qwen request: '+url);
};
try{
 const result=await reliableGradio(form,env);
 assert.equal(result.status,200);assert.equal(result.headers.get('X-Clone-Provider'),'qwen-community');
 assert.equal(attempts.filter(host=>host===new URL(space.url).hostname&&host.includes('qwen')).length,4,'silent failure moves to backup without retrying the same job');
}finally{globalThis.fetch=original;}
console.log('PASS Qwen failover: primary silent failure uses the same model on the second Space.');
assert.equal(qwenConditioning('Вечером я вышел на пустую улицу. За окнами горел тёплый свет, а с площади доносилась тихая музыка. Я немного постоял у двери и решил пройтись до старого моста.',6).xvectorOnly,true);
assert.equal(qwenConditioning('Вечером я вышел на пустую улицу.',6).xvectorOnly,false);
console.log('PASS Qwen conditioning: implausible transcript pacing disables phoneme alignment.');

const phrase='Все думали, что история закончилась, но на записи осталось то, чего никто не заметил.';
const good=Int16Array.from({length:24000*12},(_,i)=>Math.round(4000*Math.sin(i/18)));
const broken=good.slice();broken.fill(0,24000*7,24000*11);
assert.equal(cloneOutputProblem(new Uint8Array(await makeWav({rate:24000,samples:good}).arrayBuffer()),phrase),null);
assert.match(cloneOutputProblem(new Uint8Array(await makeWav({rate:24000,samples:broken}).arrayBuffer()),phrase),/пустой участок/);
console.log('PASS Qwen audio gate: long model silence is rejected before a user is charged.');
