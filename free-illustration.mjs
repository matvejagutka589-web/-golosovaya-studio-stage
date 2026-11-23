// Studio original illustrated storyboards: self-hosted SVG + FFmpeg, no API,
// weights, external downloads or model fees. These are NOT historical photos.
import {writeFile,rm,stat} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import path from 'node:path';
const W=720,H=1280;
const colors=[
 ['#041522','#08283a','#29c9db','#f4b870'],['#111528','#303047','#ffd18a','#ee5f42'],
 ['#091c2c','#164050','#73dbe4','#f5a358'],['#120f24','#402438','#f39c68','#e9c87d'],
 ['#061d28','#1d4053','#a1e9df','#ffa458'],['#101c2d','#344453','#ffce83','#ff8263'],
 ['#091b2b','#263a47','#b1dee2','#e9ad59'],['#16182b','#33414b','#f6b66a','#e8dbb0']
];
const seeded=(i,n)=>{const a=Math.sin((i+1)*412.333+(n+1)*78.233)*43758.5453;return a-Math.floor(a)};
export function illustrationKind({topic='',hint='',index=0,kind='auto'}={}){
 const valid=['capsule','cockpit','portrait','rocket','orbit','reentry','parachute','earth','train','city','crowd','document'];
 if(kind!=='auto'){if(!valid.includes(kind))throw Error('Неизвестная тема иллюстрации');return kind;}
 const rawHint=String(hint||'').trim().toLowerCase(),t=String(topic||'').toLowerCase();
 // A generic archive search by a famous person's name is not a scene action.
 // Fall back to the scene's editorial sequence instead of repeating portraits.
 const h=/^(?:yuri(?:y)? gagarin|юрий гагарин|гагарин|stalin|сталин|ussr|ссср|soviet history)$/.test(rawHint)
  ?'':rawHint;
 if(/parachut|парашют|eject|катапульт/.test(h))return 'parachute';
 if(/reentry|entry|plasma|плазм|спуск|return|возвращ|нагрев/.test(h))return 'reentry';
 if(/rocket|launch|ракета|старт|взлет|взлёт/.test(h))return 'rocket';
 if(/\bcockpit\b|inside (?:the )?(?:ship|capsule)|interior|кабин|внутри корабл/.test(h))return 'cockpit';
 if(/capsule|spacecraft|\bship\b|vostok|корабл|капсул|восток/.test(h))return 'capsule';
 if(/\borbit\b|орбит/.test(h))return 'orbit';
 if(/\bearth\b|земл/.test(h))return 'earth';
 if(/\bspace\b|космос/.test(h))return 'orbit';
 if(/portrait|face|man|woman|cosmonaut|гагарин|космонавт|лицо|портрет|человек/.test(h))return 'portrait';
 if(/train|rail|поезд|вокзал|железнодорож/.test(h))return 'train';
 if(/crowd|people|похороны|толпа|митинг/.test(h))return 'crowd';
 if(/letter|file|paper|document|документ|секрет|письмо/.test(h))return 'document';
 if(/city|building|street|город|улица|москва/.test(h))return 'city';
 if(/гагарин|космос|vostok|космонавт|space|rocket/i.test(t))
   return ['capsule','portrait','rocket','orbit','reentry','cockpit','parachute','earth'][index%8];
 if(/поезд|вокзал|железн|train|rail/.test(t))return ['train','city','portrait','train'][index%4];
 if(/сталин|похорон|crowd|митинг|ussr|ссср/.test(t))return ['crowd','portrait','city','document'][index%4];
 return ['city','portrait','crowd','document','train','city'][index%6];
}
function stars(index,palette){
 let data='';
 for(let i=0;i<82;i++){
  const x=(20+seeded(index,i*3)*680).toFixed(1),y=(seeded(index,i*3+1)*1120).toFixed(1);
  const r=(seeded(index,i*3+2)*2.4+.35).toFixed(2);
  data+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+palette[2]+'" opacity="'+(.12+.5*seeded(index,i*7)).toFixed(2)+'"/>';
 }
 return data;
}
function particles(index,palette){
 let s='';
 for(let j=0;j<16;j++){
  const x=(seeded(index+12,j*2)*720).toFixed(1),y=(220+seeded(index+12,j*2+1)*860).toFixed(1);
  s+='<line x1="'+x+'" y1="'+y+'" x2="'+(Number(x)-20).toFixed(1)+'" y2="'+(Number(y)+80).toFixed(1)+'" stroke="'+palette[2]+'" stroke-width="'+(1+j%2)+'" opacity=".10"/>';
 }
 return s;
}
const craft=({x=360,y=670,scale=1,fire=false}={})=>
 '<g transform="translate('+x+' '+y+') scale('+scale+')">'+
 (fire?'<path d="M-38 176 Q-110 370 0 440 Q105 365 38 176Z" fill="url(#flame)" opacity=".9"/><path d="M-18 170 Q-40 295 0 355 Q40 295 18 170Z" fill="#fff3bd" opacity=".9"/>':'')+
 '<path d="M0-275 Q-112-110-92 116 L-92 166 L92 166 L92 116 Q112-110 0-275Z" fill="url(#metal)" stroke="#ffe0ad" stroke-width="4"/>'+
 '<path d="M0-275 Q-50-140-40 159 L-84 160 Q-96-135 0-275Z" fill="#d6edf0" opacity=".25"/>'+
 '<rect x="-92" y="25" width="184" height="16" rx="7" fill="#1e4a61" opacity=".83"/>'+
 '<circle cy="-61" r="54" fill="#081f36" stroke="#f5ce96" stroke-width="11"/><circle cx="-12" cy="-75" r="29" fill="#4aaed1" opacity=".34"/>'+
 '<path d="M-90 86 L-160 170 L-92 151Z M90 86 L160 170 L92 151Z" fill="#df986c" stroke="#f4d09a" stroke-width="4"/>'+
 '</g>';
function earth(p,index){
 return '<g><circle cx="380" cy="1030" r="590" fill="url(#planet)" stroke="'+p[2]+'" stroke-width="5" opacity=".95"/>'+
 '<path d="M0 830 C120 790 185 910 310 855 S550 750 720 870" fill="none" stroke="#67d5c6" stroke-width="76" opacity=".12"/>'+
 '<path d="M-100 990 Q190 950 240 1100 T680 990" fill="none" stroke="#84decf" stroke-width="94" opacity=".14"/>'+
 '<circle cx="380" cy="1030" r="599" fill="none" stroke="'+p[2]+'" stroke-width="27" opacity=".07"/></g>';
}
function capsule(p){
 return '<g transform="translate(355 710) rotate(-12)">'+
 '<ellipse rx="246" ry="312" fill="'+p[2]+'" opacity=".09"/>'+
 '<path d="M0-314 C-122-285-185-180-179-35 C-181 130-110 270 0 303 C110 270 181 130 179-35 C185-180 122-285 0-314Z" fill="url(#metal)" stroke="#e5b38e" stroke-width="7"/>'+
 '<path d="M0-295 C-70-265-121-110-116 32 C-115 144-49 242 0 278" fill="none" stroke="#f9e0b8" stroke-width="36" opacity=".13"/>'+
 '<circle cy="-70" r="112" fill="#06192b" stroke="#d7c6a1" stroke-width="22"/>'+
 '<circle cx="-19" cy="-94" r="73" fill="url(#glass)" stroke="#59dce1" stroke-width="3"/>'+
 '<path d="M-155 113 Q0 186 155 113" fill="none" stroke="#06243a" stroke-width="24" opacity=".8"/>'+
 '<path d="M-155 164 Q0 237 155 164" fill="none" stroke="#e8ccaa" stroke-width="5" opacity=".6"/>'+
 '</g>';
}
function cockpit(p){
 return '<path d="M0 1280 L0 320 Q360-10 720 320 L720 1280Z" fill="#06111e" stroke="#d4bd93" stroke-width="15"/>'+
 '<ellipse cx="360" cy="510" rx="280" ry="245" fill="url(#glass)" stroke="#b9aa88" stroke-width="31"/>'+
 '<circle cx="360" cy="690" r="310" fill="url(#planet)" opacity=".95"/>'+
 '<path d="M100 735 Q362 320 620 735" fill="none" stroke="#60d8e3" stroke-width="20" opacity=".48"/>'+
 '<path d="M-20 1090 Q310 770 740 1090 L720 1280 L0 1280Z" fill="#183b50" stroke="#f3ca90" stroke-width="11"/>'+
 '<rect x="150" y="1040" width="420" height="135" rx="24" fill="#091827" stroke="#e8bc80" stroke-width="6"/>'+
 '<circle cx="255" cy="1110" r="40" fill="#144359" stroke="#5fd4e1" stroke-width="5"/>'+
 '<path d="M230 1120 L255 1080 L278 1120" fill="none" stroke="#e6c98e" stroke-width="7"/>'+
 '<circle cx="455" cy="1110" r="40" fill="#164257" stroke="#59c7cb" stroke-width="5"/>'+
 '<path d="M445 1095 L455 1125 L474 1094" fill="none" stroke="#ead2aa" stroke-width="6"/>'+
 '<path d="M360 850 L360 1030" stroke="#b8b5a0" stroke-width="14" opacity=".35"/>';
}
function person(p){
 return '<g transform="translate(360 770)">'+
 '<ellipse cy="366" rx="293" ry="210" fill="url(#metal)" stroke="#f1c891" stroke-width="6"/>'+
 '<path d="M-286 392 Q-250 102-105 109 Q0 170 105 109 Q250 102 286 392" fill="#9a544b" stroke="#f1d2a8" stroke-width="9"/>'+
 '<rect x="-72" y="126" width="144" height="88" rx="24" fill="#173449" stroke="#f1c891" stroke-width="6"/>'+
 '<ellipse cy="-95" rx="162" ry="205" fill="#ebc18f" stroke="#fff3cf" stroke-width="14"/>'+
 '<ellipse cy="-87" rx="125" ry="164" fill="url(#glass)" stroke="#17455a" stroke-width="13"/>'+
 '<path d="M-112-135 Q0-231 108-142 Q0-119-112-135Z" fill="#c1f2ee" opacity=".2"/>'+
 '<path d="M-62-12 Q0 34 67-12" fill="none" stroke="#b2e4e1" stroke-width="11" opacity=".24"/>'+
 '<circle cx="104" cy="122" r="22" fill="#e7d3a2" opacity=".85"/>'+
 '</g>';
}
function chute(p){
 let ropes='';
 for(const x of [150,220,290,360,430,500,570])ropes+='<path d="M'+x+' 428 L360 857" fill="none" stroke="#edcf9e" stroke-width="2" opacity=".72"/>';
 return '<path d="M125 440 Q360 55 595 440 Q360 405 125 440Z" fill="url(#canopy)" stroke="#ffe6b5" stroke-width="5"/>'+
 '<path d="M125 440 Q192 176 264 428 M264 428 Q320 155 360 424 M360 424 Q432 146 456 428 M456 428 Q534 195 595 440" fill="none" stroke="#0d3652" stroke-width="6" opacity=".65"/>'+ropes+
 '<circle cx="360" cy="881" r="25" fill="#e8d5b0"/>'+
 '<path d="M338 919 L382 919 L393 1010 L327 1010Z M340 985 L295 1067 M383 985 L423 1067 M337 936 L288 955 M385 936 L430 967" fill="none" stroke="#f0dcc0" stroke-width="18" stroke-linecap="round"/>'+
 '<path d="M260 1009 Q355 1050 459 993" fill="none" stroke="'+p[2]+'" stroke-width="3" opacity=".3"/>';
}
function skyline(p){
 let s='<path d="M0 1070 L720 1070 L720 1280 L0 1280Z" fill="#061928"/>';
 for(let j=0;j<15;j++){
  const x=j*57-40,height=190+Math.floor(seeded(j,4)*340),y=1070-height;
  s+='<rect x="'+x+'" y="'+y+'" width="'+(40+(j%3)*12)+'" height="'+height+'" fill="'+(j%2?'#122d3d':'#193749')+'"/>';
  for(let k=0;k<7;k++)s+='<rect x="'+(x+11+(k%2)*17)+'" y="'+(y+18+Math.floor(k/2)*47)+'" width="7" height="16" fill="'+p[3]+'" opacity="'+(.22+.18*(k%2))+'"/>';
 }
 return s+'<path d="M0 1080 L720 1080" stroke="'+p[2]+'" stroke-width="4" opacity=".5"/>';
}
function crowd(p){
 let s=skyline(p);
 for(let j=0;j<16;j++){
  const x=35+j*46+seeded(j,3)*12,y=875+j%4*43,scale=.5+(j%5)*.17;
  s+='<g transform="translate('+x+' '+y+') scale('+scale+')"><circle cy="-65" r="40" fill="#111d30" stroke="#475c66" stroke-width="3"/>'+
  '<path d="M-72 80 Q-95-30-36-25 Q0-7 36-25 Q95-30 72 80Z" fill="'+(j%3?'#192b39':'#2d3a46')+'" stroke="#526670" stroke-width="2"/></g>';
 }
 return s;
}
function train(p){
 return '<path d="M0 1190 L720 1190 M65 1190 L326 565 M650 1190 L405 565" fill="none" stroke="'+p[3]+'" stroke-width="8" opacity=".75"/>'+
 '<path d="M150 1190 L340 565 M550 1190 L393 565" fill="none" stroke="#e6d2a5" stroke-width="3" opacity=".54"/>'+
 '<g transform="translate(355 685)"><path d="M-125-320 Q0-380 125-320 L142 250 L-142 250Z" fill="url(#metal)" stroke="#f6d6a1" stroke-width="7"/>'+
 '<rect x="-96" y="-270" width="192" height="176" rx="22" fill="#0d2c46" stroke="#78c6cf" stroke-width="5"/>'+
 '<path d="M-40-270 L-65-94" stroke="#a9dfdf" stroke-width="7" opacity=".4"/>'+
 '<rect x="-115" y="92" width="230" height="35" rx="12" fill="#c58c6b"/>'+
 '<circle cx="-87" cy="186" r="22" fill="#fff0c1"/><circle cx="87" cy="186" r="22" fill="#fff0c1"/>'+
 '<path d="M-135 245 L135 245" stroke="#eea56b" stroke-width="15"/></g>';
}
function papers(p){
 let s='';
 for(let i=0;i<3;i++){
  const rot=[-16,9,-3][i],x=[115,265,170][i],y=[420,560,480][i];
  s+='<g transform="translate('+x+' '+y+') rotate('+rot+')"><rect width="400" height="505" rx="10" fill="#e3ceaa" stroke="#fff1d0" stroke-width="7"/>'+
  '<rect x="52" y="65" width="290" height="13" fill="#263744" opacity=".45"/>';
  for(let k=0;k<8;k++)s+='<rect x="52" y="'+(110+k*41)+'" width="'+(220+(k%3)*25)+'" height="8" fill="#173042" opacity=".16"/>';
  s+='<circle cx="286" cy="410" r="38" fill="#b14e48" opacity=".55"/></g>';
 }
 return s;
}
function content(kind,p,index){
 switch(kind){
  case 'rocket':return '<path d="M0 1005 Q360 760 720 1025 L720 1280 L0 1280Z" fill="#203749" opacity=".55"/>'+craft({x:370,y:665,scale:1.08,fire:true});
  case 'capsule':return capsule(p);
  case 'cockpit':return cockpit(p);
  case 'orbit':return earth(p,index)+
   '<path d="M35 565 C190 320 522 350 690 595" fill="none" stroke="'+p[3]+'" stroke-width="4" stroke-dasharray="8 18" opacity=".6"/>'+craft({x:540,y:505,scale:.34});
  case 'earth':return '<circle cx="340" cy="870" r="508" fill="url(#planet)" stroke="'+p[2]+'" stroke-width="8"/>'+
   '<path d="M70 810 Q210 685 300 760 T530 835 Q500 920 355 935 Q280 980 185 905Z" fill="#6bd1ba" opacity=".28"/>'+
   '<path d="M230 1070 Q340 910 510 960 T610 1155" fill="#5cbe9d" opacity=".22"/>'+
   '<path d="M-100 540 Q355 260 810 540" fill="none" stroke="'+p[3]+'" stroke-width="22" opacity=".45"/>'+
   '<path d="M-100 550 Q355 285 810 550" fill="none" stroke="#ffffdd" stroke-width="2" opacity=".8"/>'+
   '<circle cx="525" cy="385" r="38" fill="#e9d3a0" opacity=".87"/>';
  case 'reentry':return '<path d="M-80 240 Q255 350 690 1140" stroke="'+p[3]+'" stroke-width="140" opacity=".11" fill="none"/>'+
   '<path d="M-80 250 Q250 380 700 1150" stroke="url(#flame)" stroke-width="37" opacity=".88" fill="none"/>'+
   '<g transform="translate(365 675) rotate(-29)">'+
   '<path d="M-135 70 Q-180-20-75-150 L75-150 Q180-20 135 70Z" fill="url(#metal)" stroke="#f6d2a1" stroke-width="9"/>'+
   '<circle cy="-49" r="60" fill="#071b2e" stroke="#f4ae70" stroke-width="10"/></g>';
  case 'parachute':return chute(p);
  case 'portrait':return person(p);
  case 'train':return train(p);
  case 'crowd':return crowd(p);
  case 'document':return papers(p);
  case 'city':return skyline(p)+'<path d="M355 1280 L355 550" stroke="'+p[3]+'" stroke-width="8" opacity=".12"/>';
 }
 return skyline(p);
}
export function makeOriginalIllustration({topic='',hint='',index=0,kind='auto'}={}){
 if(!Number.isInteger(index)||index<0||index>29)throw Error('Некорректный индекс иллюстрации');
 if(typeof topic!=='string'||topic.length>180||typeof hint!=='string'||hint.length>260)throw Error('Слишком длинное описание');
 const selected=illustrationKind({topic,hint,index,kind}),p=colors[index%colors.length];
 const starsLayer=stars(index,p),dust=particles(index,p);
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 720 1280">'+
 '<defs>'+
 '<linearGradient id="sky" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+p[0]+'"/><stop offset=".62" stop-color="'+p[1]+'"/><stop offset="1" stop-color="'+p[0]+'"/></linearGradient>'+
 '<radialGradient id="halo"><stop stop-color="'+p[2]+'" stop-opacity=".42"/><stop offset="1" stop-color="'+p[2]+'" stop-opacity="0"/></radialGradient>'+
 '<linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e4c7a1"/><stop offset=".43" stop-color="#596f7a"/><stop offset=".70" stop-color="#273b4c"/><stop offset="1" stop-color="#e7a879"/></linearGradient>'+
 '<linearGradient id="planet" x1="0" y1="0" x2=".65" y2=".95"><stop stop-color="#46788b"/><stop offset=".38" stop-color="#16445c"/><stop offset=".8" stop-color="#092039"/><stop offset="1" stop-color="#030c24"/></linearGradient>'+
 '<linearGradient id="glass"><stop stop-color="#9deae8"/><stop offset=".4" stop-color="#326f83"/><stop offset="1" stop-color="#071d33"/></linearGradient>'+
 '<linearGradient id="flame" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fffbc7"/><stop offset=".4" stop-color="'+p[3]+'"/><stop offset="1" stop-color="#ff432c" stop-opacity="0"/></linearGradient>'+
 '<linearGradient id="canopy" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#e6c896"/><stop offset=".5" stop-color="#ac7059"/><stop offset="1" stop-color="#3d4f68"/></linearGradient>'+
 '</defs>'+
 '<rect width="720" height="1280" fill="url(#sky)"/>'+
 '<ellipse cx="'+(340+index%4*50)+'" cy="'+(470+index%3*110)+'" rx="590" ry="640" fill="url(#halo)"/>'+
 '<g opacity=".82">'+starsLayer+'</g>'+dust+
 '<path d="M50 90 L670 90 M50 1180 L670 1180" stroke="'+p[2]+'" stroke-width="1.5" opacity=".19"/>'+
 '<circle cx="'+(160+(index*43)%430)+'" cy="'+(270+(index*89)%380)+'" r="172" stroke="'+p[3]+'" stroke-width="1.2" fill="none" opacity=".13"/>'+
 '<g>'+content(selected,p,index)+'</g>'+
 '<rect x="16" y="16" width="688" height="1248" rx="10" stroke="'+p[2]+'" stroke-width="1.5" opacity=".13" fill="none"/>'+
 '</svg>';
 if(svg.length>90000)throw Error('Illustration complexity limit');
 return {svg,kind:selected,original:true,historicalPhoto:false,aiGenerated:false,estimatedExternalCostUSD:0};
}
export async function renderOriginalIllustration({topic='',hint='',index=0,kind='auto',outputPath,timeoutMs=14000,spawnImpl=spawn}={}){
 if(typeof outputPath!=='string'||!path.isAbsolute(outputPath)||!outputPath.endsWith('.png')||outputPath.length>490)
  throw Error('Некорректный путь результата');
 const generated=makeOriginalIllustration({topic,hint,index,kind});
 const sourcePath=outputPath+'.svg';
 await writeFile(sourcePath,generated.svg,{encoding:'utf8',flag:'wx'});
 try{
  await new Promise((resolve,reject)=>{
   const args=['-hide_banner','-y','-nostdin','-loglevel','error',
    '-i',sourcePath,'-frames:v','1','-update','1','-c:v','png',outputPath];
   const child=spawnImpl('ffmpeg',args,{stdio:['ignore','ignore','pipe']});
   let done=false,error='';
   const finish=err=>{if(done)return;done=true;clearTimeout(timer);err?reject(err):resolve()};
   const timer=setTimeout(()=>{child.kill('SIGKILL');finish(Error('Иллюстрация превысила время подготовки'));},timeoutMs);
   child.stderr?.on('data',v=>error=(error+String(v)).slice(-500));
   child.once('error',finish);
   child.once('close',code=>finish(code===0?null:Error('SVG / FFmpeg: '+error)));
  });
  const st=await stat(outputPath);
  if(st.size<3500||st.size>5*1024*1024)throw Error('Иллюстрация не прошла проверку размера');
  return {kind:generated.kind,bytes:st.size,original:true,historicalPhoto:false,aiGenerated:false,externalAIRequests:0};
 }catch(error){await rm(outputPath,{force:true}).catch(()=>{});throw error;}
 finally{await rm(sourcePath,{force:true}).catch(()=>{});}
}
