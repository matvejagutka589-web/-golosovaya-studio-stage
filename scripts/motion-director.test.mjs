// Offline Canvas and rig regression for Motion V7, all director scenes, eight identities and poses.
// No AI API, screenshots, browser dependencies or network needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

let operations=0;
const gradient=()=>({addColorStop(){}});
const canvasContext=new Proxy({
  createLinearGradient:gradient,createRadialGradient:gradient,
  measureText:s=>({width:String(s).length*13})
},{
  get(target,key){
    if(key in target)return target[key];
    if(typeof key==='symbol')return undefined;
    return (...args)=>{operations++;};
  }
});
const canvas={width:432,height:768,getContext:()=>canvasContext};
const sandbox={window:{},console};
vm.createContext(sandbox);
for(const file of ['motion-engine.js','motion-director.js']){
  vm.runInContext(readFileSync(new URL('../'+file,import.meta.url),'utf8'),sandbox,{filename:file,timeout:8000});
}
const engine=new sandbox.window.MotionEngine(canvas);
const director=sandbox.window.MotionDirector;
assert.ok(engine&&director,'Motion modules are loadable in browser-like context');
const allModes=Object.keys(director.MODE_LABELS);
assert.equal(allModes.length,15,'Keep every documented V3 scene mode under test');
const expected=['letter','phone','chase','room','street','dialogue','portrait','evidence','data','history','device','action','group','pair','reveal'];
assert.equal(expected.every(k=>allModes.includes(k)),true);
const duration=expected.length*1.5;
const plan={
  version:3,duration,seed:31,theme:'test',
  scenes:expected.map((mode,index)=>({
    index,mode,start:index*1.5,end:(index+1)*1.5,camera:'push',pose:{
      letter:'read',phone:'phone',chase:'run'
    }[mode]||'gesture',emotion:'focus',variant:2,secondaryVariant:3,
    metric:'50%',title:'СЦЕНА '+index,label:director.MODE_LABELS[mode],text:'test'
  }))
};
assert.equal(director.validate(plan),true,'Synthetic mode-complete plan validates');
engine.setOptions({duration,plan,captions:[]});
let people=[];
const originalHuman=engine.human.bind(engine);
engine.human=(time,options)=>{people.push(options);return originalHuman(time,options)};
for(const scene of plan.scenes){
  operations=0;people=[];
  assert.doesNotThrow(()=>engine.draw((scene.start+scene.end)/2),'Scene '+scene.mode+' renders');
  assert.ok(operations>40,scene.mode+' should draw real vector objects');
  assert.ok(people.length>0,scene.mode+' must include visible character action');
  if(scene.mode==='letter')assert.ok(people.some(x=>x.pose==='read'));
  if(scene.mode==='phone')assert.ok(people.some(x=>x.pose==='phone'));
  if(scene.mode==='chase')assert.ok(people.some(x=>x.pose==='run'));
  if(scene.mode==='dialogue'){
    assert.equal(people.length,2,'Two speakers should appear');
    assert.equal(people[0].variant,2,'Speaker one retains assigned outfit');
    assert.equal(people[1].variant,3,'Speaker two retains assigned outfit');
  }
}
// Regression: the director's chosen character action must reach the rig.
for(const [mode,pose,emotion,want] of [
  ['portrait','wave','happy','wave'],
  ['portrait','think','focus','think'],
  ['dialogue','wave','happy','wave'],
  ['street','run','surprise','run'],
  ['reveal','gesture','sad','gesture']
]){
  const short={
    version:3,duration:6,seed:20,theme:'test',
    scenes:[
      {index:0,mode:'room',start:0,end:3,camera:'push',pose:'type',emotion:'focus',variant:1,secondaryVariant:2,title:'Вступление',text:'Вступление'},
      {index:1,mode:'reveal',start:3,end:6,camera:'pull',pose:'gesture',emotion:'sad',variant:1,secondaryVariant:2,title:'Финал',text:'Финал'}
    ]
  };
  if(mode==='reveal')short.scenes[1]={...short.scenes[1],pose,emotion};
  else short.scenes[0]={...short.scenes[0],mode,pose,emotion};
  assert.equal(director.validate(short),true);
  engine.setOptions({duration:6,plan:short,captions:[]});
  people=[];
  const at=mode==='reveal'?4.5:1.5;
  assert.doesNotThrow(()=>engine.draw(at),mode+' '+pose+' renders');
  assert.ok(people.some(x=>x.pose===want),mode+' should animate '+want);
  if(mode==='reveal')assert.equal(people[0].emotion,'sad','A sad ending must not become happy');
}
// V8: eight stable wardrobe identities, eight environments, cinematic light and paired handshake animation.
assert.ok(director.version>=9,'Director retains V9 contract');
// V7 identity designs are more than different colors: body and face geometry vary.
const identities=Array.from({length:8},(_,i)=>engine.characterProfile(i));
assert.equal(identities.length,8);
assert.equal(new Set(identities.map(x=>x.shoulder)).size,8,'Every profile has a distinct shoulder silhouette');
assert.ok(new Set(identities.map(x=>x.jacket)).size>=4,'Different garment construction required');
assert.ok(new Set(identities.map(x=>x.detail)).size>=6,'Distinct face accessories required');
for(const x of identities){
 assert.ok(x.headX>.82&&x.headX<1.2&&x.headY>.88&&x.headY<1.2);
}
assert.deepEqual(JSON.parse(JSON.stringify(engine.characterProfile(1))),JSON.parse(JSON.stringify(engine.characterProfile(33))),'Identity wraps consistently');
for(const pose of ['wave','think','read','phone','run','handshake','point','gesture']){
 for(let look=0;look<8;look++){
  assert.doesNotThrow(()=>engine.human(1.25,{x:220,y:420,scale:.8,pose,variant:look,walk:1.4,
    P:{accent:'#ffd28a',secondary:'#5dcbdb'}}),'Pose '+pose+' on look '+look);
 }
}
for(let variant=0;variant<8;variant++){
  assert.doesNotThrow(()=>engine.human(1.2,{x:210,y:400,scale:1,pose:'walk',
    walk:1.2,variant,P:{accent:'#ebc37d',secondary:'#75d6c5'}}),'Rig look '+variant);
}
const allSets=['archive','cafe','workshop','office','home','alley','station','park'];
assert.equal(director.SETS.length,42,'Expanded named sets available');
for(const location of allSets){
 const P={accent:'#ebc37d',secondary:'#75d6c5',sky:'#101a2b',base:'#151b2a'};
 if(['alley','station','park'].includes(location)){
  assert.doesNotThrow(()=>engine.exterior(2.0,P,location),'Exterior '+location);
 }else assert.doesNotThrow(()=>engine.interior(2.0,P,location),'Interior '+location);
 assert.doesNotThrow(()=>engine.ambience(2.0,P,location),'Lights '+location);
 assert.doesNotThrow(()=>engine.foreground(2.0,P,location),'Depth '+location);
}
const locationStories=[
 ['Работники обсуждали контракт в офисе. Затем пришёл директор.','office'],
 ['Девочка вернулась домой в квартиру. Она открыла дверь.','home'],
 ['В ночном переулке началась погоня за героем. Он убежал.','alley'],
 ['Поезд прибыл на станцию и открыл двери. Пассажир вышел на перрон.','station'],
 ['Друзья гуляли в парке под деревьями. Потом они встретились.','park'],
 ['Разведчик нашёл документ в архиве. Началась история.','archive'],
 ['Друзья встретились в кафе и выпили кофе. Потом они поговорили.','cafe'],
 ['Программист работал в лаборатории. Он проверил робота.','laboratory']
];
for(const [story,set] of locationStories){
 const p=director.create(story,12);
 assert.equal(director.validate(p),true,'Location plan validated: '+set);
 assert.ok(p.scenes.some(x=>x.location===set),'Director missed named set: '+set);
 engine.setOptions({plan:p,duration:p.duration,captions:[]});
 for(const x of p.scenes)assert.doesNotThrow(()=>engine.draw((x.start+x.end)/2),'Narrative set render '+set);
}
const handshakePlan={version:3,duration:6,seed:123,theme:'people',scenes:[
  {index:0,mode:'dialogue',location:'cafe',start:0,end:3,camera:'push',pose:'handshake',emotion:'happy',
   variant:6,secondaryVariant:2,title:'Пожали руки',text:'Друзья пожали руки'},
  {index:1,mode:'reveal',location:'cafe',start:3,end:6,camera:'pull',pose:'gesture',emotion:'happy',
   variant:6,secondaryVariant:2,title:'Друзья',text:'И остались друзьями'}
]};
assert.equal(director.validate(handshakePlan),true);
engine.setOptions({duration:6,plan:handshakePlan,captions:[]});people=[];
assert.doesNotThrow(()=>engine.draw(1.5),'Handshake scene renders');
assert.equal(people.length,2,'Handshake has two real actors');
assert.equal(people[0].pose,'handshake');assert.equal(people[1].pose,'handshake');
assert.equal(people[0].facing,1);assert.equal(people[1].facing,-1);
assert.equal(people[0].variant,6);assert.equal(people[1].variant,2);
const scripted=director.create('Два старых друга встретились. Они пожали руки и улыбнулись. После этого они разговаривали за столом. Оба вспомнили свою дружбу.',18);
assert.ok(director.validate(scripted));
assert.ok(scripted.scenes.some(x=>x.pose==='handshake'&&x.mode==='pair'&&x.pair==='handshake'),'Script understands handshake');
assert.ok(scripted.scenes.every(x=>allSets.includes(x.location)),'Every scene has a recognized V6 set');
assert.ok(scripted.scenes.every(x=>x.variant===scripted.scenes[0].variant&&x.secondaryVariant===scripted.scenes[0].secondaryVariant),'Character identity stays stable across script scenes');
assert.notEqual(scripted.scenes[0].variant,scripted.scenes[0].secondaryVariant);
// V9 design regression: optional on-screen scene headers must be disabled by default.
const headerTest=director.create('Друзья встретились и поговорили. Они передали письмо друг другу. В конце выяснилась вся правда.',12);
const firstDialogue=headerTest.scenes.find(x=>x.mode==='dialogue');
assert.ok(firstDialogue,'Requires a talk scene to test label visibility');
engine.setOptions({duration:headerTest.duration,plan:headerTest,captions:[],showSceneLabels:false});
operations=0;engine.draw((firstDialogue.start+firstDialogue.end)/2);
const withoutLabels=operations;
engine.setOptions({showSceneLabels:true});
operations=0;engine.draw((firstDialogue.start+firstDialogue.end)/2);
assert.ok(operations>withoutLabels+4,'Manual opt-in must render the extra top header details');
engine.setOptions({showSceneLabels:false});
// V9: meaningful shot transitions, reusable buffer, correct actor continuity.
assert.deepEqual(Array.from(director.TRANSITIONS),['auto','cut','dissolve','slide','wipe']);
const continuity=director.create(
 'Учёный нашёл архивный документ. Он внимательно прочитал письмо и позвонил другу. В городе началась погоня. Затем они встретились и обменялись секретом.',18);
assert.equal(director.validate(continuity),true);
assert.ok(continuity.scenes.every((shot,i)=>i===0?shot.transition==='cut':director.TRANSITIONS.includes(shot.transition)));
assert.ok(continuity.scenes.some(x=>x.transition==='slide'),'Chase uses dynamic motion continuity');
assert.ok(continuity.scenes.some(x=>x.transition==='dissolve'),'Drama uses matching scene dissolve');
const faulty={...continuity,scenes:continuity.scenes.map(x=>({...x}))};faulty.scenes[1].transition='unknown';
assert.equal(director.validate(faulty),false,'Unsupported transition type must be rejected');
engine.setOptions({duration:continuity.duration,plan:continuity,transitionStyle:'dissolve',captions:[]});
const incoming=continuity.scenes[1];
const savedCanvas=engine.canvas,savedContext=engine.c;
engine._transitionBuffer={width:432,height:768,getContext:()=>canvasContext};
let captionCount=0;
const originalCaption=engine.caption.bind(engine);
engine.caption=(...args)=>{captionCount++;return originalCaption(...args)};
people=[];operations=0;captionCount=0;
engine.draw(incoming.start+.065);
assert.ok(people.length>=2,'During a dissolve both the incoming and outgoing actors must render');
assert.equal(engine.canvas,savedCanvas,'Original canvas must survive scratch rendering');
assert.equal(engine.c,savedContext,'Original context must be restored');
assert.equal(captionCount,1,'Subtitles must render once after compositing, not twice');
assert.ok(operations>65,'Composite should invoke actual drawing');
engine._transitionBuffer=null;
engine.caption=originalCaption;
engine.setOptions({transitionStyle:'auto'});
// V8 regression: real handoff, exchanged glances and reversible arm choreography.
const exchangeStory=[
 'Два старых друга встретились в кафе.',
 'Первый осторожно передал второму секретный конверт.',
 'Второй принял письмо и внимательно посмотрел на друга.',
 'После этого они долго разговаривали.',
 'Позже вместе раскрыли странную тайну.'
].join(' ');
const exchange=director.create(exchangeStory,17);
assert.equal(director.validate(exchange),true);
const handoff=exchange.scenes.find(s=>s.mode==='dialogue'&&s.pose==='handoff');
assert.ok(handoff,'Letter transfer must be a two-person interaction, not a solo letter shot');
assert.equal(handoff.location,'cafe','Actor exchange should inherit the preceding scene location');
assert.equal(handoff.shot,'two-shot','Transfer must show both actors and the object');
const midpoint=(handoff.start+handoff.end)/2;
engine.setOptions({duration:exchange.duration,plan:exchange,captions:[]});
for(const progress of [.015,.50,.965]){
 people=[];engine.draw(handoff.start+(handoff.end-handoff.start)*progress);
 assert.equal(people.length,2,'Two distinct protagonists must render during document exchange');
 assert.equal(people[0].pose,'handoff');assert.equal(people[1].pose,'handoff');
 assert.equal(people[0].facing,1);assert.equal(people[1].facing,-1);
 assert.equal(people[0].variant,handoff.variant);assert.equal(people[1].variant,handoff.secondaryVariant);
 assert.ok(people.every(x=>x.actionStrength>=0&&x.actionStrength<=1));
 if(progress===.015)assert.ok(people[0].actionStrength<.10,'Hands start near neutral');
 if(progress===.5)assert.ok(people[0].actionStrength>.95,'Hands meet at mid-scene');
 if(progress===.965)assert.ok(people[0].actionStrength<.12,'Hands finish near neutral');
}
assert.ok(Number.isFinite(midpoint));
const dialogueScene=exchange.scenes.find(s=>s.mode==='dialogue'&&s.pose!=='handoff');
if(dialogueScene){
 engine.setOptions({duration:exchange.duration,plan:exchange,voiceEnvelope:Array(500).fill(.8)});
 for(const fraction of [.26,.72]){
  people=[];engine.draw(dialogueScene.start+(dialogueScene.end-dialogueScene.start)*fraction);
  assert.equal(people.length,2);
  assert.equal(people[0].facing,1);assert.equal(people[1].facing,-1);
  if(fraction<.5){assert.ok(people[0].mouthOpen>.5);assert.equal(people[1].mouthOpen,0)}
  else{assert.equal(people[0].mouthOpen,0);assert.ok(people[1].mouthOpen>.5)}
 }
 engine.setOptions({voiceEnvelope:null});
}
// V4 narrative density: six semantic events in twelve seconds must not collapse to three shots.
const story='В старом архиве исследователь нашёл секретное письмо. Он прочитал записку и задумался. Затем позвонил своему другу. Два друга встретились в кафе и пожали руки. Внезапно за ними началась погоня. Наконец они раскрыли главную тайну.';
const beats=director.create(story,12);
assert.equal(director.validate(beats),true);
assert.ok(beats.scenes.length>=6,'Short stories need enough cuts for distinct events');
for(const mode of ['letter','phone','pair','chase','reveal'])
 assert.ok(beats.scenes.some(s=>s.mode===mode),'Required action was lost: '+mode);
assert.ok(beats.scenes.some(s=>s.mode==='pair'&&s.pair==='handshake'&&s.pose==='handshake'));
assert.equal(beats.scenes[0].mode,'evidence','Discovery must not look like reading');
assert.equal(beats.scenes[0].shot,'discovery');
assert.equal(beats.scenes[1].mode,'letter','Reading must follow the discovery');
assert.equal(beats.scenes[1].shot,'reading');
assert.notEqual(beats.scenes[0].shot,beats.scenes[1].shot,'Consecutive letter shots must be visually distinct');
assert.ok(beats.scenes.every(x=>typeof x.shot==='string'&&x.shot.length>2),'Every shot has an explicit framing type');
assert.ok(beats.scenes.every(s=>s.end-s.start>=1.35),'Minimum scene hold');
// Narration envelope: silence closes the mouth, real signal opens it.
const voiced=new Array(121).fill(0);for(let i=25;i<35;i++)voiced[i]=.9;
engine.setOptions({voiceEnvelope:voiced});
assert.equal(engine.speechOpenAt(.5),0,'Silence closes mouth');
assert.ok(engine.speechOpenAt(1.4)>.8,'Speech energy opens mouth');
assert.equal(engine.speechOpenAt(5.2),0,'Mouth closes after speech');
engine.setOptions({voiceEnvelope:null});
assert.equal(engine.speechOpenAt(1.4),null,'No voice means demo expression remains available');
engine.setOptions({voiceEnvelope:voiced,plan:beats,duration:beats.duration,captions:[]});
people=[];engine.draw((beats.scenes[1].start+beats.scenes[1].end)/2);
assert.ok(people.some(p=>Number.isFinite(p.mouthOpen)),'Speaking main actor receives decoded voice intensity');
engine.setOptions({voiceEnvelope:null});
const topics=[
  'Друзья встретились у дверей, сказали друг другу привет, затем услышали телефонный звонок.',
  'Историк нашёл в архиве старое секретное письмо, затем началась погоня.',
  'Компания получила доход 5000 рублей, продажи выросли на 40 процентов.',
  'Программист создал приложение и проверил, как работает его компьютер.'
];
const actual=topics.map(t=>{
  const p=director.create(t,18);
  assert.ok(director.validate(p),'Story plan validates');
  assert.equal(p.scenes.at(-1).mode,'reveal','Reveal only at ending');
  assert.ok(p.scenes.slice(0,-1).every(x=>x.mode!=='reveal'));
  engine.setOptions({plan:p,duration:p.duration});
  for(const shot of p.scenes)assert.doesNotThrow(()=>engine.draw((shot.start+shot.end)/2));
  return p.scenes.map(x=>x.mode).join(',');
});
assert.ok(new Set(actual).size>=3,'Different stories result in substantially different modes');
console.log('PASS V9: '+expected.length+' scene types render; character continuity, props and 4 topics verified');

// Dense programmatic montage: ensure short videos do not overallocate cuts.
const denseText=Array.from({length:18},(_,i)=>'Герой идёт по улице и видит нового знакомого '+(i+1)+'.').join(' ');
for(const duration of [6,8,12,30,36,45,60]){
 const p=director.create(denseText,duration);
 assert.ok(director.validate(p));
 assert.ok(p.scenes.length<=Math.min(18,Math.floor(duration/1.4)));
 assert.ok(p.scenes.every(s=>s.end-s.start>=1.3998&&s.text.trim()));
 assert.equal(p.scenes.at(-1).end,duration);
 if(duration>=30)assert.ok(p.scenes.length>=14,'Long stories should retain a dense montage');
}
console.log('PASS: duration-safe dense storyboards from 6 to 60 seconds');

// Expanded library: exercise every actual combination on the vector rig.
const M=sandbox.window.MotionEngine;
assert.equal(M.characterCount,32);assert.equal(M.actions.length,69);
assert.equal(Object.keys(M.environments).length,42);
const palette={accent:'#ffd28a',secondary:'#5dcbdb',sky:'#101a2b',base:'#151b2a',accentDark:'#e27942'};
for(let variant=0;variant<M.characterCount;variant++)for(const pose of M.actions){
 assert.doesNotThrow(()=>originalHuman(1.25,{x:216,y:430,scale:1,pose,variant,walk:1.4,actionPhase:.5,P:palette}),variant+' '+pose);
}
for(const id of Object.keys(M.environments)){
 if(allSets.includes(id))continue;
 assert.equal(engine.environment(1.2,palette,id),true,id);
}
for(const [story,pose,location] of [['В театре артист танцевал. Потом он улыбнулся.','dance','theatre'],['В гараже механик работал молотком. Затем он ушёл.','hammer','garage'],['В лесу фотограф фотографировал. Затем он вернулся.','camera','forest']]){
 const p=director.create(story,6);assert.ok(director.validate(p));assert.ok(p.scenes.some(x=>x.pose===pose));assert.ok(p.scenes.some(x=>x.location===location));
}
console.log('PASS: 2208 rig combinations and 42 procedural environments');

// Crowd choreography: bounded actor count, stable distinct identities, depth order and actual rig calls.
for(const [kind,count] of [['march',12],['audience',15],['queue',5],['meeting',6],['dance',8],['workers',8],['classroom',12],['crowd',12]]){
 const a=director.groupActors(kind,31,1,8,11,32),b=director.groupActors(kind,31,1.4,8,11,32);
 assert.equal(a.length,count);assert.equal(new Set(a.map(x=>x.variant)).size,count);
 assert.ok(a.every((x,i)=>i===0||x.y+x.scale*164>=a[i-1].y+a[i-1].scale*164));
 assert.deepEqual(a.map(x=>x.variant),b.map(x=>x.variant));
 assert.ok(a.every(x=>x.x>=46&&x.x<=386&&x.scale>=.4&&x.scale<=.65));
 assert.ok(a.some((x,i)=>x.time!==b[i].time&&x.walk!==b[i].walk));
 const p={version:3,duration:6,seed:31,scenes:[{index:0,start:0,end:3,mode:'group',group:kind,camera:'push',location:'square',variant:8,secondaryVariant:11,pose:'gesture',emotion:'focus'},{index:1,start:3,end:6,mode:'reveal',camera:'pull',location:'square',variant:8,secondaryVariant:11,pose:'gesture',emotion:'focus'}]};
 engine.setOptions({plan:p,duration:6,captions:[],transitionStyle:'cut'});people=[];engine.draw(1.5);assert.equal(people.length,count);
}
for(const [story,kind] of [['На площади толпа людей собралась. Потом все ушли.','crowd'],['В театре зрители аплодировали. Затем наступила тишина.','audience'],['На заводе бригада рабочих трудились. Потом они ушли.','workers']]){
 const p=director.create(story,6);assert.ok(p.scenes.some(s=>s.group===kind));
}
console.log('PASS: eight group choreographies, stable depth sorting and cast identities');

// Contact takes place between the hands. Wrist centers leave room for palms or the object.
for(const [kind,phrase] of [['high-five','Друзья дали пять'],['fist-bump','Они стукнулись кулаками'],['gift','Друг вручил ему подарок'],['key','Друг передал ключ'],['book-exchange','Друг передал книгу'],['tool-exchange','Мастер передал молоток'],['carry-together','Они вместе несли ящик'],['toast','Друзья чокнулись'],['tug','Они тянули канат'],['inspect-together','Они вместе рассматривали карту']]){
 const p=director.create(phrase+'. Потом ушли.',6);
 const selected=p.scenes.find(x=>x.pair===kind);assert.ok(selected,kind+' script routing');
 engine.setOptions({plan:p,duration:6,captions:[],transitionStyle:'cut'});people=[];
 engine.draw((selected.start+selected.end)/2);assert.equal(people.length,2,kind+' two actors');
 const a=director.pairTargets(kind,0),b=director.pairTargets(kind,.5),c=director.pairTargets(kind,1);
 assert.equal(a.strength,0);assert.equal(c.strength,0);assert.equal(b.strength,1);
 assert.ok(b.a.x<=b.b.x);assert.equal(b.a.y,b.b.y);
 const expectedGap={'high-five':6,'fist-bump':10,gift:18,key:18,'book-exchange':18,'tool-exchange':18}[kind];
 if(expectedGap!==undefined)assert.equal(b.b.x-b.a.x,expectedGap);
}
console.log('PASS: 10 new paired choreographies, contact phase and script routing');

{
 // Graphic edit continuity: the event clock and wrist targets must not jump
 // when the director cuts from a wide view to an optical insert.
 const continuity=director.create('В старом архиве историк прочитал письмо. На заводе рабочие трудились. В переулке он встретил незнакомца и передал ключ.',12);
 const pairShots=continuity.scenes.filter(s=>s.pair==='key');
 assert.equal(pairShots.length,2);
 const [wide,detail]=pairShots;
 assert.equal(wide.composition.detailPair,false);
 assert.equal(detail.composition.detailPair,true);
 assert.equal(wide.composition.eventStart,detail.composition.eventStart);
 assert.equal(wide.composition.eventEnd,detail.composition.eventEnd);
 const boundary=detail.start;
 const before=director.eventPhase(wide,boundary-.000001,1,'graphic');
 const after=director.eventPhase(detail,boundary,0,'graphic');
 assert.ok(Math.abs(before-after)<.00001);
 const aTarget=director.pairTargets('key',before),bTarget=director.pairTargets('key',after);
 assert.ok(Math.hypot(aTarget.a.x-bTarget.a.x,aTarget.a.y-bTarget.a.y)<.001);
 assert.ok(Math.abs(aTarget.strength-bTarget.strength)<.00001);
 assert.ok(director.cameraFrame(detail,.5,'graphic').scale>1.5);
 assert.ok(director.cameraFrame(wide,.5,'graphic').scale<1.04);
 engine.setOptions({characterStyle:'graphic',plan:continuity,duration:12,captions:[],transitionStyle:'cut'});
 for(const scene of continuity.scenes)for(let i=0;i<12;i++)assert.doesNotThrow(()=>engine.draw(scene.start+(scene.end-scene.start)*(i+.5)/12));
 engine.setOptions({characterStyle:'editorial'});
 console.log('PASS: graphic optical inserts, continuous event clock and 60 scene samples');

}
