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
export function emotionalBeat(mood,t,p,variant=0,speaking=false){
 const [h,c,shoulder,energy]=moods[mood]||moods.neutral,phase=(Number(variant)||0)*.71,sway=Math.sin(t*1.45+phase),nod=Math.sin(t*3.2+phase),pulse=Math.sin(Math.PI*Math.max(0,Math.min(1,p))),g=['fear','surprise','angry','sad'].includes(mood)?.5+.5*pulse:1;
 return {head:[h*g+(speaking?.025*nod:.012*sway)*energy,.045*sway*energy,.024*nod*energy],chest:[c*g,.03*sway*energy,.015*nod*energy],shoulder:shoulder*g,blink:Math.pow(Math.max(0,Math.cos(t*1.45+phase)),90),smile:mood==='happy'?.65:0,surprise:['surprise','fear'].includes(mood)?.55*g:0,sad:mood==='sad'?.5:0,anger:mood==='angry'?.6:0,mouth:speaking?.15+.30*Math.pow(Math.sin(t*9+phase),2):0};
}
export function dramaticLighting(id,weather){
 const dark=['basement','alley','server-room','garage'].includes(id),warm=['archive','library','cafe'].includes(id),exterior=['station','bridge','mountain','beach','square','river','forest','park'].includes(id);
 return {key:dark||warm?1.12:1.03,hemi:dark?.74:warm?.81:.92,fill:dark?.72:warm?.84:.91,rim:dark?1.28:warm?1.13:1.07,env:dark?.19:warm?.23:.28,keyPos:exterior?[-4.7,7.2,3.1]:dark?[-3,4,2.2]:[-3.8,4.6,2.6],fillPos:[3.8,2.8,4.2],rimPos:[1.8,3.7,-4.4],practicalPos:warm?[1.6,1.8,-1.8]:[2.1,2.3,-3.7],practical:['rain','storm'].includes(weather)?1.7:warm?3:2};
}
