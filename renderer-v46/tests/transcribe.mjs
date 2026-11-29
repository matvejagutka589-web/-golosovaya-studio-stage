import assert from 'node:assert/strict';
import {transcribeReference,transcriptionInputs} from '../worker/transcribe.js';
import {makeWav} from '../web/wav.js';

const file={path:'/tmp/test.wav',orig_name:'reference.wav',meta:{_type:'gradio.FileData'}};
assert.deepEqual(transcriptionInputs([{parameter_name:'audio',parameter_has_default:false},{parameter_name:'task',parameter_has_default:true}],file),[file,'transcribe']);
let calls=0;
const original=globalThis.fetch;
globalThis.fetch=async(target,options={})=>{
 calls++;const path=new URL(target).pathname;
 assert.equal(new URL(target).hostname,'openai-whisper.hf.space');
 if(path.endsWith('/upload'))return Response.json(['/tmp/test.wav']);
 if(path.endsWith('/info'))return Response.json({named_endpoints:{'/predict':{parameters:[{parameter_name:'audio',parameter_has_default:false},{parameter_name:'task',parameter_has_default:true}]}}});
 if(path.endsWith('/call/predict')){assert.deepEqual(JSON.parse(options.body).data,[file,'transcribe']);return Response.json({event_id:'job-12345678'});}
 if(path.endsWith('/job-12345678'))return new Response('event: complete\ndata: ["Это точный текст русской записи."]\n\n');
 throw new Error(path);
};
try{
 const wav=makeWav({rate:24000,samples:Int16Array.from({length:24000*5},(_,i)=>Math.round(5000*Math.sin(i/20)))});
 const form=new FormData();form.append('audio',wav,'reference.wav');
 const request=new Request('https://example.test/api/transcribe-reference',{method:'POST',headers:{origin:'https://example.test'},body:form});
 const env={DB:{prepare:()=>({bind:()=>({first:async()=>({count:1})})})}};
 const response=await transcribeReference(request,env);
 assert.equal(response.status,200,await response.clone().text());
 assert.equal((await response.json()).text,'Это точный текст русской записи.');
 assert.equal(calls,4);
}finally{globalThis.fetch=original;}
console.log('PASS ASR: bounded WAV, dynamic Gradio endpoint, Russian transcript.');
