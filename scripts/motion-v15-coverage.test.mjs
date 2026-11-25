// V15 deterministic offline story coverage QA. No audio, TTS, APIs or paid services.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const scope={window:{},console};vm.createContext(scope);
vm.runInContext(readFileSync(new URL('../motion-director.js',import.meta.url),'utf8'),scope,{filename:'motion-director.js'});
const D=scope.window.MotionDirector;
assert.equal(D.version,16);
const cases=[
 ['dialogue','Они молча сидели в кафе',0,'two-shot'],
 ['dialogue','Они молча сидели в кафе',1,'reaction'],
 ['dialogue','Они молча сидели в кафе',2,'reverse'],
 ['dialogue','Он спросил друга, куда идти',0,'reverse'],
 ['dialogue','Она внимательно слушала собеседника',0,'reaction'],
 ['dialogue','Он передал товарищу секретный конверт',2,'two-shot'],
 ['dialogue','Они пожали руки',1,'two-shot'],
 ['phone','Он увидел новое сообщение на экране',0,'insert'],
 ['phone','Внезапно зазвонил телефон',0,'over-shoulder'],
 ['chase','Он оглянулся, услышав шаги',0,'reaction'],
 ['chase','Вдали тянулась длинная улица',0,'wide'],
 ['chase','За ним началась погоня',0,'tracking']
];
for(const [mode,text,index,expected] of cases)
 assert.equal(D.shotFor(mode,text,index,''),expected,mode+' / '+text);
const original=Array.from({length:6},(_,i)=>({
 index:i,mode:'dialogue',location:'cafe',camera:'push',shot:'two-shot',
 pose:i===3?'handshake':'gesture',emotion:'focus',variant:4,secondaryVariant:7,
 title:'Друзья',text:'История',start:i*2,end:(i+1)*2
}));
const plan=JSON.parse(JSON.stringify(original));
D.composeShots(plan,23);
for(let i=0;i<plan.length;i++){
 assert.equal(plan[i].pose,original[i].pose,'Acting cannot change for visual variety');
 assert.equal(plan[i].mode,original[i].mode,'Scene meaning must remain');
 assert.equal(plan[i].start,original[i].start,'Timing must remain stable');
 assert.equal(plan[i].variant,4,'Lead actor must remain identifiable');
 assert.equal(plan[i].secondaryVariant,7,'Second actor must stay identifiable');
 assert.ok(Math.abs(plan[i].composition.horizontal)<=12,'Two-shot safe framing');
}
assert.ok(new Set(plan.map(x=>x.shot)).size>=2,'Repeated talk scenes need more than one camera setup');
assert.equal(plan[3].pose,'handshake','Physical contact must remain untouched');
const example='Друзья встретились в кафе и начали разговор. Один спросил про поезд. Второй внимательно слушал. Они пожали руки. В конце раскрыли тайну.';
const story=D.create(example,18);
assert.ok(D.validate(story),'Generated story must have intact ordered scenes');
assert.ok(story.scenes.some(x=>x.mode==='dialogue'),'Story needs dialoguing actors');
assert.equal(JSON.stringify(story),JSON.stringify(D.create(example,18)),'Director should be stable for the same text');
assert.equal(story.scenes.at(-1).mode,'reveal');
console.log('V15 COVERAGE QA PASS: 12 semantic coverage cases, actor continuity, two-person choreography and timeline.');

// Set continuity: spoken references do not teleport actors; actual travel does.
const locationContinuityCases=[
  [
    "Друзья встретились в кафе. Он спросил про поезд. Она кивнула.",
    [
      "cafe",
      "cafe",
      "cafe"
    ]
  ],
  [
    "Друзья встретились в кафе. Он спросил про поезд. Затем они приехали на вокзал.",
    [
      "cafe",
      "cafe",
      "station"
    ]
  ],
  [
    "Друзья встретились в офисе. Она сказала, что ждёт письмо. Он кивнул.",
    [
      "office",
      "office",
      "office"
    ]
  ],
  [
    "Они разговаривали в кафе. Он спросил про поезд в кафе. Она кивнула.",
    [
      "cafe",
      "cafe",
      "cafe"
    ]
  ]
];
for(const [text,expected] of locationContinuityCases){
 const p=D.create(text,6);
 assert.ok(D.validate(p));
 assert.deepEqual(Array.from(p.scenes,s=>s.location),expected,text);
}
console.log('SET CONTINUITY QA PASS: office/cafe, spoken references, real travel.');

 // V17: evaluate the actual rig's foot cycle and prop translation on a lightweight canvas.
 vm.runInContext(readFileSync(new URL('../motion-engine.js',import.meta.url),'utf8'),scope,{filename:'motion-engine.js'});
 const E=scope.window.MotionEngine;
 for(const running of [false,true]){
  let flightSamples=0;
  for(let i=0;i<1000;i++){
   const phase=i/1000,a=E.stepCycle(phase,running),b=E.stepCycle(phase+.5,running),next=E.stepCycle(phase+.001,running);
   assert.ok(Number.isFinite(a.x)&&a.lift>=0);
   if(!a.stance&&!b.stance)flightSamples++;
   if(a.stance)assert.equal(a.lift,0,'Support foot must stay on the ground plane');
   assert.ok(Math.abs(a.x-next.x)<.6&&Math.abs(a.lift-next.lift)<.3,'Gait must not jump at the loop boundary');
  }
  if(running)assert.ok(flightSamples>=120&&flightSamples<=200,'Running needs a brief flight phase');
  else assert.equal(flightSamples,0,'Walking needs ground contact throughout the cycle');
 }
 const translations=[];
 const gradient=()=>({addColorStop(){}});
 const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
  translate:(x,y)=>translations.push([x,y])},{get:(o,k)=>k in o?o[k]:()=>{}});
 const engine=new E({getContext:()=>ctx});
 const P={accent:'#eeaa88',secondary:'#88aaee'};
 for(const pose of ['phone','read']){
  const positions=[];
  for(const strength of [0,.5,1]){
   translations.length=0;engine.human(.4,{pose,actionStrength:strength,P});
   positions.push(translations.at(-2)[1]); // prop transform immediately before the head
  }
  assert.ok(positions[0]>positions[1]&&positions[1]>positions[2],'Prop must follow eased wrist movement: '+pose);
  assert.ok(positions[0]-positions[2]>30,'Prop must move with the hands: '+pose);
 }
 console.log('V17 MOTION QA PASS: 2000 gait samples, 6 attached-prop poses.');

 // V18: test actual world-space wrist positions for every identity and both contact poses.
 let maxContactGap=0;
 for(let variant=0;variant<8;variant++)for(const pose of ['handoff','handshake'])for(let i=0;i<=20;i++){
  const target={x:216,y:518+3*Math.sin(i)};
  const opts={scale:.91,pose,actionStrength:1,actionPhase:.5,contactTarget:target,P};
  const a=engine.human(i/10,{...opts,x:129,y:464,variant,facing:1}).wrist;
  const b=engine.human(i/10,{...opts,x:303,y:468,variant:(variant+3)%8,facing:-1}).wrist;
  maxContactGap=Math.max(maxContactGap,Math.hypot(a.x-b.x,a.y-b.y));
  assert.ok(Math.hypot(a.x-target.x,a.y-target.y)<1e-6);
  assert.ok(Math.hypot(b.x-target.x,b.y-target.y)<1e-6);
 }
 assert.ok(maxContactGap<1e-6,'Mirrored hand contact must not leave a visible gap');
 console.log('V18 CONTACT QA PASS: 336 synchronized wrist pairs.');

 // V19: verify all rig identities, action silhouettes and emotions against Canvas calls.
 let gradients=0,drawCalls=0;
 const countedGradient=()=>{gradients++;return {addColorStop(){}}};
 const detailedContext=new Proxy({createLinearGradient:countedGradient,createRadialGradient:countedGradient},
  {get:(o,k)=>k in o?o[k]:()=>{drawCalls++}});
 const detailedEngine=new E({getContext:()=>detailedContext});
 let tested=0;
 for(let variant=0;variant<8;variant++)
  for(const pose of ['gesture','read','phone','wave','walk','run','handshake','handoff','nod','listen','recoil','celebrate','point','think','type'])
   for(const emotion of ['happy','sad','angry','surprise','focus']){
    const before=gradients;
    const result=detailedEngine.human(.7,{variant,pose,emotion,walk:.35,actionStrength:.8,actionPhase:.5,P});
    assert.ok(Number.isFinite(result.wrist.x)&&Number.isFinite(result.wrist.y));
    assert.ok(gradients-before>=20,'Every character should have material and facial shading');
    tested++;
   }
 assert.equal(tested,600);
 assert.ok(drawCalls>200000);
 console.log('V19 DETAIL QA PASS: 600 identity/action/emotion combinations.');

 // V20: all environmental detail layers must draw independently and stay deterministic.
 const envOps=[];
 const envCtx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{
  get:(o,k)=>k in o?o[k]:(...args)=>envOps.push([k,...args]),
  set:(o,k,v)=>{envOps.push(['set',k,v]);o[k]=v;return true;}
 });
 const envEngine=new E({getContext:()=>envCtx});
 const envSignatures=[];
 for(const kind of ['archive','cafe','home','office','workshop','alley','station','park']){
  const snapshot=t=>{envOps.length=0;assert.equal(envEngine.setDetail(t,P,kind),true);
   assert.ok(envOps.length>=15);return JSON.stringify(envOps);};
  const a=snapshot(.5),b=snapshot(.5),later=snapshot(2.5);
  assert.equal(a,b,'Background details must render deterministically');
  if(['cafe','office','workshop','alley','park'].includes(kind))
   assert.notEqual(a,later,'Expected independent environmental motion: '+kind);
  envSignatures.push(a);
 }
 assert.equal(new Set(envSignatures).size,8);
 assert.equal(envEngine.setDetail(0,P,'unknown'),false);
 // An indoor story ending must still render the established indoor location.
 const remembered=D.create('Друзья встретились в кафе. Он спросил про поезд. Она кивнула.',6);
 const calledSets=[];
 const oldInterior=envEngine.interior.bind(envEngine);
 envEngine.interior=(t,p,kind)=>{calledSets.push(kind);return oldInterior(t,p,kind);};
 envEngine.setOptions({plan:remembered,duration:6,captions:[],transitionStyle:'cut'});
 envEngine.draw(5.5);
 assert.equal(calledSets.at(-1),'cafe');
 console.log('V20 WORLD QA PASS: 8 distinct deterministic environments, 5 animated layers and final-shot set continuity.');

 // V21: batching keeps every grain fleck but reduces canvas paint calls.
 const grainOps=[];
 const grainContext=new Proxy({}, {get:(o,k)=>(...args)=>grainOps.push([k,...args])});
 const grainCanvas={width:432,height:768,getContext:()=>grainContext};
 const fastEngine=new E(grainCanvas);
 fastEngine.grain(.4);
 assert.equal(grainOps.filter(x=>x[0]==='rect').length,150);
 assert.equal(grainOps.filter(x=>x[0]==='fill').length,2);
 fastEngine._transitionBuffer={width:432,height:768};
 fastEngine.setResolution(1080,1920);
 assert.equal(grainCanvas.width,1080);
 assert.equal(grainCanvas.height,1920);
 assert.equal(fastEngine._transitionBuffer,null,'Old low-resolution transition must be released');
 console.log('V21 RASTER QA PASS: 150 flecks / 2 paints, native Full HD resize.');

 // V22: synthetic frame defects and genuine pixel movement.
 vm.runInContext(readFileSync(new URL('../motion-quality.js',import.meta.url),'utf8'),scope,{filename:'motion-quality.js'});
 const Q=scope.window.MotionQuality;
 function syntheticFrame(fn){
  const w=144,h=256,data=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set([...fn(x,y),255],(y*w+x)*4);
  return Q.sampleFrame(data,w,h);
 }
 const black=syntheticFrame(()=>[0,0,0]),white=syntheticFrame(()=>[255,255,255]);
 const flat=syntheticFrame(()=>[80,80,80]);
 const validFrame=syntheticFrame((x,y)=>[x,y,120]),moved=syntheticFrame((x,y)=>[x+10,y,120]);
 assert.ok(black.blank&&white.blank);
 assert.ok(flat.flat&&!flat.blank);
 assert.ok(!validFrame.blank&&!validFrame.flat);
 assert.equal(Q.frameDelta(validFrame,validFrame),0);
 assert.ok(Q.frameDelta(validFrame,moved)>3);
 assert.equal(Q.sampleTimes(0,4).length,5);
 assert.ok(Q.sampleTimes(0,4).every(t=>t>0&&t<4));
 console.log('V22 QA PASS: black, white, flat, frozen, moving frames and five-point sampling.');

 // V23: recovery must be bounded and preserve original narrative/timing.
 const source=D.create('Друзья встретились в кафе. Они передали конверт. Потом ушли.',8);
 const before=JSON.stringify(source);let attempts=0;
 const recovered=Q.repair(source,{},p=>{
  attempts++;
  const ok=p.scenes[0].qaFallback===true;
  return {ok,errors:ok?[]:['Ошибка отрисовки сцены 1']};
 });
 assert.equal(attempts,2);assert.ok(recovered.report.ok);
 assert.equal(recovered.repairs.length,1);
 assert.equal(JSON.stringify(source),before);
 assert.ok(D.validate(recovered.plan));
 for(let i=0;i<source.scenes.length;i++){
  const a=source.scenes[i],b=recovered.plan.scenes[i];
  for(const key of ['start','end','text','mode','pose','variant','secondaryVariant','location'])assert.equal(a[key],b[key]);
  if(i>0)assert.equal(JSON.stringify(a),JSON.stringify(b));
 }
 const failed=Q.repair(source,{},()=>({ok:false,errors:['Пустой кадр в сцене 1']}));
 assert.equal(failed.plan,source);assert.equal(failed.attempts,2);assert.equal(failed.report.ok,false);
 const clean=Q.repair(source,{},()=>({ok:true,errors:[]}));
 assert.equal(clean.plan,source);assert.equal(clean.attempts,1);
 const invalid={...source,duration:100};
 assert.equal(Q.repair(invalid,{},()=>({ok:false,errors:['Ошибка отрисовки сцены 1']})).attempts,1);
 console.log('V23 REPAIR QA PASS: retry, rollback, no-op, invalid timeline and narrative preservation.');
