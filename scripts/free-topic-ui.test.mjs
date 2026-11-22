import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../free-topic-ui.js',import.meta.url),'utf8');
function setup({webGPU=false,allow=true,duration=40,script='',invalidLocal=false}={}){
 const calls={confirms:0,network:0,boards:0,stages:[],prepares:0,persist:0};
 const nodes=new Map();
 const node=id=>{
  if(!nodes.has(id))nodes.set(id,{id,value:'',checked:false,disabled:false,
   textContent:'',listeners:{},addEventListener(ev,fn){this.listeners[ev]=fn;}});
  return nodes.get(id);
 };
 const model={id:'topic-project-12345',topic:'Тайна советской станции',genre:'story',pace:'cinematic',
  script,duration,concepts:[],director:0,factsReviewed:false};
 const template='Почему архивные документы важны? Сначала обнаружили деталь, затем участники заметили неожиданную перемену. Теперь проверим факты и источники.';
 const board=()=>Array.from({length:3},(_,i)=>({id:i,scenes:Array.from({length:8},(_,j)=>({id:j,shot:'shot'}))}));
 const options={
  getModel:()=>model,readBrief(){},
  localDraft:()=>({script:template,hook:'Загадка',title:'Станция'}),
  assignScript(data,origin){model.script=data.script;model.hook=data.hook;
   model.scriptOrigin=origin;model.concepts=[];},
  buildConcepts:()=>{calls.boards++;return board();},
  renderConcepts(){},renderScenes(){},updateSummary(){},
  makeScenePrompt:({shot,i})=>'Scene '+(i+1)+' '+shot,
  persist(){calls.persist++;},
  switchStage(s){calls.stages.push(s);},
  listenInput(){},
  refreshAssets:async()=>{},
  autoPrepare:async()=>{calls.prepares++;return true;}
 };
 const window={
  __studioFreeQwen:webGPU?{
   supported:()=>true,
   generateShots:async({sceneCount})=>({source:'ai',execution:'device',description:'Detailed documentary scenes',world:'Consistent historical film look',shots:Array.from({length:sceneCount},(_,i)=>'A camera moves across a historical archive wall during scene '+(i+1)),archiveQueries:Array.from({length:sceneCount},(_,i)=>'historic museum archive '+(i+1))}),
   generateScript:async()=>invalidLocal
     ?{source:'ai',execution:'api',script:template}
     :{source:'ai',execution:'device',script:template+' Самый важный вопрос — точность источников.',hook:'Хук',title:'Станция'}
  }:{supported:()=>false}
 };
 const confirm=()=>{calls.confirms++;return allow;};
 runInNewContext(source,{window,document:{getElementById:node},confirm,console});
 window.__studioTopicWorkflow.init(options);
 return {api:window.__studioTopicWorkflow,model,node,calls,template};
}
test('no model/network action starts without a real click',()=>{
 const x=setup();assert.equal(x.calls.boards,0);
 assert.equal(x.node('topic-workflow-start').disabled,false);
 assert.equal(x.calls.confirms,0);
});
test('offline unsupported-WebGPU path produces explicitly labelled draft + 3 plans capped at 10 scenes',async()=>{
 const x=setup();
 const ok=await x.api.draft();
 assert.equal(ok,true);assert.equal(x.calls.boards,1);
 assert.equal(x.calls.confirms,1);
 assert.equal(x.model.concepts.length,3);
 assert.ok(x.model.concepts.every(x=>x.scenes.length<=10));
 assert.match(x.model.scriptOrigin,/Шаблон · без ИИ/);
 assert.equal(x.model.topicTemplateBase,x.template);
 assert.equal(x.model.factsReviewed,false);
 assert.deepEqual(x.calls.stages,['script']);
});
test('unaltered template cannot advance to publishing pipeline, even with checkbox marked',async()=>{
 const x=setup();await x.api.draft();
 x.node('topic-facts-reviewed').checked=true;
 assert.equal(await x.api.approve(),false);
 assert.equal(x.calls.prepares,0);
 assert.match(x.node('topic-workflow-status').textContent,/Шаблон без ИИ/);
});
test('edited and fact-checked narration continues straight to preproduction after explicit approval',async()=>{
 const x=setup();await x.api.draft();
 x.model.script=x.template+' Документ: проверенное свидетельство, которое автор указал в тексте.';
 x.node('topic-facts-reviewed').checked=true;
 assert.equal(await x.api.approve(),true);
 assert.equal(x.model.factsReviewed,true);
 assert.ok(x.calls.stages.includes('production'));
 assert.equal(x.calls.prepares,1);
});
test('on-device Qwen generation is accepted only when execution is confirmed device-side',async()=>{
 const x=setup({webGPU:true});
 assert.equal(await x.api.draft(),true);
 assert.match(x.model.scriptOrigin,/ИИ · локальная Qwen3/);
 assert.equal(x.model.topicTemplateBase,null);
 assert.match(x.model.concepts[0].scenes[0].shot,/historical archive wall/);
 assert.match(x.model.concepts[0].scenes[0].archiveQuery,/historic museum archive/);
 assert.match(x.model.concepts[0].scenes[0].prompt,/historical archive wall/);
 assert.equal(x.calls.network,0);
 const invalid=setup({webGPU:true,invalidLocal:true});
 assert.equal(await invalid.api.draft(),false);
 assert.equal(invalid.model.script,'');
 assert.match(invalid.node('topic-workflow-status').textContent,/Локальная модель/);
});
test('changing project while local model works never applies stale script',async()=>{
 const x=setup({webGPU:true});
 x.api.clearApproval();
 let finish;
 // Reinitialize to install a pending local model response.
 const another=setup({webGPU:true});
 const task=another.api.draft();
 another.model.id='changed-project';
 await task;
 assert.equal(another.model.script,'');
 assert.match(another.node('topic-workflow-status').textContent,/изменились/);
});
test('unapproved replacement and over-long project halt before generation',async()=>{
 const x=setup({allow:false,script:'Existing customer script'});
 const done=await x.api.draft();
 assert.equal(done,false);assert.equal(x.model.script,'Existing customer script');
 assert.equal(x.calls.boards,0);
 const over=setup({duration:90});
 assert.equal(await over.api.draft(),false);
 assert.equal(over.calls.boards,0);
 assert.match(over.node('topic-workflow-status').textContent,/65 секунд/);
});
