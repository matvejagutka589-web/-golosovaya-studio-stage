/* V14: rule-based adapter of the existing MotionDirector. No model calls. */
window.AraDirectorV14=(function araDirectorFactory(){
 const roleRules=[
 [/полицейск|полицейский|полици|сотрудни[кц]\w* полиции|офицер полиции/iu,'the-police-officer-usa'],
 [/медсестр|медицинск[а-яё]* сестр/iu,'the-nurse'],[/фельдшер|парамедик/iu,'the-paramedic'],[/врач|доктор/iu,'the-doctor'],
 [/повар|шеф-повар/iu,'the-chef'],[/детектив|сыщик/iu,'detective'],[/фотограф/iu,'the-photographer'],
 [/школьниц/iu,'the-schoolgirl'],[/школьник|ученик/iu,'the-schoolboy'],[/солдат|военн[а-яё]*|военнослужащ/iu,'the-soldier'],
 [/пилот|л[её]тчик/iu,'the-airline-pilot'],[/стюардесс/iu,'the-flight-attendant'],[/охранник/iu,'the-security-guard'],
 [/спортсменк/iu,'athletic-woman'],[/спортсмен/iu,'athletic-man'],[/пожил[а-яё]* мужчин|старик|пенсионер/iu,'elder'],
 [/рабочи[йех]|дорожни[кц]/iu,'the-road-worker'],[/уч[её]н|лаборант/iu,'the-lab-scientist'],[/бизнесмен|директор/iu,'the-corporate-high-flier'],
 [/женщин|девушк|сотрудниц/iu,'businesswoman'],[/мужчин|парен/iu,'athletic-man']
 ];
 const locationRules=[
 [/заброшенн[а-яё]* (?:здани|дом|больниц|завод)|заброшк/iu,'env_abandoned_building'],
 [/больниц|госпитал|палат[еуы]/iu,'env_hospital'],[/школ[еуыа]|школьн[а-яё]* класс|на уроке/iu,'env_school'],
 [/склад|ангар/iu,'env_warehouse'],[/завод|фабрик|цех|мастерск/iu,'env_industrial_facility'],
 [/подвал|бункер/iu,'env_basement'],[/усадьб|архив|дворц|библиотек/iu,'env_historical_interior'],
 [/в лес[уе]|лесн[а-яё]* троп/iu,'env_forest'],[/в парк[еу]|алле[еяю]/iu,'env_park'],
 [/деревн|сельск[а-яё]* двор/iu,'env_village'],[/квартир/iu,'env_apartment'],
 [/в офис|кабинет|на работе/iu,'env_office'],[/в дом[еу]|дома|на кухн/iu,'env_house'],
 [/городск[а-яё]* площад|на площад[иь]|квартал|в город[еу]/iu,'env_city'],[/на улиц|переул/iu,'env_street']
 ];
 const places={home:'env_house',office:'env_office',hospital:'env_hospital',school:'env_school',warehouse:'env_warehouse',factory:'env_industrial_facility',workshop:'env_industrial_facility',basement:'env_basement',bunker:'env_basement',forest:'env_forest',park:'env_park',village:'env_village',alley:'env_street',street:'env_street',square:'env_city',archive:'env_historical_interior',library:'env_historical_interior',palace:'env_historical_interior',kitchen:'env_house'};
 const actionClips={walk:'quaternius_ual1_walk_loop',run:'quaternius_ual1_jog_fwd_loop',march:'quaternius_ual1_walk_formal_loop',sneak:'kaykit_cc0_sneaking',crouch:'quaternius_ual1_crouch_idle_loop',dance:'quaternius_ual1_dance_loop',bow:'cmu_111_02_gesture_bow',shrug:'cmu_111_25_gesture_shrug','cross-arms':'quaternius_ual2_idle_foldarms_loop',stretch:'cmu_42_01_stretch_shoulders_neck',think:'cmu_74_12_pose_thinker',turn:'cmu_69_16_turn_in_place_left',nod:'quaternius_ual2_yes',wave:'kaykit_cc0_waving',explain:'cmu_18_08_conversation_explain_a',argue:'cmu_18_10_conversation_angry_gestures',listen:'quaternius_ual1_idle_loop',idle:'quaternius_ual1_idle_loop'};
 const moveWarnings=new Set(['walk','run','march','sneak','turn']);
 const approximatePlaces=new Set(['archive','library','palace','kitchen','workshop','bunker']);
 function plan(text,duration,catalogs,director){
  text=String(text||'').trim();if(!text||text.length>1600)throw Error('Введите сценарий до 1600 символов.');
  const cast=catalogs.cast.characters,clips=catalogs.motion.clips,envs=catalogs.env.environments;
  const castSet=new Set(cast.map(a=>a.id)),motionSet=new Set(clips.map(a=>a.id)),envSet=new Set(envs.map(a=>a.id));
  if(castSet.size!==65||motionSet.size!==113||envSet.size!==15)throw Error('Каталоги Ara загружены не полностью.');
  const source=director.create(text,duration,{graphic:true,storyboard:'balanced'});
  if(!director.validate(source))throw Error('Некорректная раскадровка MotionDirector.');
  const beats=[];for(const s of source.scenes){let b=beats.at(-1);if(!b||b.beat!==s.beat){b={beat:s.beat,start:s.start,end:s.end,text:s.semantic?.beatText||s.text,source:s,shots:[]};beats.push(b);}b.end=s.end;b.shots.push({start:s.start,end:s.end,shot:s.shot,camera:s.camera});}
  const identities=new Map();let prev=null;
  const result=beats.map((b,index)=>{
   const s=b.source,sem=s.semantic||{},t=b.text;const warnings=[];
   const roleHits=roleRules.map(([rx,id],priority)=>{const m=rx.exec(t);return m?{id,at:m.index,priority}:null;}).filter(Boolean).sort((a,b)=>a.at-b.at||a.priority-b.priority);
   const roles=[];for(const hit of roleHits)if(!roles.some(r=>r.at===hit.at||r.id===hit.id))roles.push(hit);
   const actorKey=sem.actor??s.variant,partnerKey=sem.partner??s.secondaryVariant;
   const explicit=roles[0]?.id,explicitPartner=roles[1]?.id;
   let first=explicit||identities.get(actorKey)||(sem.dialogue==='reply'&&prev?.dialogue==='question'?prev.cast[1]:prev?.cast[0])||'athletic-man';
   let second=explicitPartner||identities.get(partnerKey)||prev?.cast.find(id=>id!==first)||(first==='businesswoman'?'athletic-man':'businesswoman');
   if(first===second)second=first==='businesswoman'?'athletic-man':'businesswoman';
   if(!castSet.has(first)||!castSet.has(second))throw Error('Недоступный персонаж');
   if(actorKey!==undefined)identities.set(actorKey,first);if(partnerKey!==undefined&&partnerKey!==actorKey)identities.set(partnerKey,second);
   const exact=locationRules.find(([rx])=>rx.test(t))?.[1];
   let environment=exact||prev?.environment||places[s.location]||'env_apartment';
   if(!envSet.has(environment))throw Error('Недоступная локация');
   if(!exact&&!prev&&!places[s.location])warnings.push('Точная локация не найдена: используется квартира.');
   if(!exact&&approximatePlaces.has(s.location))warnings.push('Локация заменена ближайшей доступной.');
   const pose=sem.pose||s.pose||'idle',dialogue=sem.dialogue||null;let motion=actionClips[pose];
   if(['gesture','whisper'].includes(pose)||(!motion&&dialogue&&pose!=='listen'))motion='auto';
   if(!motion){motion='auto';warnings.push('Нет проверенной постановки действия «'+pose+'»: выбран разговор/ожидание.');}
   if(moveWarnings.has(pose))warnings.push(pose==='turn'?'Поворот пока на месте.':'Перемещение по свободной прямой при наличии места; контакт стоп и сложные маршруты ещё не реализованы.');
   if(sem.group||sem.pair)warnings.push('Массовое действие или контакт между героями пока не исполняется.');
   if(motion!=='auto'&&!motionSet.has(motion))throw Error('Недоступный клип '+motion);
   const partnerMotion=dialogue||['gesture','explain','argue','whisper'].includes(pose)?'auto':'quaternius_ual1_idle_loop';
   if(partnerMotion!=='auto'&&!motionSet.has(partnerMotion))throw Error('Недоступный клип ожидания');
   const camera=moveWarnings.has(pose)||['dance','crouch'].includes(pose)||sem.group||sem.pair?'wide':dialogue||['gesture','explain','argue'].includes(pose)?'medium':s.emotion&&['sad','happy','angry','surprise'].includes(s.emotion)?'portrait':'auto';
   const item={index,beat:b.beat,start:b.start,end:b.end,text:t,cast:[first,second],motions:[motion,partnerMotion],environment,camera,dialogue,pose,emotion:s.emotion||'neutral',shots:b.shots,warnings};prev=item;return item;
  });
  return {version:14,duration:source.duration,text,beats:result};
 }
 return {plan};
})();
