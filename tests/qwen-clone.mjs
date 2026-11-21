import assert from 'node:assert/strict';
import {gradioSynthesis} from '../worker/gradio-tts.js';
import {makeWav} from '../web/wav.js';
import {publicSpaces} from '../web/gradio-client.js';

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
console.log('PASS Qwen3-TTS: exact live Space endpoint, Russian transcript, 0.6B conditioned clone, WAV and missing-transcript guard.');
