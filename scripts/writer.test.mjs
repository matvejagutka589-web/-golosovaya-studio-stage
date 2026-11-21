import test from 'node:test';
import assert from 'node:assert/strict';
import {writerConfigured,completeWriting,generateScript,generateStoryboards,WRITER_MODEL} from '../writer.mjs';
const env={
 STUDIO_TEXT_GENERATION_ENABLED:'1',
 CLOUDFLARE_ACCOUNT_ID:'0123456789abcdef0123456789abcdef',
 CLOUDFLARE_API_TOKEN:'test-token-is-only-for-integration-testing-12345'
};
function fakeCompletion(payload){
 return {ok:true,status:200,text:async()=>JSON.stringify({choices:[{message:{content:'\`\`\`json\n'+JSON.stringify(payload)+'\n\`\`\`'}}]})};
}
test('writer stays off unless explicitly enabled and credentials present',()=>{
 assert.equal(writerConfigured({}),false);
 assert.equal(writerConfigured({...env,STUDIO_TEXT_GENERATION_ENABLED:'0'}),false);
 assert.equal(writerConfigured(env),true);
});
test('script endpoint uses protected Gemma chat completions and validates output',async()=>{
 const data={title:'Невероятная тайна',hook:'Он открыл дверь и застыл на месте.',hooks:['Первый сильный хук!','Второй сильный хук!'],script:'Он открыл дверь и застыл на месте. В заброшенном здании всё оказалось не таким, каким выглядело снаружи. В тот вечер очевидцы услышали странный звук. По одной из версий, это связано со старым оборудованием. Однако доказательства этой истории необходимо проверить.',factCheckNotes:['Нужно проверить независимые свидетельства']};
 const result=await generateScript({topic:'Тайна заброшенной станции',duration:40,genre:'story',pace:'cinematic'},{
  env,fetcher:async(url,init)=>{
   assert.ok(url.endsWith('/ai/v1/chat/completions'));
   assert.equal(init.headers.Authorization,'Bearer '+env.CLOUDFLARE_API_TOKEN);
   assert.equal(init.method,'POST');
   const body=JSON.parse(init.body);
   assert.equal(body.model,WRITER_MODEL);
   assert.deepEqual(body.chat_template_kwargs,{enable_thinking:false});
   assert.deepEqual(body.response_format,{type:'json_object'});
   assert.ok(body.messages[0].content.includes('JSON'));
   assert.ok(body.messages[1].content.includes('40 seconds'));
   return fakeCompletion(data);
  }
 });
 assert.equal(result.source,'ai');
 assert.equal(result.script,data.script);
 assert.ok(result.factCheckNotes.length>0);
});
test('three concepts contain exact cinematic scenes for a 40-second video',async()=>{
 const concepts=Array.from({length:3},(_,i)=>({
  description:'Динамичная документальная история, вариант '+i,
  world:'Coherent believable 1990s industrial city location. Detective in brown coat, repeating actors, consistent buildings, realistic rain and lighting through every shot.',
  scenes:Array.from({length:8},(_,j)=>({shot:'Camera follows the investigator '+j,
   prompt:'Vertical cinematic shot: investigator wearing a brown coat walks past a wet brick wall as rain pours, camera moves sideways, human reactions visible, matching costume and environment.'}))
 }));
 const output=await generateStoryboards({topic:'История заброшенной станции',script:'Длинный сценарий о неожиданной находке на старой станции, где герой встречает свидетелей и раскрывает неизвестные подробности.',style:'cinematic',duration:40},{
  env,fetcher:async()=>fakeCompletion({concepts})
 });
 assert.equal(output.concepts.length,3);
 assert.equal(output.concepts[0].scenes.length,8);
 assert.ok(output.concepts.every(c=>c.world.length>=40));
});
test('invalid prompts do not trigger paid requests',async()=>{
 let called=false;
 await assert.rejects(()=>generateScript({topic:'abc',duration:40},{env,fetcher:async()=>{called=true;return fakeCompletion({});}}));
 assert.equal(called,false);
 await assert.rejects(()=>completeWriting({system:'test',user:'bad',env,fetcher:async()=>{called=true;}}));
 assert.equal(called,false);
});
