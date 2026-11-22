import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../free-qwen.js',import.meta.url),'utf8');
const fakeScript='Дверь открылась и всё изменилось. Никто не ожидал увидеть эту улику. История продолжается: наблюдатели заметили странное совпадение, которое позволило им пересмотреть прежние предположения. Важнее всего отделять проверенные факты от красивых историй. Теперь главный вопрос звучит иначе: почему эту деталь заметили так поздно?';
const sample={title:'Неожиданная улика',hook:'Дверь открылась и всё изменилось.',
 hooks:['Дверь открылась и всё изменилось.','Один факт заставил всех пересмотреть историю.','За этой дверью скрывалась неожиданная деталь.'],
 script:fakeScript,factCheckNotes:['Проверить реальные свидетельства и даты первоисточников.']};

function writerFor({gpu=true,shader=true,body=sample}={}){
 const calls={loads:0,inferences:0,prompts:[],model:null,progress:[]};
 const window={isSecureContext:true,navigator:{
  gpu:gpu?{requestAdapter:async()=>({features:new Set(shader?['shader-f16']:[])})}:null
 }};
 window.__loadLibrary=async url=>{
  calls.loads++;
  assert.match(url,/cdn\.jsdelivr\.net\/npm\/\@mlc-ai\/web-llm\@0\.2\.89/);
  return {CreateMLCEngine:async(model,settings)=>{
   calls.model=model;
   settings.initProgressCallback({text:'Weights cached'});
   return {chat:{completions:{create:async req=>{
    calls.inferences++;calls.prompts.push(req);
    return {choices:[{message:{content:JSON.stringify(body)}}]};
   }}}};
  }};
 };
 const runnable=source.replace('await import(RUNTIME)','await global.__loadLibrary(RUNTIME)');
 assert.notEqual(runnable,source,'The local model import interception must be exercised');
 runInNewContext(runnable,{window});
 return {writer:window.__studioFreeQwen,calls};
}

test('the Qwen model is genuinely local, no AI request or key is sent',async()=>{
 const {writer,calls}=writerFor();
 assert.equal(writer.supported(),true);
 const progress=[];
 const output=await writer.generateScript({topic:'Историческая тайна закрытой двери',duration:40,onProgress:x=>progress.push(x)});
 assert.equal(output.execution,'device');
 assert.equal(output.source,'ai');
 assert.equal(output.model,'Qwen3-0.6B-q4f16_1-MLC');
 assert.equal(output.script,fakeScript);
 assert.equal(calls.loads,1);
 assert.equal(calls.inferences,1);
 assert.equal(calls.model,'Qwen3-0.6B-q4f16_1-MLC');
 assert.equal(calls.prompts[0].extra_body.enable_thinking,false);
 assert.equal(calls.prompts[0].stream,false);
 assert.ok(progress.some(x=>x.includes('Weights')));
 await writer.generateScript({topic:'Ещё одна документальная история'});
 assert.equal(calls.loads,1,'Weights/runtime should be reused');
});
test('unsupported devices fail without downloading any AI weights',async()=>{
 const {writer,calls}=writerFor({gpu:false});
 assert.equal(writer.supported(),false);
 await assert.rejects(writer.generateScript({topic:'Сюжет документального видео'}),/WebGPU/);
 assert.equal(calls.loads,0);
});
test('missing f16 GPU is reported before network/download',async()=>{
 const {writer,calls}=writerFor({shader:false});
 await assert.rejects(writer.generateScript({topic:'История об исчезнувших архивных документах'}),/shader-f16/);
 assert.equal(calls.loads,0);
});
test('invalid AI answers do not silently become fabricated scripts',async()=>{
 const {writer}=writerFor({body:{script:'abc',title:'bad'}});
 await assert.rejects(writer.generateScript({topic:'Сюжет про известную историю'}),/неполный сценарий/i);
});

test('Qwen3 produces a device-only visual shot plan with no paid provider',async()=>{
 const shotPlan={
  description:'A dramatic documentary visual progression',
  world:'A coherent period film world with recurring wardrobe and nuanced dramatic lighting.',
  shots:[
   'A worried archivist opens a heavy wooden door as the camera tracks slowly from a low angle.',
   'Two witnesses exchange a shocked look near a dusty window while the lens moves closer.',
   'A cautious researcher points to a concealed folder as the camera reveals its contents from above.'
  ]
 };
 const {writer,calls}=writerFor({body:shotPlan});
 const result=await writer.generateShots({topic:'Тайна закрытого архивного зала',
  script:'Однажды в здании архива заметили странный свет. Люди попытались узнать причину, но ответы оказались неожиданными.',
  sceneCount:3,style:'cinematic'});
 assert.equal(result.execution,'device');
 assert.equal(result.shots.length,3);
 assert.match(result.shots[0],/camera tracks/);
 assert.equal(calls.loads,1);
 assert.equal(calls.inferences,1);
 assert.ok(calls.prompts[0].messages[1].content.includes('exactly 3'));
});
test('Qwen refuses incomplete scene plans rather than silently mismatching visuals',()=>{
 const {writer}=writerFor();
 assert.throws(()=>writer.decodeShots(JSON.stringify({shots:['A single shot with camera action.']}),3),/неполную/);
});
