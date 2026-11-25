export function narrativeMood(text,pose,interaction,mode){
 const s=String(text||'').toLowerCase();
 if(/испуг|ужас|страх|вздрог|отшат|отпрян|преслед|погон/.test(s)||pose==='recoil'||mode==='chase')return 'fear';
 if(/плач|расстро|груст|печал|потеря|горев/.test(s))return 'sad';
 if(/злост|гнев|крич|(?:^|[^а-яё])руга|сердит|разозл/.test(s))return 'angry';
 if(/удив|внезап|неожидан|секретн|потряс/.test(s))return 'surprise';
 if(/радос|улыб|счаст|сме|встретил.{0,15}друг|два друга|друзья|подар|пожали руки/.test(s)||['gift','handshake','high-five','fist-bump'].includes(interaction))return 'happy';
 if(['read','book','inspect','write','type','reach','camera','carry','lift','think'].includes(pose))return 'focus';
 return mode==='dialogue'?'speak':'neutral';
}
const moods={neutral:[.01,0,.02,.18],focus:[.09,.035,.04,.15],speak:[-.025,-.025,.03,.62],happy:[-.055,-.055,.045,.65],surprise:[-.085,-.06,.08,.42],fear:[-.10,-.09,.12,.55],sad:[.12,.075,-.035,.08],angry:[.06,.06,.06,.55]};
// Absolute-time irregular acting. No mutable random state: a seek or an
// offline export produces exactly the same performance at the same frame.
const unit=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=unit(x);return x*x*(3-2*x);};
function random(a,b){const x=Math.sin(a*127.1+b*311.7+19.19)*43758.5453;return x-Math.floor(x);}
export function blinkAt(t,variant=0){
 const seed=Number(variant)||0,period=4.4,phase=random(seed,19)*period,clock=Math.max(0,t)+phase,slot=Math.floor(clock/period);
 let value=0;
 for(let i=slot-1;i<=slot+1;i++){
  const centre=i*period+.55+random(seed,i)*3.0,d=clock-centre;
  value=Math.max(value,ease(1-Math.abs(d)/(d<0?.085:.145)));
  if(random(seed,i+83)>.82){const d2=d-.27;value=Math.max(value,.92*ease(1-Math.abs(d2)/(d2<0?.08:.13)));}
 }
 return value;
}
export function gazeAt(t,variant=0,mood='neutral'){
 const seed=Number(variant)||0,clock=Math.max(0,t)+random(seed,72)*1.8,slot=Math.floor(clock/1.8),u=ease((clock-slot*1.8)/.16);
 const amp=mood==='focus'?.035:mood==='fear'?.16:.09;
 const axis=k=>amp*((random(seed,slot-1+k)*2-1)*(1-u)+(random(seed,slot+k)*2-1)*u);
 return [axis(41),axis(93)*.55+(mood==='focus'?.11:0)];
}
export function emotionalBeat(mood,t,p,variant=0,speaking=false){
 const [h,c,shoulder,energy]=moods[mood]||moods.neutral,phase=(Number(variant)||0)*.71;
 const sway=Math.sin(t*1.45+phase)*.7+Math.sin(t*.73+phase*.47)*.3,nod=Math.sin(t*3.2+phase),breath=Math.sin(t*1.75+phase*.66);
 const progress=unit(p),attack=ease(progress/.20),release=ease((1-progress)/.28),envelope=.35+.65*attack*release;
 const dramatic=['fear','surprise','angry','sad'].includes(mood),g=dramatic?envelope:1;
 const smile=mood==='happy'?.32+.33*attack*release:0;
 const syllable=.60*Math.sin(t*9+phase)**2+.40*Math.sin(t*13.7+phase*.42)**2;
 const mouth=speaking?(.05+.31*syllable)*(.60+.40*Math.sin(t*2.3+phase)**2):0;
 return {head:[h*g+(speaking?.025*nod:.012*sway)*energy,.045*sway*energy,.024*nod*energy],chest:[c*g+.006*breath,.03*sway*energy,.015*nod*energy],shoulder:shoulder*g+.009*breath,blink:blinkAt(t,variant),smile,surprise:['surprise','fear'].includes(mood)?.55*g:0,sad:mood==='sad'?.5*g:0,anger:mood==='angry'?.6*g:0,mouth,gaze:gazeAt(t,variant,mood),asymmetry:.09*Math.sin(t*.83+phase)};
}
export function dramaticLighting(id,weather){
 const dark=['basement','alley','server-room','garage'].includes(id),warm=['archive','library','cafe'].includes(id),exterior=['station','bridge','mountain','beach','square','river','forest','park'].includes(id);
 return {key:dark||warm?1.12:1.03,hemi:dark?.74:warm?.81:.92,fill:dark?.72:warm?.84:.91,rim:dark?1.28:warm?1.13:1.07,env:dark?.19:warm?.23:.28,keyPos:exterior?[-4.7,7.2,3.1]:dark?[-3,4,2.2]:[-3.8,4.6,2.6],fillPos:[3.8,2.8,4.2],rimPos:[1.8,3.7,-4.4],practicalPos:warm?[1.6,1.8,-1.8]:[2.1,2.3,-3.7],practical:['rain','storm'].includes(weather)?1.7:warm?3:2};
}
