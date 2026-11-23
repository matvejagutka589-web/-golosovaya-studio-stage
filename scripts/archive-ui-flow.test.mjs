import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const plannerSource=await readFile(new URL('../free-archive-plan.js',import.meta.url),'utf8');
const gallerySource=await readFile(new URL('../free-commons-ui.js',import.meta.url),'utf8');
class E{
 constructor(id=''){this.id=id;this.value='';this.hidden=false;this.disabled=false;this.checked=false;
  this.textContent='';this.children=[];this.style={};this.listeners={};}
 addEventListener(type,cb){this.listeners[type]=cb;}
 append(...children){this.children.push(...children);}
 replaceChildren(...children){this.children=[...children];}
 remove(){}
 click(){return this.listeners.click?.();}
}
function makeStudio({existing=[],voice=false,voiceSource='uploaded'}={}){
 const nodes=new Map(),calls=[],imports=[],illustrations=[],completed=[],clipKeys=[...existing];
 const element=id=>{if(!nodes.has(id))nodes.set(id,new E(id));return nodes.get(id);};
 const document={getElementById:element,createElement:tag=>new E(tag),createTextNode:s=>Object.assign(new E('text'),{textContent:s}),body:new E('body')};
 const window={};
 const data={
  'Soviet railway station':[{
   title:'File:Soviet_railway_station.jpg',license:'CC0 1.0',
   thumbUrl:'https://upload.wikimedia.org/wikipedia/commons/a/archive.jpg',
   pageUrl:'https://commons.wikimedia.org/wiki/File:Soviet_railway_station.jpg'
  }],
  'Moscow Red Square':[{
   title:'File:Moscow_Red_Square.jpg',license:'Public domain',
   thumbUrl:'https://upload.wikimedia.org/wikipedia/commons/b/square.jpg',
   pageUrl:'https://commons.wikimedia.org/wiki/File:Moscow_Red_Square.jpg'
  }]
 };
 const fetch=async (url,init={})=>{
  calls.push({url:String(url),method:init.method||'GET'});
  const path=new URL(String(url),'https://studio.example');
  if(path.pathname.endsWith('/render/assets'))return {ok:true,json:async()=>({clips:[...clipKeys],voice,voiceSource,clipSources:{}})};
  if(path.pathname.endsWith('/commons/search')){
   const q=path.searchParams.get('q');
   return {ok:true,json:async()=>({items:data[q]||[]})};
  }
  if(path.pathname.endsWith('/free/illustration')){
   const payload=JSON.parse(init.body);
   assert.equal(init.method,'POST');
   assert.equal(payload.conceptIndex,0);
   assert.equal(payload.replace,undefined);
   illustrations.push(payload);
   clipKeys.push(payload.conceptIndex+'-'+payload.sceneIndex);
   return {ok:true,json:async()=>({ok:true,source:'original-illustration',kind:'city',externalAIRequests:0})};
  }
  if(path.pathname.endsWith('/commons/import')){
   const payload=JSON.parse(init.body);
   assert.equal(payload.replace,false);
   imports.push(payload);
   clipKeys.push(payload.conceptIndex+'-'+payload.sceneIndex);
   return {ok:true,json:async()=>({ok:true})};
  }
  throw Error('Unexpected endpoint '+String(url));
 };
 const context={window,document,fetch,sessionStorage:{getItem:()=> 'owner-test-code'},
  URL,URLSearchParams,Blob,confirm:()=>true,setTimeout:()=>1,clearTimeout:()=>{}};
 runInNewContext(plannerSource,context);
 runInNewContext(gallerySource,context);
 const model={
  id:'test-project-123',topic:'Soviet railway station',director:0,
  concepts:[{scenes:[{archiveQuery:'Soviet railway station'},{archiveQuery:'Moscow Red Square'}]}]
 };
 const feedback=[];
 window.__studioCommons.init({getModel:()=>model,refreshAssets:async()=>{},autoAssemble:async args=>{completed.push(args);},flash:x=>feedback.push(x)});
 return {nodes,window,calls,imports,illustrations,completed,clipKeys,model,element};
}

function approveAll(x){
 for(const card of x.element('commons-smart-results').children){
  for(const el of card.children){
   for(const child of (el.children||[])){
    if(child.type==='checkbox'){child.checked=true;child.listeners.change?.();}
   }
  }
 }
}

test('scene-by-scene gallery searches independently and never imports before confirmation',async()=>{
 const x=makeStudio();
 await x.element('commons-smart').listeners.click();
 assert.equal(x.element('commons-smart-panel').hidden,false);
 assert.equal(x.element('commons-smart-results').children.length,2);
 assert.equal(x.element('commons-smart-apply').disabled,true,'all archive photos require manual review');
 assert.equal(x.imports.length,0,'search must not upload images without explicit confirmation');
 assert.equal(x.calls.filter(x=>x.url.includes('/commons/search')).length,2);
 approveAll(x);
 await x.element('commons-smart-apply').listeners.click();
 assert.equal(x.imports.length,2);
 assert.deepEqual(x.imports.map(v=>v.sceneIndex),[0,1]);
 assert.equal(x.clipKeys.length,2);
 assert.equal(x.element('commons-smart-panel').hidden,true);
});

test('already uploaded scenes are preserved and never replaced',async()=>{
 const x=makeStudio({existing:['0-0']});
 await x.element('commons-smart').listeners.click();
 assert.equal(x.element('commons-smart-results').children.length,1);
 approveAll(x);
 await x.element('commons-smart-apply').listeners.click();
 assert.equal(x.imports.length,1);
 assert.equal(x.imports[0].sceneIndex,1);
 assert.deepEqual(x.clipKeys,['0-0','0-1']);
});

test('unmatched archival media remain empty and no import occurs',async()=>{
 const x=makeStudio();
 x.model.concepts[0].scenes[1].archiveQuery='Martian colony';
 await x.element('commons-smart').listeners.click();
 assert.equal(x.element('commons-smart-results').children.length,2);
 approveAll(x);
 await x.element('commons-smart-apply').listeners.click();
 assert.equal(x.imports.length,1);
 assert.equal(x.imports[0].sceneIndex,0);
});


test('approved archive import starts ONE MP4 job when original voice and all scenes are ready',async()=>{
 const x=makeStudio({voice:true});
 x.element('commons-auto-render').checked=true;
 await x.element('commons-smart').listeners.click();
 assert.equal(x.completed.length,0,'searching must never trigger a montage');
 approveAll(x);
 await x.element('commons-smart-apply').listeners.click();
 assert.equal(x.imports.length,2);
 assert.equal(x.completed.length,1);
 assert.equal(x.completed[0].alreadyApproved,true);
});
test('robotic test narration and missing voice cannot start automatic final MP4',async()=>{
 for(const opts of [{voice:false},{voice:true,voiceSource:'espeak-ng'}]){
  const x=makeStudio(opts);
  x.element('commons-auto-render').checked=true;
  await x.element('commons-smart').listeners.click();
  approveAll(x);
 await x.element('commons-smart-apply').listeners.click();
  assert.equal(x.completed.length,0);
 }
});
test('final MP4 is never started unless user explicitly opted in',async()=>{
 const x=makeStudio({voice:true});
 await x.element('commons-smart').listeners.click();
 approveAll(x);
 await x.element('commons-smart-apply').listeners.click();
 assert.equal(x.imports.length,2);
 assert.equal(x.completed.length,0);
});

test('one-click original art fills only empty scenes without paid AI or overwriting client video',async()=>{
 const x=makeStudio({existing:['0-0']});
 await x.element('commons-illustrate').listeners.click();
 assert.deepEqual(x.illustrations.map(a=>a.sceneIndex),[1]);
 assert.equal(x.illustrations[0].topic,'Soviet railway station');
 assert.equal(x.clipKeys[0],'0-0');
 assert.equal(x.clipKeys.length,2);
 assert.equal(x.imports.length,0);
 assert.equal(x.completed.length,0);
 assert.equal(x.element('commons-illustrate').disabled,false);
});
test('illustrated scenes start exactly one final video ONLY on opt-in with quality narration',async()=>{
 const a=makeStudio({voice:true});
 a.element('commons-auto-render').checked=true;
 await a.element('commons-illustrate').listeners.click();
 assert.equal(a.illustrations.length,2);
 assert.equal(a.completed.length,1);
 assert.equal(a.completed[0].alreadyApproved,true);
 const b=makeStudio({voice:false});
 b.element('commons-auto-render').checked=true;
 await b.element('commons-illustrate').listeners.click();
 assert.equal(b.illustrations.length,2);
 assert.equal(b.completed.length,0);
});
