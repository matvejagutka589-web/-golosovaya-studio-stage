// Offline planning layer. Does not render or assert Human V2 compatibility.
const own=(o,k)=>Object.hasOwn(o??{},k);
export function createResolver(mapping,catalogs){
  return function resolve(kind,id,choice=null){
    const entry=own(mapping.mappings[kind],id)?mapping.mappings[kind][id]:null;
    if(!entry) return {kind,id,status:'unmapped',candidates:[]};
    const candidates=entry.candidates.filter(c=>own(catalogs[kind],c));
    const stale=candidates.length!==entry.candidates.length;
    if(stale) return {kind,id,status:'invalid_catalog_reference',candidates};
    if(!candidates.length) return {kind,id,status:'unmapped',candidates,note:entry.note};
    if(choice!==null&&!candidates.includes(choice)) return {kind,id,status:'invalid_choice',candidates};
    return {kind,id,status:choice?'selected_pending_runtime_qa':'candidate_requires_selection',candidates,selected:choice,note:entry.note};
  }
}
// Deliberately narrow Russian event recognition; unknown clauses are visible, never silently replaced.
const rules=[
 // Body gestures must not be classified as lifting an object. These are intent-only
 // until a real Human V2 rig/face host demonstrates the exact action.
 ['raise_head',/^(?:поднял[аи]?|приподнял[аи]?)$/u,null,null,true,/^\s+(?:(?:свою|собственную)\s+)?голову(?=\s|[,.!?;]|$)/iu],
 ['raise_hand',/^(?:поднял[аи]?|приподнял[аи]?)$/u,null,null,true,/^\s+(?:(?:свою|правую|левую|обе|свои)\s+){0,3}(?:руку|руки|ладонь|ладони)(?=\s|[,.!?;]|$)/iu],
 ['blink',/^(?:моргнул[аи]?|мигнул[аи]?)$/u,null,null,true],
 ['turn_shoulders',/^(?:повернул[аи]?|развернул[аи]?)$/u,null,null,true,/^\s+(?:(?:свои|оба)\s+)?плечи(?=\s|[,.!?;]|$)/iu],
 ['walk',/^(?:сделал[аи]?)$/u,'motions','act_walk_steady',false,/^\s+(?:один\s+)?шаг(?=\s|[,.!?;]|$)/iu],
 ['walk',/^(?:вош[её]л|вошла|выш[её]л|вышла|подош[её]л|подошла|пош[её]л|пошла|ш[её]л|шла|ид[её]т|ходит|шагнул[аи]?|ступил[аи]?|направил(?:ся|ась))$/u,'motions','act_walk_steady'],
 ['run',/^(?:побежал[аи]?|бежал[аи]?|бежит)$/u,'motions','act_run_urgent'],
 ['take',/^(?:взял[аи]?|бер[её]т|поднял[аи]?)$/u,null,null],
 ['read',/^(?:прочитал[аи]?|читал[аи]?|читает)$/u,'motions','act_inspect_object'],
 ['turn',/^(?:обернулся|обернулась|повернулся|повернулась|оглянулся|оглянулась)$/u,'motions','act_turn_look'],
 ['sit',/^(?:сел|села|сидит|присел[аи]?|усел(?:ся|ась)|опустил(?:ся|ась))$/u,'motions','act_sit_chair'],
 ['stand',/^(?:встал[аи]?|вста[её]т)$/u,null,null],
 ['speak',/^(?:сказал[аи]?|говорил[аи]?|говорит|спросил[аи]?|ответил[аи]?|произн[её]с|произнесла)$/u,'motions','act_speak_gesture'],
 ['write',/^(?:писал[аи]?|написал[аи]?|подписал[аи]?)$/u,'motions','act_write_work'],
 ['open',/^(?:открыл[аи]?|открывает|распахнул[аи]?|раскрыл[аи]?)$/u,null,null],
 ['close',/^(?:закрыл[аи]?|закрывает)$/u,null,null],
 ['give',/^(?:передал[аи]?|вручил[аи]?|протянул[аи]?)$/u,'interactions','int_prop_handover'],
 ['hug',/^(?:обнял[аи]?|обнимает)$/u,'interactions','int_comfort_reunion'],
 ['call',/^(?:позвонил[аи]?|звонит)$/u,'interactions','int_phone_crisis'],
 ['drink',/^(?:выпил[аи]?|отпил[аи]?|пь[её]т)$/u,'motions','act_drink_cup'],
 ['put',/^(?:положил[аи]?|поставил[аи]?)$/u,null,null],
 ['react',/^(?:вздрогнул[аи]?|замер|замерла|испугался|испугалась)$/u,'motions','act_react_shock'],
 // Recognize these semantic intents, but do NOT claim an executable animation.
 ['search',/^(?:обыскал[аи]?|искал[аи]?|ищет|разыскивал[аи]?)$/u,null,null,true],
 ['find',/^(?:наш[её]л|нашла|обнаружил[аи]?)$/u,null,null,true],
 ['start_vehicle',/^(?:зав[её]л|завела|запустил[аи]?)$/u,null,null,true,/^\s*(?:автомобиль|машину|двигатель|мотор)(?=\s|[,.!?;]|$)/iu],
 ['drive',/^(?:поехал[аи]?|ехал[аи]?|едет)$/u,null,null,true],
 ['climb_stairs',/^(?:поднял(?:ся|ась)|взобрал(?:ся|ась)|спустил(?:ся|ась))$/u,null,null,true,/^\s*(?:по\s+)?лестниц/iu],
 ['nod',/^(?:кивнул[аи]?|кивает)$/u,null,null,true],
 ['smile',/^(?:улыбнул(?:ся|ась)|улыбается)$/u,null,null,true],
 ['look_at',/^(?:посмотрел[аи]?|смотрел[аи]?|взглянул[аи]?|глядит)$/u,null,null,true],
 ['break_object',/^(?:разбил[аи]?|сломал[аи]?)$/u,null,null,true],
 ['gather',/^(?:собрал(?:ась|ись)|сошлись)$/u,null,null,true],
 ['clap',/^(?:хлопал[аи]?|аплодировал[аи]?)$/u,null,null,true],
 ['disperse',/^(?:расходил(?:ись|ась)|разошлись)$/u,null,null,true],
];
const tokens=text=>Array.from(text.matchAll(/[\p{L}\p{N}]+/gu),m=>({word:m[0].toLowerCase(),index:m.index,end:m.index+m[0].length}));
export function extractEvents(text){
 const words=tokens(text), found=[];
 for(let i=0;i<words.length;i++){
   const w=words[i],rule=rules.find(r=>r[1].test(w.word)&&(!r[5]||r[5].test(text.slice(w.end)))); if(!rule)continue;
   const prev=words.slice(Math.max(0,i-3),i).filter(x=>!/[,.!?;:]/u.test(text.slice(x.end,w.index))).map(x=>x.word);
   const before=text.slice(0,w.index), quoted=(before.split('«').length>before.split('»').length)||((before.match(/"/g)||[]).length%2===1);
   const negated=prev.includes('не')||prev.includes('никогда');
   const hypothetical=prev.some(x=>['если','хотел','хотела','мог','могла','бы','будто'].includes(x));
   const conditionalContext=/(?:^|\s)если(?:\s|$)/iu.test(before.split(/[.!?;]/).at(-1));
   found.push({event:rule[0],kind:rule[2],sourceId:rule[3],wordIndex:i,offset:w.index,verb:w.word,semanticOnly:rule[4]===true,review:quoted?'quoted_speech':negated?'negated':hypothetical||conditionalContext?'hypothetical_or_conditional':rule[4]?'unsupported_semantic_intent':null});
 }
 return found.map((e,i)=>({...e,text:text.slice(e.offset,found[i+1]?.offset??text.length).trim(),eventIndex:i}));
}
export function compileEventPlan(storyboard,mapping,catalogs,{choices={},wordTimingsByScene={}}={}){
 const resolve=createResolver(mapping,catalogs), issues=[], scenes=[];
 const note=(sceneId,code,detail)=>issues.push({sceneId,code,detail});
 const scenesInput=storyboard.scenes??[];let cursor=0;
 for(const scene of scenesInput){
   const id=scene.sceneId,start=scene.startSec,end=scene.endSec;
   if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||start<cursor-1e-6){note(id,'invalid_scene_timing',{start,end});continue;}cursor=end;
   const binding=(kind,key)=>{const r=resolve(kind,key,choices[`${kind}:${key}`]??null);if(r.status!=='selected_pending_runtime_qa')note(id,r.status,{kind,key,candidates:r.candidates});return r;};
   const environment=binding('environments',scene.environmentId);
   const props=(scene.props??[]).map(p=>({...p,binding:binding('props',p.propId)}));
   const actors=(scene.actors??[]).map(a=>({characterId:a.characterId,assetId:a.assetId,status:'human_v2_binding_required',emotion:binding('emotions',a.performance?.emotionId),originalPerformance:a.performance}));
   if(actors.length)note(id,'human_v2_binding_required',actors.map(a=>a.characterId));
   const text=scene.text??'',words=tokens(text),events=extractEvents(text);
   if(!events.length)note(id,'unrecognized_event_or_static_scene',text);
   const supplied=wordTimingsByScene[id];
   const valid=Array.isArray(supplied)&&supplied.length===words.length&&supplied.every((w,i)=>w.word?.toLowerCase()===words[i].word&&Number.isFinite(w.startSec)&&Number.isFinite(w.endSec)&&w.startSec>=start&&w.endSec>=w.startSec&&w.endSec<=end&&(i===0||w.startSec>=supplied[i-1].endSec));
   if(supplied&&!valid)note(id,'invalid_word_timings','Using estimated intervals only');
   const timeAt=index=>valid?supplied[index].startSec:start+(end-start)*index/Math.max(1,words.length);
   const planned=events.map((e,i)=>{
     const a=timeAt(e.wordIndex),b=i+1<events.length?timeAt(events[i+1].wordIndex):end;
     let resource=null;let status='candidate';
     if(e.review){status='review_required';note(id,e.review,e.text);}
     else if(actors.length!==1){status='actor_assignment_required';note(id,status,e.text);}
     else if(e.sourceId){resource=binding(e.kind,e.sourceId);}
     else{status='unsupported_event';note(id,status,e.text);}
     if(e.event==='open'&&/двер[ьи]/iu.test(e.text)&&!e.review&&actors.length===1){resource={kind:'interactions',id:'open_door',status:'candidate_requires_contact_qa',candidates:own(catalogs.interactions,'open_door')?['open_door']:[]};status='candidate';note(id,'door_contact_required',e.text);}
     if(b-a<0.3)note(id,'short_action_interval',e.text);
     return {...e,actorId:actors.length===1?actors[0].characterId:null,startSec:a,endSec:b,status,resource};
   });
   scenes.push({sceneId:id,text,startSec:start,endSec:end,timing:valid?'provided_word_timestamps':'estimated_word_positions',environment,props,actors,events:planned});
 }
 return {schemaVersion:'0.2.0',status:'planning_only_not_render_ready',sourceDurationSec:storyboard.totalDurationSec,scenes,issues,renderReady:false};
}
