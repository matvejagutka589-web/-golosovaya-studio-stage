/* Golosovaya Motion Engine V14 — original procedural vector/character animation.
   No image/video generation, external JS dependencies, or paid model calls. */
(()=>{'use strict';
const W=432,H=768,TAU=Math.PI*2;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=v=>{v=clamp(v);return v*v*(3-2*v)};
const pulse=(t,at,d=.15)=>clamp(1-Math.abs(t-at)/d);
const hex=(a)=>'#'+a;
// V19 material shading, local to the rig (no network, textures or model calls).
// Cache exact repeated material colours. Bounded for animated lighting.
const tintCache=new Map();
function tint(hex,factor){
 const key=hex+'|'+factor;
 if(tintCache.has(key))return tintCache.get(key);
 const n=parseInt(hex.slice(1),16);
 const value='#'+[n>>16&255,n>>8&255,n&255].map(v=>Math.round(clamp(v*factor,0,255)).toString(16).padStart(2,'0')).join('');
 if(tintCache.size>=4096)tintCache.clear();
 tintCache.set(key,value);return value;
}
function actorLight(x,y,light){
 const key=light?.key||[300,145],dx=key[0]-x,dy=key[1]-y;
 const d=Math.hypot(dx,dy);
 const power=clamp(light?.power??1,.35,1.4),softness=clamp(light?.softness??.65,.15,1);
 return {strength:clamp((1.24-d/900)*power,.49,1.26),side:dx>=0?1:-1,
  shadowX:clamp(-dx*.22,-76,76),shadowY:clamp((y-key[1])*.075,8,34),
  softness,power,color:light?.color||'#f2ce9a',fill:light?.fill||'#708caa'};
}
function material(c,x1,y1,x2,y2,base){
 const g=c.createLinearGradient(x1,y1,x2,y2);
 g.addColorStop(0,tint(base,1.13));g.addColorStop(.43,base);g.addColorStop(1,tint(base,.65));return g;
}
function sleeve(c,x,y,u,v,color,width){
 const len=Math.hypot(u-x,v-y)||1,nx=-(v-y)/len,ny=(u-x)/len;
 line(c,x,y,u,v,material(c,x+nx*width/2,y+ny*width/2,x-nx*width/2,y-ny*width/2,color),width);
 line(c,x+nx*width*.23,y+ny*width*.23,u+nx*width*.23,v+ny*width*.23,tint(color,1.16),1.1);
}
// Tapered inked limb surfaces with continuous joint overlap and directional
// shading. Keep centerline endpoints identical to the original IK rig.
function inkLimb(c,x,y,u,v,color,root,tip,litSide){
 const len=Math.hypot(u-x,v-y)||1,nx=-(v-y)/len,ny=(u-x)/len;
 const a=root*.5,b=tip*.5;
 const fill=material(c,x+nx*a*litSide,y+ny*a*litSide,x-nx*a*litSide,y-ny*a*litSide,color);
 polygon(c,[[x+nx*a,y+ny*a],[u+nx*b,v+ny*b],[u-nx*b,v-ny*b],[x-nx*a,y-ny*a]],fill,tint(color,.44),1.35);
 circle(c,x,y,a*.87,color);
 circle(c,u,v,b*.82,tint(color,.91));
 line(c,x+nx*a*.48*litSide,y+ny*a*.48*litSide,u+nx*b*.46*litSide,v+ny*b*.46*litSide,tint(color,1.18),1.05);
}
// Continuous silhouette across both joints: no circular hinge caps.
function sculptLimb(c,ax,ay,bx,by,cx,cy,color,widths,litSide){
 const normal=(x,y)=>{const d=Math.hypot(x,y)||1;return [-y/d,x/d]};
 const n1=normal(bx-ax,by-ay),n2=normal(cx-bx,cy-by);
 let mx=n1[0]+n2[0],my=n1[1]+n2[1],d=Math.hypot(mx,my);
 if(d<.05){mx=n1[0];my=n1[1];d=1;}
 const m=[mx/d,my/d],r=widths.map(x=>x*.5);
 const p=(x,y,n,k,side)=>[x+n[0]*k*side,y+n[1]*k*side];
 const A=p(ax,ay,n1,r[0],1),B=p(bx,by,m,r[1],1),C=p(cx,cy,n2,r[2],1);
 const D=p(cx,cy,n2,r[2],-1),E=p(bx,by,m,r[1],-1),F=p(ax,ay,n1,r[0],-1);
 c.beginPath();c.moveTo(...A);
 c.quadraticCurveTo(...p(bx,by,n1,r[1],1),...B);
 c.quadraticCurveTo(...p(bx,by,n2,r[1],1),...C);
 c.quadraticCurveTo(cx+n2[1]*r[2]*.22,cy-n2[0]*r[2]*.22,...D);
 c.quadraticCurveTo(...p(bx,by,n2,r[1],-1),...E);
 c.quadraticCurveTo(...p(bx,by,n1,r[1],-1),...F);
 c.quadraticCurveTo(ax-n1[1]*r[0]*.52,ay+n1[0]*r[0]*.52,...A);c.closePath();
 const g=c.createLinearGradient(ax+n1[0]*r[0]*litSide,ay+n1[1]*r[0]*litSide,ax-n1[0]*r[0]*litSide,ay-n1[1]*r[0]*litSide);
 g.addColorStop(0,tint(color,1.19));g.addColorStop(.4,color);g.addColorStop(1,tint(color,.65));
 c.fillStyle=g;c.fill();c.strokeStyle=tint(color,.48);c.lineWidth=1.05;c.stroke();
 c.save();c.globalAlpha*=.48;
 for(let k=0;k<2;k++){const f=.17+k*.14,x=mix(bx,cx,f),y=mix(by,cy,f);
 line(c,x+n2[0]*r[1]*.60,y+n2[1]*r[1]*.60,x-n2[0]*r[1]*.26,y-n2[1]*r[1]*.26,tint(color,.58),.85);}
 c.restore();
}
// Articulated hands in wrist space. The +Y axis is the forearm direction;
// knuckles, fingertips and thumb rotate together with the wrist.
function graphicHand(c,pose,side,skin,outline,acting,point,celebrate,gesture){
 const grip=['read','hold','handoff','handshake','phone','book','carry','lift','inspect','type','write','take-note','hammer','drink','camera'].includes(pose);
 const open=pose==='wave'&&side===1,pointing=point&&side===1;
 const expressive=gesture&&side===1;
 const lengths=[10,14,13,9],roots=[-5,-1,3,7];
 const shadow=tint(skin,.64),highlight=tint(skin,1.11);
 // Fingers taper from the metacarpals; rounded endpoints avoid stick-like tips.
 for(let j=0;j<4;j++){
  const extension=pointing?(j===0?1:.12):open?1:grip?.19:celebrate?.28:expressive?.74:.40;
  const u=mix(.16,extension,acting),x=roots[j],y=7+(j===0?-.8:0);
  const spread=(j-1.5)*(open?2.35:expressive?1.05:.42)*acting;
  const tipX=x+spread,tipY=y+lengths[j]*u;
  c.beginPath();c.moveTo(x,y-2);c.quadraticCurveTo(x+spread*.64,y+lengths[j]*u*.60,tipX,tipY);
  c.lineCap='round';c.strokeStyle=outline;c.lineWidth=4.7;c.stroke();
  c.strokeStyle=skin;c.lineWidth=3.2;c.stroke();
  if(u>.46)line(c,tipX-.7,tipY-1.5,tipX-.45,tipY-.25,highlight,.85);
 }
 // Palm and thumb overlap the finger roots; the thumb opposes a gripping hand.
 c.beginPath();c.moveTo(-6,-10);c.quadraticCurveTo(-9,-4,-8,4);
 c.quadraticCurveTo(-8,9,-5,11);c.quadraticCurveTo(1,12.5,6.8,9);
 c.quadraticCurveTo(9,4,7,-5);c.lineTo(6,-10);c.closePath();
 c.fillStyle=material(c,-8,-9,8,13,skin);c.fill();c.strokeStyle=outline;c.lineWidth=1.15;c.stroke();
 const thumbX=grip?-9:-11-(open?3*acting:0),thumbY=grip?6:1+(open?4*acting:0);
 c.beginPath();c.moveTo(-6,-2);c.quadraticCurveTo(thumbX-2,0,thumbX,thumbY);c.lineCap='round';c.lineWidth=6;c.strokeStyle=outline;c.stroke();c.lineWidth=4.4;c.strokeStyle=skin;c.stroke();
 line(c,-4,4,2,5,shadow,.8);line(c,1,-5,4,-1,highlight,.75);
 if(grip||pointing)for(let j=0;j<3;j++)line(c,-2+j*3,8,-1+j*3,9,shadow,.7);
}
// V17: a stance phase with a stationary ground-height foot and a smooth swing.
// Phase offsets ensure the two feet alternate; walking never has both in flight.
function stepCycle(cycle,running=false){
 const p=((cycle%1)+1)%1,stance=running?.42:.62,reach=running?37:23;
 if(p<stance){const u=p/stance;return {x:mix(reach,-reach,u),lift:0,stance:true,pitch:running?mix(-.13,.24,u):mix(-.11,.17,u)};}
 const u=(p-stance)/(1-stance);
 return {x:mix(-reach,reach,smooth(u)),lift:(running?26:13)*Math.sin(Math.PI*u),stance:false,pitch:(running?.30:.21)*Math.sin(TAU*u)};
}
// Analytical two-bone IK. Preserve target contact and bend direction; extend
// only when the pose exceeds the nominal limb length.
// Weight transfer in rig space: standing feet remain on their base positions,
 // while the pelvis travels over the supporting leg. Periodic in gait phase.
// Event-clock motion: anticipate, exert, recover. All phases are seekable.
function motionArc(pose,phase){
 const p=clamp(phase),ramp=(a,b)=>smooth(clamp((p-a)/(b-a)));
 if(pose==='jump'){
  const load=ramp(.02,.18)*(1-ramp(.18,.30)),u=clamp((p-.30)/.36);
  const flight=4*u*(1-u),land=ramp(.66,.76)*(1-ramp(.76,.98));
  return {bob:load*23-flight*55+land*20,lift:flight*55,knee:flight*8,lean:.14*load-.08*flight+.10*land,effort:Math.max(load,flight,land),flight,load,land};
 }
 const hold=ramp(.04,.25)*(1-ramp(.82,.99));
 if(pose==='crouch'||pose==='sit')return {bob:hold*(pose==='sit'?33:42),lift:0,knee:0,lean:hold*.12,effort:hold};
 if(pose==='bow')return {bob:hold*7,lift:0,knee:0,lean:hold*.23,effort:hold};
 if(pose==='lift'||pose==='carry')return {bob:hold*(pose==='lift'?13:3),lift:0,knee:0,lean:hold*.07,effort:hold};
 return {bob:0,lift:0,knee:0,lean:0,effort:hold};
}
function weightShift(pose,t,walk,acting,phase,identity=0){
 const gait=['walk','run','march','sneak'].includes(pose);
 if(gait){
  const a=walk*TAU,amp=pose==='run'?8:pose==='sneak'?4:6;
  return {x:amp*Math.cos(a),drop:1.7*Math.cos(a*2),counter:.025*Math.sin(a)};
 }
 const push=pose==='handoff'||pose==='handshake'||pose==='reach'?7:pose==='recoil'?-6:0;
 const rest=3.4*Math.sin(t*.72+identity)+1.4*Math.sin(t*1.38+identity*.3);
 return {x:rest+push*Math.sin(Math.PI*phase)*acting,drop:.7*Math.sin(t*1.5+identity),counter:-rest*.004};
}
function solveJoint(ax,ay,bx,by,upper,lower,hintX,hintY){
 const dx=bx-ax,dy=by-ay,dist=Math.hypot(dx,dy),d=Math.max(.001,dist);
 const ux=dist>.001?dx/d:0,uy=dist>.001?dy/d:1;
 const reach=Math.max(1,d/(upper+lower-.05));
 const a=upper*reach,b=lower*reach;
 const along=Math.max(0,Math.min(a,(a*a-b*b+d*d)/(2*d)));
 const bend=Math.sqrt(Math.max(0,a*a-along*along));
 const sign=(-uy*(hintX-ax)+ux*(hintY-ay))>=0?1:-1;
 return {x:ax+ux*along-uy*bend*sign,y:ay+uy*along+ux*bend*sign};
}
function rounded(c,x,y,w,h,r,fill,stroke,lineWidth=1){if(w<=0||h<=0)return;c.beginPath();c.roundRect(x,y,w,h,Math.max(0,Math.min(r,w/2,h/2)));if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=lineWidth;c.stroke()}}
function line(c,x,y,u,v,col,lw=2){c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=lw;c.strokeStyle=col;c.lineCap='round';c.stroke()}
function circle(c,x,y,r,fill,stroke,width=1){c.beginPath();c.arc(x,y,r,0,TAU);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}}
function polygon(c,p,col,stroke='',lw=1){c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();if(col){c.fillStyle=col;c.fill()}if(stroke){c.lineWidth=lw;c.strokeStyle=stroke;c.stroke()}}
// Character identity is stable across the entire video. Distinguishable body, head,
// clothing and accessories are composed from eight immutable vector design profiles.
const LEGACY_PROFILES=[
 {shoulder:.96,headX:1.00,headY:.98,neck:0,jacket:'hoodie',detail:'freckles'},
 {shoulder:.83,headX:.91,headY:1.10,neck:-2,jacket:'scarf',detail:'round-glasses'},
 {shoulder:1.10,headX:1.10,headY:.91,neck:2,jacket:'sport',detail:'brow'},
 {shoulder:1.04,headX:.93,headY:1.05,neck:2,jacket:'coat',detail:'stubble'},
 {shoulder:1.12,headX:1.04,headY:1.00,neck:1,jacket:'utility',detail:'headphones'},
 {shoulder:.87,headX:.96,headY:1.08,neck:-3,jacket:'scarf',detail:'freckles'},
 {shoulder:.99,headX:.89,headY:1.12,neck:1,jacket:'sport',detail:'eyebrow-notch'},
 {shoulder:1.15,headX:1.06,headY:.93,neck:0,jacket:'coat',detail:'square-glasses'}
];
// 32 distinct identity presets, each actually changes rig geometry, outfit, hair and colour.
const EXTRA_PROFILES=[
['Студент',.80,.91,1.05,'hoodie','freckles','swept','#9c5843','#d4a382','#edb18b','#3c2521'],
['Студентка',.78,.90,1.09,'sweater','round-glasses','long','#456477','#8aaeb5','#f0c2a1','#52352e'],
['Пожилой учёный',.86,.96,1.13,'lab','round-glasses','bald','#74868a','#d4ded4','#dfb397','#c7c7bd'],
['Пожилая женщина',.84,.94,1.06,'scarf','wrinkles','bun','#57465f','#b48a9d','#d5a483','#bcb5b1'],
['Деловой мужчина',1.12,1.00,.94,'suit','stubble','part','#263c54','#52687f','#b27b59','#302522'],
['Деловая женщина',.87,.92,1.06,'suit','square-glasses','bob','#644354','#a9798c','#a87350','#28252e'],
['Инженер',1.10,1.06,.98,'utility','brow','helmet','#43555b','#7b9891','#d5a17b','#463127'],
['Врач',.92,.99,1.00,'lab','round-glasses','part','#8fa9a9','#dce8df','#edbb97','#56342e'],
['Репортёр',.92,.94,1.08,'coat','freckles','swept','#734f3b','#b88e63','#c88f67','#492e23'],
['Механик',1.18,1.10,.91,'overalls','stubble','cap','#2b4d65','#688ea3','#a4704e','#241e23'],
['Путешественник',1.04,1.00,.98,'utility','brow','cap','#706047','#ba9b6c','#e5b085','#5e3e29'],
['Спортсменка',.88,.95,1.03,'sport','freckles','ponytail','#376866','#78b9a8','#bf8c64','#32211d'],
['Архивист',.87,.93,1.12,'sweater','round-glasses','part','#685047','#ad8a73','#edb999','#7e5e43'],
['Исторический чиновник',1.12,1.03,1.01,'uniform','moustache','part','#444e40','#83856a','#dba880','#302622'],
['Рабочий завода',1.20,1.10,.92,'overalls','brow','helmet','#4d5363','#9294a2','#986243','#352921'],
['Офицер',1.15,1.00,.99,'uniform','stubble','cap','#465143','#87967b','#e0ae8a','#4f3b2e'],
['Художница',.85,.98,1.07,'sweater','freckles','long','#805477','#bc86ae','#d7a27e','#70402d'],
['Повар',1.21,1.13,.94,'apron','moustache','chef','#73868b','#e1ddd0','#dca87e','#413128'],
['Музыкант',.93,.92,1.09,'coat','stubble','curly','#372f53','#766aa0','#a66b49','#26202c'],
['Исследовательница',.89,.95,1.05,'utility','square-glasses','bun','#3d6259','#8eb198','#e7b38c','#68412a'],
['Школьник',.72,.94,1.10,'hoodie','freckles','curly','#426d91','#80b2cf','#eabf9e','#643d26'],
['Путница',.91,.95,1.06,'scarf','freckles','ponytail','#8b6045','#c79770','#8d5a3e','#29212a'],
['Детектив',1.05,.94,1.11,'coat','moustache','hat','#514235','#a38a65','#d7a483','#3d2825'],
['Пилот',1.12,1.03,.95,'uniform','square-glasses','cap','#344e68','#7e9eb6','#b17b57','#3b2e24']
].map(([name,shoulder,headX,headY,jacket,detail,hairStyle,coat,coatHi,skin,hair],i)=>Object.freeze({name,shoulder,headX,headY,neck:(i%5)-2,jacket,detail,hairStyle,coat,coatHi,skin,hair}));
const CHARACTER_PROFILES=Object.freeze([...LEGACY_PROFILES,...EXTRA_PROFILES]);
// Stable individual facial proportions, not random per-frame decorations.
// Anatomy proportions in the graphic rig. Height changes above the ground
// plane; the inverse wrist transform uses these exact same dimensions.
function anatomyFor(id){
 const n=((Math.trunc(id)%32)+32)%32;
 const slim=[1,5,8,9,11,13,19,24,27,28,29].includes(n);
 const broad=[2,4,7,14,17,22,23,25,31].includes(n);
 return {width:slim?.73:broad?.91:.81,hipLift:slim?32:broad?26:29,
  torsoY:slim?1.10:broad?1.08:1.10,headX:n===28?.64:(slim?.61:.59)+((n*3)%5-2)*.012,headY:n===28?.66:.59+((n*7)%5-2)*.009,
  legWidth:slim?.88:broad?1.10:.98,hand:slim?.87:1,stance:slim?19:broad?25:22};
}
function faceTraits(id){
 const n=((Math.trunc(id)%32)+32)%32;
 return {jaw:((n*7)%9-4)*2.05,chin:((n*11)%7-3)*1.85,eyeWidth:14+((n*3)%6),
  eyeGap:((n*5)%7-3)*1.12,brow:1.65+((n*7)%8)*.26,nose:((n*13)%7-3)*1.6,
  mouth:8+((n*11)%6),age:n===10||n===11?1:n===28?0:.35,part:((n*3)%5-2)*4,eyeTilt:((n*11)%5-2)*.065,eyeHeight:.83+((n*7)%5)*.07};
}
const characterId=v=>((Math.trunc(Number(v)||0)%CHARACTER_PROFILES.length)+CHARACTER_PROFILES.length)%CHARACTER_PROFILES.length;
const ACTION_PROFILES=Object.freeze({"shrug":{"joints":[-82,60,-96,29,82,60,96,29],"amp":8,"rate":2.4},"cross-arms":{"joints":[-69,70,31,75,69,75,-32,82],"amp":2,"rate":1.4},"clap":{"joints":[-60,55,-9,42,60,55,9,42],"amp":12,"rate":5},"salute":{"joints":[-61,83,-58,117,77,15,37,-64],"amp":2,"rate":1.2},"stop":{"joints":[-61,83,-58,117,74,42,92,-10],"amp":4,"rate":2},"reach":{"joints":[-61,83,-58,117,81,41,125,33],"amp":7,"rate":2},"push":{"joints":[-75,63,-106,49,75,63,106,49],"amp":8,"rate":2.5},"pull":{"joints":[-78,68,-30,77,78,68,30,77],"amp":8,"rate":2.5},"lift":{"joints":[-72,74,-36,2,72,74,36,2],"amp":6,"rate":1.5},"carry":{"joints":[-72,88,-34,107,72,88,34,107],"amp":3,"rate":2},"cup":{"joints":[-61,83,-58,117,68,51,28,-1],"amp":2,"rate":1.8},"write":{"joints":[-65,76,-32,132,61,87,18,136],"amp":4,"rate":9},"draw":{"joints":[-65,76,-32,132,76,50,105,17],"amp":10,"rate":3},"camera":{"joints":[-67,42,-27,-40,67,42,27,-40],"amp":2,"rate":1.5},"search":{"joints":[-62,81,-58,116,74,12,41,-60],"amp":4,"rate":1.7},"open-door":{"joints":[-61,83,-58,117,85,63,123,70],"amp":10,"rate":1.7},"knock":{"joints":[-62,83,-58,117,78,20,97,4],"amp":9,"rate":7},"cover-face":{"joints":[-62,16,-24,-37,62,16,24,-37],"amp":2,"rate":1.8},"wipe-tears":{"joints":[-60,83,-58,117,61,17,20,-30],"amp":5,"rate":3},"whisper":{"joints":[-63,83,-59,117,70,22,40,-2],"amp":2,"rate":2},"explain":{"joints":[-78,52,-104,24,78,52,104,24],"amp":9,"rate":3},"argue":{"joints":[-74,45,-84,12,77,16,112,-28],"amp":12,"rate":5},"plead":{"joints":[-65,57,-14,28,65,57,14,28],"amp":4,"rate":2},"offer":{"joints":[-64,82,-60,117,83,65,108,66],"amp":4,"rate":2},"receive":{"joints":[-72,72,-32,62,72,72,32,62],"amp":5,"rate":2},"inspect":{"joints":[-68,75,-26,38,68,75,26,38],"amp":3,"rate":2},"point-down":{"joints":[-62,83,-58,117,78,95,116,134],"amp":4,"rate":2},"point-up":{"joints":[-62,83,-58,117,74,-8,103,-83],"amp":3,"rate":2},"stretch":{"joints":[-79,-2,-95,-84,79,-2,95,-84],"amp":7,"rate":1},"dance":{"joints":[-83,38,-115,-12,82,38,115,-12],"amp":19,"rate":5},"balance":{"joints":[-85,40,-126,39,85,40,126,39],"amp":5,"rate":2},"shovel":{"joints":[-63,72,-18,110,83,46,46,76],"amp":13,"rate":3},"hammer":{"joints":[-64,82,-36,125,72,4,77,-63],"amp":20,"rate":5},"sweep":{"joints":[-68,77,-25,121,70,73,25,103],"amp":12,"rate":3},"play-music":{"joints":[-75,47,-39,25,72,82,13,86],"amp":7,"rate":7},"book":{"joints":[-70,73,-35,61,70,73,35,61],"amp":3,"rate":2},"check-watch":{"joints":[-68,62,-10,49,65,70,-3,48],"amp":2,"rate":2},"type-phone":{"joints":[-69,75,-24,56,69,75,24,56],"amp":3,"rate":9},"take-note":{"joints":[-71,76,-31,89,69,87,18,85],"amp":5,"rate":8},"eat":{"joints":[-69,78,-35,105,68,38,20,0],"amp":4,"rate":3},"drink":{"joints":[-61,83,-58,117,69,34,18,-5],"amp":3,"rate":2},"applaud":{"joints":[-68,44,-12,31,68,44,12,31],"amp":14,"rate":6},"conduct":{"joints":[-82,24,-111,-8,77,2,107,-49],"amp":14,"rate":4},"shield":{"joints":[-70,37,-37,-17,70,37,37,-17],"amp":3,"rate":1.5},"hands-hips":{"joints":[-81,68,-41,102,81,68,41,102],"amp":2,"rate":1.3},"bow":{"joints":[-65,80,-45,117,65,80,45,117],"amp":2,"rate":1.2},"sit":{"joints":[-62,78,-31,125,62,78,31,125],"amp":2,"rate":1.5},"crouch":{"joints":[-67,75,-44,106,67,75,44,106],"amp":3,"rate":1.7},"jump":{"joints":[-79,14,-93,-47,79,14,93,-47],"amp":5,"rate":3},"march":{"joints":[-65,70,-44,88,65,70,44,88],"amp":7,"rate":4},"sneak":{"joints":[-70,52,-84,35,70,52,84,35],"amp":4,"rate":3},"turn":{"joints":[-66,76,-52,113,66,76,52,113],"amp":4,"rate":2}});
const CUSTOM_ART_SETS=new Set(['forest','river','beach','laboratory','theatre','library','hospital','mountain']);
const SPATIAL_SETS=new Set(['basement','server-room','school','gym','warehouse','bridge','square','station']);
const EXTRA_SETS=Object.freeze({"library":{"name":"Библиотека","base":"archive","kind":"shelves","a":"#655043","b":"#bf976c"},"school":{"name":"Школа","base":"office","kind":"board","a":"#5f796d","b":"#c7be91"},"hospital":{"name":"Больница","base":"office","kind":"bed","a":"#7c9999","b":"#d2e2dc"},"kitchen":{"name":"Кухня","base":"home","kind":"counters","a":"#9c7962","b":"#e2c3a0"},"restaurant":{"name":"Ресторан","base":"cafe","kind":"tables","a":"#845345","b":"#cfac77"},"hotel":{"name":"Отель","base":"home","kind":"doors","a":"#86745d","b":"#cabfa0"},"court":{"name":"Суд","base":"archive","kind":"columns","a":"#705b4b","b":"#b59771"},"museum":{"name":"Музей","base":"archive","kind":"frames","a":"#69707e","b":"#c6b69a"},"theatre":{"name":"Театр","base":"cafe","kind":"stage","a":"#663e58","b":"#dba768"},"factory":{"name":"Завод","base":"workshop","kind":"machines","a":"#55636c","b":"#a5a694"},"warehouse":{"name":"Склад","base":"archive","kind":"crates","a":"#66594c","b":"#b99767"},"laboratory":{"name":"Лаборатория","base":"office","kind":"tubes","a":"#456e77","b":"#8fd8c9"},"server-room":{"name":"Серверная","base":"workshop","kind":"racks","a":"#20334d","b":"#55c5ae"},"bunker":{"name":"Бункер","base":"archive","kind":"pipes","a":"#50594d","b":"#a6a88a"},"basement":{"name":"Подвал","base":"archive","kind":"pipes","a":"#4e4351","b":"#a68c79"},"newsroom":{"name":"Редакция","base":"office","kind":"screens","a":"#41566f","b":"#91b4c7"},"post-office":{"name":"Почта","base":"archive","kind":"crates","a":"#79664c","b":"#c6ab7c"},"gym":{"name":"Спортзал","base":"office","kind":"gym","a":"#4b626a","b":"#a7bfa9"},"garage":{"name":"Гараж","base":"workshop","kind":"machines","a":"#46495a","b":"#c99962"},"train":{"name":"Вагон поезда","base":"office","kind":"doors","a":"#536c77","b":"#b5ccba"},"airport":{"name":"Аэропорт","base":"station","kind":"planes","a":"#5a8296","b":"#c7d9d8"},"metro":{"name":"Метро","base":"station","kind":"tunnel","a":"#536173","b":"#8bb3c0"},"bridge":{"name":"Мост","base":"alley","kind":"bridge","a":"#37546f","b":"#adc2ce"},"river":{"name":"Набережная","base":"park","kind":"water","a":"#436779","b":"#91bfbd"},"forest":{"name":"Лес","base":"park","kind":"forest","a":"#294a40","b":"#7d9d70"},"mountain":{"name":"Горы","base":"park","kind":"mountains","a":"#42566f","b":"#d9d9cb"},"desert":{"name":"Пустыня","base":"park","kind":"dunes","a":"#b08053","b":"#e6c18b"},"beach":{"name":"Пляж","base":"park","kind":"water","a":"#397b89","b":"#e3d4a2"},"square":{"name":"Площадь","base":"alley","kind":"plaza","a":"#7d7771","b":"#d9be99"},"market":{"name":"Рынок","base":"alley","kind":"market","a":"#8c604d","b":"#ddb78a"},"village":{"name":"Деревня","base":"park","kind":"houses","a":"#637e59","b":"#d6bc89"},"harbor":{"name":"Порт","base":"station","kind":"boats","a":"#496877","b":"#c6b8a0"},"snow":{"name":"Зимняя улица","base":"alley","kind":"snow","a":"#829bb2","b":"#dce8e9"},"rain":{"name":"Дождливая улица","base":"alley","kind":"rain","a":"#405269","b":"#b3c9d8"}});
const palettes={
 amber:{accent:'#ffb86c',accentDark:'#e27942',sky:'#081831',base:'#201929',secondary:'#4ee1cf',pink:'#ef739b'},
 cyan:{accent:'#5cebd2',accentDark:'#268e9d',sky:'#071728',base:'#1d1d30',secondary:'#ffb86c',pink:'#ea8cbe'},
 violet:{accent:'#d9a8ff',accentDark:'#9a65cb',sky:'#101127',base:'#211e38',secondary:'#ffba72',pink:'#ef82b4'}
};
class MotionEngine {
 constructor(canvas,options={}){this.canvas=canvas;this.c=canvas.getContext('2d',{alpha:false});this.canvas.width=W;this.canvas.height=H;this.options={duration:18,style:'amber',title:'ВОТ КАК ОЖИВАЕТ КОД',subtitle:'Каждый кадр — программная анимация',captions:[
 {start:0,end:3.1,text:'А ЧТО, ЕСЛИ ВИДЕО\nСОЗДАЁТ САМ КОД?'},
 {start:3.1,end:6.25,text:'ПЕРСОНАЖИ ДВИГАЮТСЯ\nБЕЗ AI-АНИМАЦИИ'},
 {start:6.25,end:9.1,text:'ЖЕСТЫ • МИМИКА\nИ ДВИЖЕНИЕ КАМЕРЫ'},
 {start:9.1,end:12.5,text:'КАЖДАЯ СЦЕНА\nПОД НАШИМ КОНТРОЛЕМ'},
 {start:12.5,end:15.7,text:'АВТОМАТИЗИРУЕМ\nЦЕЛЫЙ ВИДЕОКОНВЕЙЕР'},
 {start:15.7,end:18,text:'ГОЛОСОВАЯ STUDIO\nMOTION ENGINE V1'}], ...options};
 this.randomStars=Array.from({length:55},(_,i)=>({x:((i*137.11+61)%390)+20,y:(i*83.73+27)%330,r:(i%4===0?1.3:.7)}));
 }
 setOptions(o){this.options={...this.options,...o};}
 // Offline audio-reactive speaking intensity. Arrays contain ~50 ms energy samples.
 // Returns null without uploaded narration; no network or paid speech models.
 speechOpenAt(seconds){
  const envelope=this.options.voiceEnvelope;
  if(!Array.isArray(envelope)||!envelope.length)return null;
  const t=Math.max(0,Math.min(envelope.length-1,Number(seconds)*20||0)),i=Math.floor(t),j=Math.min(envelope.length-1,i+1);
  return clamp(mix(Number(envelope[i])||0,Number(envelope[j])||0,t-i));
 }
 // 144×256 is reserved for the internal low-cost scene-quality probe, not offered for export.
 setResolution(width=432,height=768){
  if(![[144,256],[432,768],[720,1280],[1080,1920]].some(([w,h])=>w===width&&h===height))throw Error('Unsupported resolution');
  if(this.canvas.width===width&&this.canvas.height===height)return;
  this.canvas.width=width;this.canvas.height=height;
  this._transitionBuffer=null;this._depthLayerCache=null;this._artBuffer=null;
  this.c=this.canvas.getContext('2d',{alpha:false});
 }
 clear(bg){const c=this.c;c.clearRect(0,0,W,H);c.fillStyle=bg;c.fillRect(0,0,W,H)}
 grain(t){const c=this.c,phase=Math.floor(t*14);c.save();c.globalAlpha=.04;
  // Batch non-overlapping flecks by color: two paints instead of 150 state switches.
  for(const parity of [0,1]){
   c.beginPath();c.fillStyle=parity?'#fff':'#05060d';
   for(let i=parity;i<150;i+=2){const x=(i*167+phase*53)%W,y=(i*239+phase*19)%H;c.rect(x,y,1.5,1.5);}
   c.fill();
  }
  c.restore()
 }
 skyline(t,P){const c=this.c;
  const g=c.createLinearGradient(0,0,0,520);g.addColorStop(0,'#09132f');g.addColorStop(.5,P.sky);g.addColorStop(1,'#283653');c.fillStyle=g;c.fillRect(-60,-40,560,555);
  circle(c,317,110,24,'#f6d8a0');c.save();c.globalAlpha=.12;circle(c,317,110,58,'#e9ac63');c.restore();
  for(const s of this.randomStars){circle(c,s.x,s.y,s.r,'#bbd3e1');}
  for(let layer=0;layer<3;layer++){
    const shift=Math.sin(t*.10+layer)*4*(3-layer);
    const yBase=345+layer*34;
    for(let i=-1;i<13;i++){let x=i*42+shift;let h=60+((i*37+layer*51+213)%112);let y=yBase-h;
      c.fillStyle=['#152440','#20314b','#28304b'][layer];c.fillRect(x,y,40,H-y);
      for(let yy=y+13; yy<yBase; yy+=16)for(let xx=x+7;xx<x+39;xx+=13){const isLit=((((i+20)*13+yy*3+layer*11+xx)|0)%7)<3;
        if(isLit){c.fillStyle=layer===2?'#f1a45c':'#d88853';c.globalAlpha=layer===0?.48:.83;c.fillRect(xx,yy,5,7);c.globalAlpha=1;}
      }
    }
  }
 }
 room(t,P,scene=0){const c=this.c;const ceiling=c.createLinearGradient(0,0,0,H);ceiling.addColorStop(0,'#34253f');ceiling.addColorStop(.58,'#302941');ceiling.addColorStop(1,'#251e31');c.fillStyle=ceiling;c.fillRect(-50,-50,560,870);
  // Wall panel slats, atmospheric edge lighting.
  for(let i=0;i<12;i++)line(c,i*46,0,i*46,510,'#514055',1);
  rounded(c,20,30,395,394,12,'#0b1428','#a66c47',11);
  c.save();c.beginPath();c.rect(27,37,381,380);c.clip();this.skyline(t,P);c.restore();
  line(c,215,37,215,417,'#c08759',12);line(c,27,246,408,246,'#aa714b',11);
  rounded(c,15,420,405,17,5,'#9a6048');rounded(c,25,425,388,11,2,'#d09361');
  // hanging string of vines, deterministic movement
  for(let k=0;k<17;k++){const px=393+Math.sin(k*.71+t*.9)*5,py=k*18;line(c,400,0,px,py,'#2a624d',2.1);polygon(c,[[px,py],[px-13,py-3],[px-8,py+7]],k%2?'#5e955c':'#326e57')}
  // framed art and wall lamp
  rounded(c,-37,82,83,114,3,'#171b2f','#b07a52',8);
  rounded(c,-28,91,64,96,2,'#2b5361');polygon(c,[[-20,175],[-8,151],[10,159],[30,132],[34,175]],'#729c8c');
  line(c,53,126,91,175,'#b57e4d',7);line(c,91,175,73,219,'#b57e4d',7);
  polygon(c,[[39,116],[74,109],[91,135],[49,144]],'#ffbd71','#743f3b',3);
  c.save();c.globalAlpha=.14;let g=c.createRadialGradient(80,159,7,80,197,185);g.addColorStop(0,P.accent);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(0,50,220,340);c.restore();
  // layered floor
  c.fillStyle='#20182b';c.fillRect(0,500,W,268);
  for(let i=-3;i<=9;i++){line(c,i*62,503,i*130-110,768,'#453344',2)}
  for(let y=542;y<760;y+=44)line(c,0,y,W,y,'#39293a',1);
  // monitor silhouette and desk as composited foreground
  rounded(c,0,386,148,146,9,'#10182a','#0b101f',9);
  rounded(c,6,395,132,122,4,'#1b3854','#4a7e83',2);
  for(let yy=418;yy<505;yy+=17){rounded(c,20,yy,72+(yy*3)%40,3,1,yy%3===0?P.accent:'#438e9a')}
  line(c,71,525,71,555,'#151d2a',11);rounded(c,40,547,65,11,2,'#111c29');
  // chair behind character
  rounded(c,163,390,177,207,29,'#101421','#4c5366',6);rounded(c,174,398,153,195,22,'#29334a','#5e5e72',3);
 }
 // V13 architectural foundations: unlike a reused studio room, archive, cafe,
 // home and office have genuinely different spatial layouts and floor/wall colors.
 interiorBase(t,P,kind='studio'){
  const c=this.c;
  if(!['archive','cafe','home','office'].includes(kind)){this.room(t,P);return}
  const tones={
   archive:['#3c302f','#322831','#161a29','#5d413d'],
   cafe:['#674839','#483744','#292932','#9d6d4d'],
   home:['#4b3d43','#3b3441','#31293b','#8b6c61'],
   office:['#182b3d','#192337','#161a2b','#37566d']
  }[kind];
  const wall=c.createLinearGradient(0,0,0,570);
  wall.addColorStop(0,tones[0]);wall.addColorStop(.75,tones[1]);wall.addColorStop(1,tones[2]);
  rounded(c,-40,-30,512,800,0,wall);
  // Tall layered architectural panels suggest wall scale and depth.
  for(let i=0;i<9;i++){
   const x=16+i*52;
   line(c,x,0,x,469,tones[3],kind==='office'?1.2:2.5);
  }
  if(kind==='archive'){
   rounded(c,0,57,432,18,3,'#8a6652');
   for(let i=0;i<5;i++){
    line(c,0,118+i*75,432,118+i*75,'#5c4442',4);
    for(let j=0;j<6;j++){const x=150+j*40;
     rounded(c,x,87+i*74,27,31,2,['#7f594c','#646f68','#8e795b'][(i+j)%3],'#3e3035',1);}
   }
   rounded(c,179,107,89,173,8,'#2a2931','#ad825c',8);
   rounded(c,190,121,66,140,3,'#765d50');
   const beam=c.createRadialGradient(220,278,0,220,278,270);
   beam.addColorStop(0,'#d9a2672b');beam.addColorStop(1,'#d9a26700');
   rounded(c,-20,0,472,560,0,beam);
  }else if(kind==='cafe'){
   // Warm vaulted cafe window and a dedicated service counter.
   rounded(c,160,56,225,278,84,'#263749','#b79476',11);
   c.save();c.beginPath();c.roundRect(170,66,205,258,76);c.clip();
   const window=c.createLinearGradient(0,67,0,330);
   window.addColorStop(0,'#233a50');window.addColorStop(1,'#4d6362');
   rounded(c,170,66,205,260,0,window);
   circle(c,295,127,29,'#f6d0a1');
   polygon(c,[[162,324],[212,241],[260,278],[313,222],[382,326]],'#283c45');
   c.restore();
   line(c,270,68,270,328,'#bc9275',7);
   rounded(c,0,405,432,22,2,'#ac795f');
  }else if(kind==='home'){
   rounded(c,161,72,232,252,8,'#343e4f','#c4ab8f',9);
   c.save();c.beginPath();c.rect(169,80,217,236);c.clip();
   this.skyline(t,P);c.restore();
   line(c,276,76,276,326,'#c1a68e',6);
   rounded(c,0,411,432,18,3,'#c2a186');
   rounded(c,81,470,270,160,55,'#65515e','#957c80',4);
  }else if(kind==='office'){
   // Modular ceiling, luminous wall strips and panoramic glass in place of home walls.
   for(let j=0;j<7;j++)line(c,0,44+j*64,432,44+j*64,'#334d65',1);
   rounded(c,120,80,276,298,4,'#0d1a2c','#7c9aa7',5);
   c.save();c.beginPath();c.rect(127,86,263,282);c.clip();this.skyline(t,P);c.restore();
   line(c,257,88,257,371,'#96abb5',5);
   rounded(c,0,410,432,20,2,'#476176');
  }
  // Different material palettes for floor perspective; no shared studio chairs.
  const floor=c.createLinearGradient(0,465,0,768);
  floor.addColorStop(0,tones[2]);floor.addColorStop(1,'#121925');
  rounded(c,0,465,432,303,0,floor);
  const origin=kind==='office'?230:kind==='cafe'?272:kind==='archive'?190:220;
  for(let i=-4;i<=7;i++){
   const x=i*75;
   line(c,origin,463,x*1.5,769,kind==='cafe'?'#6d5550':'#394151',1.6);
  }
  for(let y=505;y<=755;y+=45)line(c,0,y,432,y,kind==='archive'?'#49353d':'#3b414f',1.5);
 }
 // Scene-sensitive environmental set dressing; light CPU canvas objects, no textures or API calls.
 interior(t,P,kind='studio'){
  const c=this.c;if(this.options.characterStyle==='graphic'&&kind==='archive'){this.comicSet(t,P,'archive');return;}this.interiorBase(t,P,kind);
  if(kind==='archive'){
   // Old library wall: depth from shelves, varied book spines and shaded desk lamp.
   c.save();c.globalAlpha=.91;
   rounded(c,15,81,119,287,6,'#382b30','#9c775b',6);
   for(let shelf=0;shelf<4;shelf++){
    const yy=104+shelf*65;
    for(let i=0;i<8;i++){const ht=27+(i*11+shelf*7)%24;
     rounded(c,22+i*13.3,yy+49-ht,11,ht,2,['#9b6e4f','#71516b','#63776b','#b08659'][(i+shelf)%4],'#4e3740',1);
    }
    rounded(c,18,yy+51,114,7,2,'#a17750');
   }
   rounded(c,309,108,95,124,7,'#553d38','#c19a6b',5);
   rounded(c,320,121,73,96,3,'#c5b28a');
   for(let k=0;k<5;k++)line(c,332,144+k*12,382-(k%2)*13,144+k*12,'#807058',3);
   c.restore();
  }else if(kind==='cafe'){
   // Warm hanging lamps, shallow wall signage and a coffee table.
   c.save();c.globalAlpha=.95;
   rounded(c,16,93,150,186,14,'#293746','#a78564',7);
   rounded(c,26,107,131,157,8,'#435464');
   for(let i=0;i<4;i++){line(c,30,241-i*27,152,241-i*27,'#96aa98',2)}
   line(c,314,18,314,130,'#bc936a',4);
   c.shadowColor=P.accent;c.shadowBlur=18;circle(c,314,150,29,'#f3bf71');c.shadowBlur=0;
   rounded(c,272,340,132,44,12,'#704f46','#cc9471',5);
   rounded(c,275,380,14,128,4,'#503c42');rounded(c,386,380,14,128,4,'#503c42');
   rounded(c,305,321,42,21,8,'#e2c4a0');circle(c,350,332,11,null,'#e2c4a0',4);
   c.restore();
  }else if(kind==='office'){
   c.save();c.globalAlpha=.96;
   rounded(c,9,90,161,259,8,'#19243b','#506480',5);
   for(let k=0;k<4;k++){rounded(c,20,101+k*55,138,47,4,'#273b57');rounded(c,32,116+k*55,77+(k*13)%29,5,2,'#557a92')}
   rounded(c,271,126,146,142,9,'#222b3b','#7a8297',5);
   rounded(c,284,141,119,111,4,'#2c455e');
   for(let k=0;k<5;k++)line(c,297,169+k*15,381-(k%2)*11,169+k*15,k%2?P.secondary:P.accent,2);
   rounded(c,20,332,395,41,7,'#54474c','#b1917f',4);
   c.restore();
  }else if(kind==='home'){
   c.save();c.globalAlpha=.96;
   rounded(c,18,78,183,204,11,'#283448','#bea17c',6);
   rounded(c,31,95,155,174,4,'#556273');
   polygon(c,[[31,262],[61,202],[101,228],[135,171],[185,258]],'#344d5a');
   rounded(c,289,132,101,135,9,'#5d4f4d','#c3a18b',5);
   rounded(c,300,144,78,111,3,'#384052');
   circle(c,337,196,24,'#cfb083');
   rounded(c,30,370,99,79,12,'#726a61','#b3a18e',4);
   rounded(c,44,356,75,24,10,'#887d6d');
   c.restore();
  }else if(kind==='workshop'){
   c.save();c.globalAlpha=.95;
   rounded(c,14,105,133,251,10,'#12243a','#508f9a',4);
   rounded(c,26,120,109,116,6,'#14374d');
   for(let i=0;i<7;i++){rounded(c,35,143+i*12,61+(i*17)%27,4,1,i%2?P.accent:P.secondary)}
   for(let i=0;i<5;i++){circle(c,40+i*21,272,8,i%2?P.secondary:P.accent);line(c,40+i*21,279,40+i*21,297,'#738b91',2)}
   rounded(c,276,96,137,57,9,'#19283e','#617a85',3);
   c.fillStyle='#a4d8d2';c.font='bold 12px sans-serif';c.fillText('MOTION / LAB',284,129);
   c.restore();
  }
 }
 // V6 set collection. All environments are deterministic Canvas art, no downloaded textures.
 // Background decoration is drawn before animated character rigs.
 exterior(t,P,kind='city'){
  const c=this.c;if(this.options.characterStyle==='graphic'&&kind==='alley'){this.comicSet(t,P,'alley');return;}this.skyline(t,P);
  if(kind==='alley'){
   const g=c.createLinearGradient(0,310,0,660);
   g.addColorStop(0,'#253044');g.addColorStop(1,'#111b2d');
   rounded(c,0,358,W,410,0,g);
   for(let i=0;i<12;i++){const y=412+i*24;line(c,0,y,W,y,'#435166',1)}
   // Two rows of buildings, strong perspective.
   polygon(c,[[0,0],[120,0],[85,378],[0,566]],'#172337','#34445c',3);
   polygon(c,[[432,0],[313,0],[340,392],[432,568]],'#152338','#344158',3);
   for(let i=0;i<6;i++){
    const y=103+i*60;rounded(c,7,y,50,33,2,'#273b55');
    rounded(c,374,y+14,51,29,2,'#344154');
    if(i%2===0){rounded(c,21,y+6,20,10,2,'#d4ac79');rounded(c,389,y+19,18,9,2,'#d79b71')}
   }
   line(c,80,0,123,386,'#708394',2);line(c,354,0,314,395,'#60738a',2);
  }else if(kind==='station'){
   rounded(c,0,397,W,371,0,'#28334b');
   for(let i=0;i<8;i++)line(c,0,449+i*39,W,449+i*39,'#3b4963',1);
   rounded(c,29,158,377,246,10,'#293a50','#8291a0',4);
   for(let i=0;i<5;i++){
    const x=47+i*73;rounded(c,x,174,60,165,3,'#405b70','#8799a8',2);
    rounded(c,x+8,181,44,114,3,i%2?'#203b55':'#28475d');
   }
   rounded(c,21,360,386,47,4,'#b2a07b','#d6c29a',2);
   line(c,28,360,410,360,'#d3bd91',6);
   for(let i=0;i<5;i++){line(c,48+i*83,365,67+i*83,434,'#5b7281',6)}
   // Clock and platform sign.
   circle(c,323,87,36,'#d7c3a0','#36445b',6);
   line(c,323,87,323,65,'#334050',4);line(c,323,87,338,95,'#334050',3);
  }else if(kind==='park'){
   const sky=c.createLinearGradient(0,0,0,550);sky.addColorStop(0,'#193454');sky.addColorStop(1,'#536b68');
   rounded(c,0,0,W,495,0,sky);
   circle(c,319,105,30,'#f0cc8b');
   for(let layer=0;layer<2;layer++)for(let i=0;i<9;i++){
    const x=i*61-34+layer*18+Math.sin(t*.3+i)*2, y=330+layer*73;
    line(c,x,y,x+7,y+130,'#283b38',layer?22:13);
    for(let j=0;j<4;j++)circle(c,x-36+j*24,y+Math.sin(j*3+i)*15,27,layer?'#264b43':'#315d54');
   }
   rounded(c,0,486,W,282,0,'#293e3c');
   for(let i=0;i<7;i++)line(c,216,481,(-60+i*100),768,'#627063',1.5);
   rounded(c,20,457,390,14,3,'#8b725e');
  }
 }
 // Each new set has its own layout, palette and architectural/prop layer.
 environment(t,P,id){
  if(this.options.characterStyle==='graphic'&&SPATIAL_SETS.has(id)){this.spatialSet(t,P,id);return true;}
  const e=EXTRA_SETS[id];if(!e)return false;
  if(this.options.characterStyle==='graphic'&&CUSTOM_ART_SETS.has(id)){this.illustratedSet(t,P,id);return true;}
  if(this.options.characterStyle==='graphic'&&id==='factory'){this.comicSet(t,P,id);return true;}
  const c=this.c,{base,kind,a,b}=e;
  if(['station','park','alley'].includes(base))this.exterior(t,P,base);else this.interior(t,P,base);
  c.save();
  if(['water','boats','mountains','dunes','forest','houses','bridge','planes','tunnel','snow','rain','market','plaza'].includes(kind)){
   const sky=c.createLinearGradient(0,0,0,465);sky.addColorStop(0,tint(a,.66));sky.addColorStop(1,b);rounded(c,0,0,432,455,0,sky);
   if(kind==='mountains'||kind==='dunes'){for(let i=0;i<5;i++){const x=i*110-40,y=220+(i%2)*60;polygon(c,[[x-105,455],[x,y],[x+155,455]],tint(a,.73+i*.08));if(kind==='mountains')polygon(c,[[x-28,y+48],[x,y],[x+37,y+63],[x+9,y+46]],b);}}
   else if(kind==='forest'){for(let i=0;i<12;i++){const x=i*45-30,h=110+(i*31)%110;line(c,x,450,x,450-h,'#413b31',9);for(let j=0;j<3;j++)polygon(c,[[x-34,430-j*36],[x,450-h-j*17],[x+34,430-j*36]],tint(a,.7+(i%3)*.14));}}
   else if(kind==='water'||kind==='boats'){rounded(c,0,275,432,185,0,a);for(let i=0;i<19;i++){let y=284+i*9,x=(i*73+t*19)%470-30;line(c,x,y,x+54+(i%4)*11,y,tint(b,.93),1.5);}if(kind==='boats')for(let i=0;i<3;i++){const x=70+i*133;polygon(c,[[x-45,355],[x+55,355],[x+32,376],[x-25,376]],'#4b4d52');line(c,x,350,x,270,b,3);polygon(c,[[x+3,276],[x+45,335],[x+3,335]],b);}}
   else if(kind==='bridge'){for(let i=0;i<2;i++){let x=65+i*302;rounded(c,x,90,18,350,2,a);for(let j=0;j<7;j++)line(c,x+9,90,216+(j-3)*58,420,b,2);}line(c,0,425,432,425,a,12);}
   else if(kind==='tunnel'){for(let i=0;i<7;i++){let x=i*20,y=i*28;rounded(c,x,y,432-2*x,440-y,80,null,tint(a,.45+i*.08),12);}rounded(c,150,140,132,240,40,'#172331');}
   else if(kind==='planes'){for(let i=0;i<2;i++){const x=(t*17+i*210)%540-50;polygon(c,[[x-75,290],[x+53,290],[x+82,304],[x+10,311],[x-21,348],[x-36,348],[x-24,310],[x-75,310]],b,a,2);}}
   else if(kind==='plaza'){
    // Outdoor civic square: distant skyline, historic facade, steps and open sky.
    for(let i=0;i<7;i++){const x=i*75-32,y=204+(i*29)%66;rounded(c,x,y,68,220,0,tint(a,.7+i%3*.08));for(let row=0;row<4;row++)for(let col=0;col<2;col++)rounded(c,x+12+col*24,y+17+row*40,14,24,2,tint(b,.72));}
    polygon(c,[[55,240],[216,166],[377,240]],tint(b,.78));
    rounded(c,65,240,302,195,0,tint(a,.87));
    for(let i=0;i<6;i++){const x=82+i*51;rounded(c,x,251,13,162,3,tint(b,.86));}
    rounded(c,186,280,60,131,3,tint(a,.49));
    for(let i=0;i<4;i++)rounded(c,61-i*6,414+i*7,310+i*12,7,0,tint(b,.65-i*.045));
   }
   else if(kind==='houses'||kind==='market'){for(let i=0;i<5;i++){const x=i*94-18,y=220+(i%2)*52;rounded(c,x,y,83,180,2,a);polygon(c,[[x-8,y],[x+40,y-54],[x+91,y]],tint(b,.75));rounded(c,x+25,y+87,34,76,3,tint(a,.6));if(kind==='market')for(let j=0;j<4;j++)rounded(c,x+j*21,y+12,21,34,0,j%2?b:'#a55745');}}
   else {for(let i=0;i<7;i++){let x=i*70-15;rounded(c,x,115+(i%3)*58,60,330,0,tint(a,.65+i%3*.12));for(let y=160+(i%3)*58;y<420;y+=42)rounded(c,x+12,y,28,23,2,b);}for(let i=0;i<48;i++){const x=(i*83+t*(kind==='rain'?85:11))%432,y=(i*37+t*(kind==='rain'?200:25))%465;line(c,x,y,x+(kind==='rain'?-9:1),y+(kind==='rain'?23:2),b,kind==='rain'?1:2);}}
  }else{
   const wall=c.createLinearGradient(0,0,432,455);wall.addColorStop(0,tint(a,.69));wall.addColorStop(1,a);rounded(c,0,0,432,454,0,wall);
   for(let i=0;i<5;i++)line(c,i*108,0,i*108,450,tint(b,.65),2);
   if(kind==='shelves'||kind==='racks'||kind==='crates'||kind==='screens'){for(let i=0;i<3;i++){let x=20+i*137;rounded(c,x,70,122,347,5,tint(a,.55),b,3);for(let j=0;j<5;j++){let y=86+j*63;if(kind==='shelves')for(let k=0;k<7;k++)rounded(c,x+8+k*15,y+9+(k%3)*5,12,41-(k%3)*5,2,tint(b,.65+k%4*.12));else if(kind==='crates'){rounded(c,x+9,y,104,48,2,tint(b,.7),a,2);line(c,x+12,y+4,x+103,y+44,a,2);}else{rounded(c,x+8,y,106,45,3,'#172b38');for(let k=0;k<5;k++)circle(c,x+20+k*16,y+13,3,Math.sin(t*3+k+j)>0?b:a);}}}}
   else if(kind==='columns'||kind==='stage'){for(let i=0;i<4;i++){const x=20+i*126;rounded(c,x,40,27,383,5,b);rounded(c,x-8,33,43,15,3,tint(b,.8));}if(kind==='stage'){polygon(c,[[0,0],[100,0],[68,380],[0,455]],a);polygon(c,[[432,0],[332,0],[366,380],[432,455]],a);rounded(c,100,380,232,66,5,b);}}
   else if(kind==='machines'||kind==='pipes'||kind==='tubes'){for(let i=0;i<4;i++){const x=22+i*105;rounded(c,x,155,88,240,9,tint(a,.63),b,3);circle(c,x+44,198,25,b,a,4);line(c,x+44,198,x+44+17*Math.sin(t+i),198-17*Math.cos(t+i),a,3);for(let j=0;j<3;j++)line(c,x+16+j*24,249,x+16+j*24,377,b,kind==='pipes'?12:5);}}
   else if(kind==='board'||kind==='frames'){rounded(c,40,70,352,250,5,b,a,8);rounded(c,53,83,326,223,2,kind==='board'?'#254b42':'#40536b');for(let i=0;i<5;i++)line(c,75,117+i*36,300-i*11,117+i*36,b,2);}
   else if(kind==='bed'||kind==='counters'||kind==='tables'||kind==='gym'){for(let i=0;i<3;i++){const x=10+i*146;rounded(c,x,220,128,43,9,b);rounded(c,x+6,261,13,145,3,a);rounded(c,x+106,261,13,145,3,a);if(kind==='bed')rounded(c,x+6,188,100,42,14,'#d7e6e4');if(kind==='gym'){circle(c,x+25,205,23,a,b,3);circle(c,x+98,205,23,a,b,3);line(c,x+25,205,x+98,205,b,8);}}}
   else if(kind==='doors'){for(let i=0;i<3;i++){const x=24+i*137;rounded(c,x,77,110,365,5,tint(a,.63),b,5);rounded(c,x+12,97,86,149,3,tint(b,.65));circle(c,x+88,269,5,b);}}
  }
  const natural=['forest','mountains','dunes','water','houses'].includes(kind);
  const floor=c.createLinearGradient(0,454,0,768);floor.addColorStop(0,tint(a,.75));floor.addColorStop(1,tint(a,.38));rounded(c,0,454,432,314,0,floor);
  // Project equally spaced world-space seams onto the ground plane.
  // Natural locations have organic texture rather than indoor grid tiles.
  c.save();c.globalAlpha=.35;
  if(!natural){
   for(let i=-5;i<10;i++)line(c,216,454,i*105,768,tint(b,.55),1);
   for(let i=1;i<=11;i++){const y=454+314*(i/11)**2;line(c,0,y,432,y,tint(a,.91),.5+1.5*(i/11));}
  }else{
   for(let i=0;i<85;i++){
    const x=(i*137+19)%432,y=459+((i*83)%305),d=(y-454)/314;
    const len=2+d*13;
    if(kind==='forest'||kind==='houses')polygon(c,[[x,y],[x+len*.4,y-4-d*7],[x+len,y]],tint(b,.6));
    else line(c,x,y,x+len,y+1,tint(b,.7),.6+d);
   }
  }
  c.restore();
  this.worldMaterials(t,P,id);
  c.restore();return true;
 }
 // Material-specific details, batched into a handful of Canvas paths.
 // The architectural silhouettes remain unique to each environment.
 worldMaterials(t,P,id){
  const c=this.c,e=EXTRA_SETS[id];if(!e)return;
  const {kind,a,b}=e;const outdoor=['water','boats','mountains','dunes','forest','houses','bridge','planes','tunnel','snow','rain','market','plaza'].includes(kind);
  c.save();
  // Light separates foreground surfaces from distant geometry.
  const ambient=c.createRadialGradient(315,95,8,315,95,410);
  ambient.addColorStop(0,tint(b,1.1)+'40');ambient.addColorStop(1,'#111b2c00');
  rounded(c,0,0,432,455,0,ambient);
  if(!outdoor){
   // Wall texture and receding ceiling details: stone, steel, wood or plaster.
   const metal=['machines','pipes','tubes','racks','screens'].includes(kind);
   c.globalAlpha=.16;c.strokeStyle=tint(b,.92);c.lineWidth=.75;c.beginPath();
   for(let i=0;i<100;i++){
    const x=(i*137+7)%432,y=(i*89+17)%450;
    c.moveTo(x,y);c.lineTo(x+(metal?10:3+i%6),y+(metal?0:1));
   }c.stroke();
   c.globalAlpha=.50;
   for(let i=0;i<3;i++){
    const x=55+i*161;
    if(metal){rounded(c,x,22,91,5,2,tint(b,1.25));line(c,x,27,x+91,27,tint(a,.8),1);}
    else{line(c,x,0,x+8,43,tint(a,.5),2);rounded(c,x-16,43,48,8,3,tint(b,1.12));}
   }
   // Baseboards with contact occlusion.
   const contact=c.createLinearGradient(0,432,0,479);
   contact.addColorStop(0,'#111a2400');contact.addColorStop(.48,'#111a2480');contact.addColorStop(1,'#111a2400');
   c.globalAlpha=.65;rounded(c,0,432,432,47,0,contact);
  }else{
   // Atmospheric perspective keeps distant features softer than the near ground.
   const mist=c.createLinearGradient(0,100,0,455);
   mist.addColorStop(0,tint(b,1.05)+'00');mist.addColorStop(.72,tint(b,1.05)+'22');mist.addColorStop(1,tint(b,1.05)+'06');
   c.globalAlpha=.72;rounded(c,0,0,432,455,0,mist);
   if(kind==='rain'||kind==='water'||kind==='boats'){
    c.globalAlpha=.24;
    for(let i=0;i<21;i++){const y=475+(i*37)%245,x=(i*97)%432,w=8+(y-455)*.09;line(c,x,y,x+w,y,tint(b,1.1),.9);}
   }
  }
  c.restore();
 }
 // Graphic-novel sets built around a shared vanishing point rather than
 // frontal wall panels. All coordinates are world-space and deterministic.
 comicSet(t,P,kind){
  const c=this.c,archive=kind==='archive',factory=kind==='factory';
  const vp=[218,326],ground=factory?'#596363':archive?'#695143':'#435161';
  c.save();
  const sky=c.createLinearGradient(0,0,0,480);
  sky.addColorStop(0,factory?'#283a44':archive?'#342b30':'#243449');
  sky.addColorStop(1,factory?'#89908a':archive?'#a68c6e':'#b49a84');
  rounded(c,0,0,432,768,0,sky);
  const floor=c.createLinearGradient(0,326,0,768);
  floor.addColorStop(0,tint(ground,1.28));floor.addColorStop(1,tint(ground,.58));
  rounded(c,0,326,432,442,0,floor);
  // perspective paving, not a constant-size grid
  c.save();c.globalAlpha=.45;
  for(let i=-7;i<=7;i++)line(c,vp[0],vp[1],216+i*112,768,tint(ground,.53),1.6);
  for(let i=1;i<=12;i++){const y=326+442*(i/12)**2;line(c,0,y,432,y,tint(ground,.55),.5+i*.11);}
  c.restore();
  if(archive){
   // Receding bookshelves: visible side faces, shelf boards and book spines
   // converge at the same vanishing point. Central aisle stays unobstructed.
   for(const side of [-1,1]){
    c.save();if(side===1){c.translate(432,0);c.scale(-1,1);}
    polygon(c,[[0,0],[201,257],[201,405],[0,565]],'#443333','#30242a',2);
    for(let row=0;row<6;row++){
     const y=17+row*85,far=274+row*20;
     polygon(c,[[0,y],[201,far],[201,far+8],[0,y+15]],'#886d53','#4b382e',1);
     for(let j=0;j<10;j++){
      const u=j/10,v=(j+.78)/10,x=201*u,xx=201*v;
      const y1=y+15+(far+8-y-15)*u,y2=y+15+(far+8-y-15)*v;
      const ht=49*(1-u)+11;
      polygon(c,[[x,y1],[xx,y2],[xx,y2+ht*.91],[x,y1+ht]],['#6e534a','#927354','#58656a','#665d49','#a18259'][(j+row)%5],'#392d2c',.85);
      if(j%3===0)line(c,x+2,y1+ht*.25,xx-1,y2+ht*.25,'#b69a72',.8);
     }
    }
    for(let j=0;j<5;j++){const u=j/4,x=201*u;line(c,x,257*u,x,565+(405-565)*u,'#a28460',7*(1-u)+2);}
    c.restore();
   }
   rounded(c,190,240,52,117,3,'#655342','#bf9f77',2);
   rounded(c,196,247,40,66,1,'#a4a69b');
   for(let i=1;i<=2;i++)line(c,196+i*13,247,196+i*13,313,'#645344',1.4);
   const beam=c.createLinearGradient(215,254,45,620);beam.addColorStop(0,'#f7dda944');beam.addColorStop(1,'#f7dda900');
   polygon(c,[[195,254],[235,254],[300,690],[38,690]],beam);
  }else if(factory){
   // Steel roof trusses and side rows of equipment, with moving flywheels.
   for(let i=0;i<6;i++){
    const u=i/6,x=218*(1-u),y=40+u*251,xx=432-x;
    line(c,x,y,xx,y,'#29383b',9*(1-u)+2);
    line(c,x,y,216,y+43*(1-u),'#8b9896',2);
    line(c,216,y+43*(1-u),xx,y,'#8b9896',2);
   }
   for(const side of [-1,1])for(let i=3;i>=0;i--){
    const depth=1-i*.21,x=216+side*(45+116*depth),y=344+126*depth,w=112*depth,h=160*depth;
    polygon(c,[[x-w/2,y-h],[x+w*.28,y-h],[x+w/2,y-h+18*depth],[x+w/2,y],[x-w/2,y]],'#495d61','#27383d',2);
    rounded(c,x-w*.40,y-h*.89,w*.68,h*.72,2,'#61767b','#263d42',1.5);
    circle(c,x,y-h*.50,27*depth,'#273b40','#9eaaa5',2);
    for(let j=0;j<5;j++){const a=t*.8+j*Math.PI*2/5;line(c,x,y-h*.50,x+Math.cos(a)*22*depth,y-h*.50+Math.sin(a)*22*depth,'#a2aaa0',3*depth);}
    circle(c,x,y-h*.50,5*depth,'#b4b4a0');
    rounded(c,x-w*.3,y-h*.12,w*.6,10*depth,1,'#273b40');
   }
   for(let i=0;i<4;i++){const y=78+i*50;rounded(c,182+i*6,y,68-i*12,5,1,'#e8d8ac');}
  }else{
   // Stone streets: two receding facades with sills, window recesses and cornices.
   for(const side of [-1,1]){
    c.save();if(side===1){c.translate(432,0);c.scale(-1,1);}
    polygon(c,[[0,0],[194,242],[194,383],[0,597]],'#394958','#202d3c',2);
    for(let col=0;col<5;col++){
     const u=col/5,x=u*194,ww=36*(1-u)+6,top=242*u,base=597+(383-597)*u;
     line(c,x,top,x,base,'#24333f',2.5);
     for(let row=0;row<5;row++){
      const yy=top+23*(1-u)+row*(base-top)*.16,hh=42*(1-u)+9;
      polygon(c,[[x+3,yy],[x+ww,yy+ww*.38],[x+ww,yy+ww*.38+hh],[x+3,yy+hh]],'#202e3b','#73818a',1);
      if((col+row)%3===0)polygon(c,[[x+6,yy+4],[x+ww-3,yy+ww*.38+4],[x+ww-3,yy+hh-2],[x+6,yy+hh-5]],'#b99b6b');
      line(c,x+3,yy+hh,x+ww+2,yy+ww*.38+hh,'#90928a',2);
     }
    }
    line(c,0,592,194,382,'#90918a',3);
    c.restore();
   }
   for(let i=0;i<5;i++){const x=28+i*12,y=430-i*26,h=110-i*17;line(c,x,y,x,y-h,'#202d35',3);circle(c,x,y-h,6-i*.65,'#e6bd82');}
  }
  c.restore();
 }
 // Dedicated full-frame sets. Do not layer stock office walls or a generic
 // perspective overlay on them. World-space actors remain in the centre aisle.
 illustratedSet(t,P,id){
  const c=this.c;
  const fill=(x,y,w,h,col)=>rounded(c,x,y,w,h,0,col);
  const grad=(x,y,u,v,a,b)=>{const g=c.createLinearGradient(x,y,u,v);g.addColorStop(0,a);g.addColorStop(1,b);return g;};
  const stroke=(pts,col,lw=1)=>{c.beginPath();c.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)c.lineTo(...pts[i]);c.strokeStyle=col;c.lineWidth=lw;c.stroke();};
  c.save();
  if(id==='forest'){
   fill(0,0,W,H,grad(0,0,0,768,'#183b3b','#b1ac79'));
   // Three separate atmospheric tree planes, with varied species and bark.
   for(let row=0;row<3;row++){
    const d=.32+row*.30,base=390+row*66;
    for(let j=0;j<10;j++){
     const x=(j*91+row*49)%492-30,hh=(125+(j*73)%160)*d+120,ww=(8+(j*13)%15)*d;
     const col=['#637c6e','#3b594e','#283e38'][row];
     polygon(c,[[x-ww,base],[x-ww*.45,base-hh],[x+ww*.4,base-hh],[x+ww*1.4,base]],col);
     for(let k=0;k<4;k++){
      const y=base-hh*(.42+k*.13),side=k%2?1:-1;
      stroke([[x,y],[x+side*40*d,y-39*d],[x+side*65*d,y-53*d]],col,3.4*d);
      circle(c,x+side*42*d,y-46*d,28*d,tint(col,1.18));
     }
    }
   }
   polygon(c,[[0,444],[164,381],[216,376],[275,390],[432,477],[432,768],[0,768]],'#435543');
   polygon(c,[[199,392],[229,389],[262,474],[323,574],[410,768],[32,768],[112,602],[167,480]],grad(0,390,0,768,'#b1aa7b','#776449'));
   for(let i=0;i<140;i++){
    const y=457+(i*83)%310,d=(y-440)/328,x=(i*137+17)%432;
    if(Math.abs(x-216)>24+153*d){const w=4+9*d;stroke([[x-w,y],[x,y-5-8*d],[x+w*.65,y]],i%2?'#879164':'#263e34',.6+d);}
    else stroke([[x,y],[x+3+9*d,y+1]],i%2?'#b8a17d':'#655a44',.65+d);
   }
   for(const side of [-1,1]){
    const x=side<0?18:412;polygon(c,[[x-24,610],[x-13,45],[x+4,-30],[x+20,610],[x+44,632],[x-38,632]],'#26352d','#172822',2);
    for(let k=0;k<7;k++)stroke([[x-12+k*5,72],[x-15+k*5,254],[x-7+k*4,540]],'#526049',1.1);
   }
  }else if(['river','beach','mountain'].includes(id)){
   this.paintLandscape(t,P,id);
  }else{
   const theatre=id==='theatre',library=id==='library',hospital=id==='hospital';
   const wall=theatre?'#513b43':library?'#78624d':hospital?'#809b9c':'#6e8d91';
   const dark=tint(wall,.52),light=tint(wall,1.35);
   fill(0,0,W,H,grad(0,0,0,768,dark,wall));
   polygon(c,[[0,0],[432,0],[336,145],[96,145]],tint(wall,.7));
   polygon(c,[[0,0],[96,145],[96,424],[0,560]],dark);
   polygon(c,[[432,0],[336,145],[336,424],[432,560]],tint(wall,.67));
   fill(96,145,240,279,wall);
   polygon(c,[[0,560],[96,424],[336,424],[432,560],[432,768],[0,768]],grad(0,424,0,768,tint(wall,.96),dark));
   for(let i=-5;i<=5;i++)stroke([[216,424],[216+i*104,768]],tint(wall,.56),1.1);
   for(let i=1;i<9;i++){const y=424+344*(i/9)**2;stroke([[0,y],[432,y]],tint(wall,.59),1);}
   if(theatre){
    // Stage curtains, a proscenium and tiered seat backs. Keep the aisle clear.
    rounded(c,84,105,264,283,40,'#272833','#ba9465',8);
    rounded(c,100,126,232,253,34,grad(0,126,0,379,'#55404b','#6d534f'));
    for(const side of [-1,1]){
     const x=side<0?100:332;
     polygon(c,[[x,115],[x-side*82,115],[x-side*58,297],[x-side*29,387],[x,387]],'#713b4e','#482a36',1.7);
     for(let i=0;i<6;i++)stroke([[x-side*(i*12),126],[x-side*(i*8+8),250],[x-side*(i*4+9),374]],'#a45e67',2);
    }
    polygon(c,[[80,385],[352,385],[372,419],[60,419]],'#ad865d','#57443f',1.5);
    for(let row=0;row<3;row++)for(const side of [-1,1])for(let j=0;j<2;j++){const d=.55+row*.20,x=216+side*(72+j*58)*d,y=448+row*64;rounded(c,x-24*d,y,48*d,41*d,9*d,'#623a4b','#301f2c',2);stroke([[x-20*d,y+35*d],[x+20*d,y+35*d]],'#9b5860',1.4);}
   }else if(library){
    for(const side of [-1,1])for(let j=0;j<4;j++){
     const d=1-j*.20,x=216+side*(45+130*d),y=440+d*75,w=75*d,h=310*d;
     fill(x-w/2,y-h,w,h,'#4e4038');
     polygon(c,[[x+w/2,y-h],[x+w*.68,y-h-18*d],[x+w*.68,y-18*d],[x+w/2,y]],'#372d2a');
     for(let row=0;row<5;row++){
      const yy=y-h+(row+1)*h/5;fill(x-w/2,yy-4*d,w,5*d,'#ba966c');
      for(let k=0;k<6;k++){const hh=(31+(k*13+row*7)%18)*d;fill(x-w*.43+k*w*.14,yy-hh-4*d,w*.11,hh,['#ad815c','#5c6761','#795857','#c0a77b'][(k+row+j)%4]);}
     }
    }
    rounded(c,178,189,76,160,34,'#c1b29a','#665044',5);
   }else{
    // Glass divisions and light sources, with clinic/lab-specific furnishings.
    for(let j=0;j<3;j++){const x=109+j*75;rounded(c,x,163,67,152,3,grad(x,163,x+67,315,'#a9c6c5','#63878e'),'#45636c',2);stroke([[x+7,172],[x+7,306]],'#d4ded5',1.6);}
    for(let j=0;j<4;j++){const y=30+j*28;rounded(c,164+j*12,y,104-j*24,8,2,'#dce7d7');}
    for(const side of [-1,1])for(let j=0;j<2;j++){
     const d=1-j*.32,x=216+side*(80+94*d),y=459+75*d,w=91*d;
     polygon(c,[[x-w*.55,y-88*d],[x+w*.55,y-88*d],[x+w*.68,y-105*d],[x-w*.4,y-105*d]],'#d0dbce','#5c7478',1.3);
     fill(x-w*.55,y-88*d,w*1.1,14*d,'#9bb5b5');
     for(const k of [-1,1])stroke([[x+k*w*.43,y-74*d],[x+k*w*.43,y]],'#415d66',5*d);
     if(hospital){rounded(c,x-w*.44,y-112*d,w*.9,22*d,7*d,'#e0e4d8');rounded(c,x-w*.42,y-118*d,w*.33,13*d,4*d,'#edf0e7');}
     else{
      for(let k=0;k<3;k++){const xx=x-w*.32+k*20*d;rounded(c,xx,y-(139+k*3)*d,10*d,32*d,3*d,['#6c9e8f','#b4bd84','#92b8bf'][k],'#d2dfd6',1);circle(c,xx+5*d,y-(120+k*3)*d,2*d,'#c6e4d1');}
      rounded(c,x+16*d,y-145*d,35*d,29*d,2*d,'#263e48','#94aeb0',1);
      stroke([[x+20*d,y-132*d],[x+27*d,y-138*d],[x+35*d,y-126*d],[x+45*d,y-137*d]],'#9dd3b7',1);
     }
    }
   }
  }
  c.restore();
 }
 // Painterly landscape geometry: irregular ridges, atmospheric depth, shoreline
 // curvature and terrain-specific texture, not repeated triangular silhouettes.
 paintLandscape(t,P,id){
  const c=this.c,mountain=id==='mountain',beach=id==='beach',W=432,H=768;
  const lerp=(x,y,u)=>x+(y-x)*u;
  const rand=(i,seed=0)=>{const q=Math.sin(i*127.1+seed*311.7+19.19)*43758.5453;return q-Math.floor(q);};
  const grad=(x,y,u,v,a,b)=>{const g=c.createLinearGradient(x,y,u,v);g.addColorStop(0,a);g.addColorStop(1,b);return g;};
  const horizon=mountain?381:beach?345:375;
  c.save();rounded(c,0,0,W,H,0,grad(0,0,0,horizon+120,mountain?'#536d8b':'#416f85',mountain?'#d4d8c7':'#ead0ab'));
  const glow=c.createRadialGradient(316,136,4,316,136,177);glow.addColorStop(0,'#fff5cd80');glow.addColorStop(.30,'#f4e1b640');glow.addColorStop(1,'#f3dca300');
  rounded(c,0,0,W,410,0,glow);
  if(!mountain)circle(c,316,136,27,'#f9e6b9');
  for(let j=0;j<9;j++){
   const x=rand(j,12)*480-24,y=35+rand(j,20)*190,w=30+rand(j,3)*95;
   c.save();c.globalAlpha=.10+rand(j,4)*.12;c.beginPath();c.moveTo(x-w,y+7);
   c.bezierCurveTo(x-w*.5,y-9,x-w*.08,y-16,x+w*.36,y-7);
   c.bezierCurveTo(x+w*.82,y-6,x+w,y+1,x+w*1.3,y+7);
   c.quadraticCurveTo(x,y+16,x-w,y+7);c.fillStyle='#fff1d9';c.fill();c.restore();
  }
  // Irregular interlocking ridges; finer angular rock faces and distant haze.
  for(let row=0;row<4;row++){
   const base=horizon-12+row*(mountain?15:8),amp=mountain?108+row*22:18+row*6;
   const colors=mountain?['#b0b9be','#8f9da9','#718794','#506774']:['#b0bbb9','#91a5a9','#798f94','#647d80'];
   const col=colors[row],pts=[];
   for(let j=0;j<=44;j++){
    const x=-25+j*11,y=base-amp*(.20+.44*Math.pow(Math.abs(Math.sin(j*.173+row*1.6)),1.6)+.26*rand(Math.floor(j/3),row+20)+.10*rand(j,row+50));
    pts.push([x,y]);
   }
   polygon(c,[[-25,base+35],...pts,[459,base+35]],grad(0,base-amp,0,base+30,tint(col,1.16),col));
   if(mountain){
    for(let j=3;j<41;j+=4){
     const [x,y]=pts[j],left=pts[j-2],right=pts[j+2];
     polygon(c,[[x,y],[x-7,lerp(y,base,.50)],[x+12,base+8],right],tint(col,.80+rand(j,row)*.16));
     if(row<3&&y<base-amp*.48)polygon(c,[left,[x,y],[x+9,y+13],[x+4,y+10],[x-4,y+23],[x-10,y+12]],tint('#dfe3dd',.92+row*.03));
    }
   }
   const mist=grad(0,base-22,0,base+22,'#cad4cf00','#d5d7c850');
   rounded(c,0,base-22,W,44,0,mist);
  }
  if(mountain){
   // Overlapping rock shelves and a walkable trail keep the silhouette readable.
   c.beginPath();c.moveTo(0,420);c.bezierCurveTo(64,386,104,405,159,431);c.bezierCurveTo(238,454,300,414,432,460);c.lineTo(432,H);c.lineTo(0,H);c.closePath();
   c.fillStyle=grad(0,415,0,H,'#919b8b','#4a5c58');c.fill();
   c.beginPath();c.moveTo(192,432);c.bezierCurveTo(244,470,131,506,104,591);c.lineTo(42,H);c.lineTo(325,H);c.bezierCurveTo(304,625,247,522,238,432);c.closePath();c.fillStyle=grad(0,432,0,H,'#b5aa90','#847762');c.fill();
   for(let i=0;i<100;i++){
    const x=rand(i,22)*W,y=458+rand(i,44)*310,d=(y-435)/333,size=(2+rand(i,63)*15)*d;
    if(Math.abs(x-216)<65+d*48)continue;
    const a=tint('#68736b',.73+rand(i,12)*.48);
    polygon(c,[[x-size,y],[x-size*.75,y-size*.58],[x+size*.24,y-size*.9],[x+size*.95,y-size*.32],[x+size,y]],a);
    line(c,x-size*.7,y-size*.58,x+size*.24,y-size*.9,tint(a,1.26),.7);
   }
  }else{
   rounded(c,0,horizon,W,236,0,grad(0,horizon,0,horizon+236,'#829fa1',beach?'#397b87':'#3d6472'));
   // Narrower wavelets near horizon; moving reflections and curved foam bands.
   for(let j=0;j<83;j++){
    const d=rand(j,4),y=horizon+8+d*d*220,x=((rand(j,31)*520+t*(3+d*11))%520)-44,w=7+d*d*(34+rand(j,25)*35);
    c.save();c.globalAlpha=.14+.24*d;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+w*.42,y-2*d,x+w,y+Math.sin(t*.8+j)*d);
    c.strokeStyle=j%4===0?'#e6d5b4':'#bad1ce';c.lineWidth=.55+d*.65;c.stroke();c.restore();
   }
   const shore=(x)=>beach?512-17*Math.sin(x/W*Math.PI)+37*x/W:557-64*x/W;
   c.beginPath();c.moveTo(0,shore(0));for(let x=0;x<=432;x+=12)c.lineTo(x,shore(x));c.lineTo(W,H);c.lineTo(0,H);c.closePath();
   c.fillStyle=grad(0,490,0,H,beach?'#d9c3a0':'#89908a',beach?'#a18a68':'#545e61');c.fill();
   if(beach){
    for(let band=0;band<3;band++){
     c.beginPath();for(let x=0;x<=432;x+=6){const y=shore(x)-band*10+Math.sin(x*.03+t*1.5+band)*2.4; if(x===0)c.moveTo(x,y);else c.lineTo(x,y);}
     c.strokeStyle=band===0?'#e8e4d1':'#e6e8db';c.globalAlpha=band===0?.72:.20;c.lineWidth=band===0?2.5:1.3;c.stroke();
    }c.globalAlpha=1;
   }else{
    for(let i=0;i<7;i++){const x=i*76-12,y=shore(x);line(c,x,y,x,y-76,'#40535c',4.5);}
    line(c,0,shore(0)-76,432,shore(432)-76,'#3b5059',5);line(c,0,shore(0)-46,432,shore(432)-46,'#76868a',2.2);
   }
   for(let i=0;i<115;i++){const x=rand(i,7)*W,y=560+rand(i,8)*208,d=(y-550)/218;line(c,x,y,x+2+rand(i,9)*6*d,y+rand(i,10),beach?'#b19a79':'#707c7d',.5+d*.45);}
  }
  c.restore();
 }
 // Dedicated location geometry: one shared perspective, no generic wall overlay.
 spatialSet(t,P,id){
  const c=this.c,W=432,H=768,vx=216,vy=350;
  const g=(x,y,u,v,a,b)=>{const k=c.createLinearGradient(x,y,u,v);k.addColorStop(0,a);k.addColorStop(1,b);return k;};
  const box=(x,y,w,h,col,r=0,edge)=>rounded(c,x,y,w,h,r,col,edge,1);
  const outdoor=['bridge','square','station'].includes(id);
  c.save();
  const wall={basement:'#655b50','server-room':'#364c59',school:'#87958a',gym:'#747f87',warehouse:'#786c58',bridge:'#687b83',square:'#8d8277',station:'#627781'}[id];
  const dark=tint(wall,.46),light=tint(wall,1.32);
  box(0,0,W,H,g(0,0,0,H,outdoor?'#607f93':dark,outdoor?'#c5b6a0':wall));
  if(!outdoor){
   polygon(c,[[0,0],[432,0],[319,143],[113,143]],tint(wall,.75));
   polygon(c,[[0,0],[113,143],[113,415],[0,548]],dark);
   polygon(c,[[432,0],[319,143],[319,415],[432,548]],tint(wall,.68));
   box(113,143,206,272,g(113,143,319,415,tint(wall,1.14),wall));
   for(let i=0;i<4;i++){const d=1-i*.23,y=22+i*34;box(216-65*d,y,130*d,7*d,g(150,y,280,y,'#e6dfc1',light),2);}
  }else{
   for(let i=0;i<3;i++){const y=210+i*52;for(let j=0;j<9;j++){const x=j*58-42,h=30+(j*19+i*23)%70;box(x,y-h,49,h,tint(wall,.85+i*.09));}}
  }
  const floorY=outdoor?vy:415;
  polygon(c,[[0,outdoor?vy:548],[113,floorY],[319,floorY],[432,outdoor?vy:548],[432,H],[0,H]],g(0,floorY,0,H,light,dark));
  c.save();c.globalAlpha=.32;
  for(let i=-5;i<=5;i++)line(c,vx,floorY,vx+i*120,H,dark,1.2);
  for(let i=1;i<=9;i++){const y=floorY+(H-floorY)*(i/9)**2;line(c,0,y,W,y,dark,1.2);}
  c.restore();
  if(id==='school'){
   box(125,169,182,122,'#304e44',3,'#d2b48c');box(122,291,188,6,'#8d775b');
   for(let j=0;j<4;j++)line(c,139,190+j*19,249-j*12,190+j*19,'#b4c9b4',1.2);
   for(const side of [-1,1]){const x=216+side*165;box(x-24,165,48,139,'#a0c5c5',1,'#d2cbb4');line(c,x,165,x,304,wall,2);line(c,x-24,225,x+24,225,wall,2);}
  }else if(id==='server-room'||id==='warehouse'){
   for(const side of [-1,1])for(let j=3;j>=0;j--){const d=1-j*.22,x=vx+side*(42+130*d),y=420+100*d,w=91*d,h=310*d;
    const body=id==='server-room'?'#263641':'#785d40',edge=tint(body,.55);
    polygon(c,[[x-w/2,y-h],[x+w/2,y-h],[x+w*.64,y-h-16*d],[x-w*.34,y-h-16*d]],tint(body,1.35),edge,1);
    box(x-w/2,y-h,w,h,body,2,edge);
    polygon(c,[[x+w/2,y-h],[x+w*.64,y-h-16*d],[x+w*.64,y-16*d],[x+w/2,y]],tint(body,.62),edge,1);
    for(let k=0;k<6;k++){const yy=y-h+(k+.3)*h/6;box(x-w*.42,yy,w*.84,h*.12,tint(body,1.24),2,edge);
     if(id==='server-room'){for(let n=0;n<5;n++){line(c,x-w*.34+n*6*d,yy+8*d,x-w*.34+n*6*d,yy+19*d,'#111e29',1.4*d);}circle(c,x+w*.29,yy+9*d,2.2*d,Math.sin(t*2+k+j)>0?'#86d4b1':'#b8915d');}
     else{line(c,x-w*.35,yy+3*d,x+w*.35,yy+h*.1,edge,1.3);line(c,x-w*.35,yy+h*.1,x+w*.35,yy+3*d,edge,1.3);}
    }
   }
  }else if(id==='basement'){
   // Uneven masonry, iron pipes and a single recessed doorway.
   for(let row=0;row<8;row++)for(let col=0;col<8;col++){let x=col*60-(row%2)*30,y=128+row*34;if(x>95&&x<300)box(x,y,58,32,tint(wall,.83+(row*7+col*3)%5*.06),1);}
   box(174,185,84,230,'#2b2c2b',5,'#918477');box(182,194,68,217,'#3c3a35');circle(c,238,303,4,'#a09375');
   for(const side of [-1,1]){const x=216+side*174;line(c,x,0,x,462,'#353e40',13);line(c,x-2,0,x-2,462,'#889391',2);for(let k=0;k<5;k++)box(x-10,40+k*90,20,8,'#777d77',2);}
  }else if(id==='gym'){
   box(125,164,182,166,g(125,164,307,330,'#a9b9bb','#718b92'),3,'#4b5861');
   for(let i=1;i<3;i++)line(c,125+i*61,164,125+i*61,330,'#d0dbda',1.5);
   for(const side of [-1,1]){const x=216+side*150;line(c,x-32,380,x+32,380,'#28343c',8);circle(c,x-32,380,17,'#3a444b','#7d929b',2);circle(c,x+32,380,17,'#3a444b','#7d929b',2);}
   c.save();c.globalAlpha=.75;for(const side of [-1,1])line(c,vx+side*45,415,vx+side*135,768,'#c2b387',3);c.restore();
  }else if(id==='bridge'){
   // Distant span, towers, suspension cables and foreshortened railings.
   for(const side of [-1,1]){const x=vx+side*116;box(x-12,100,24,283,'#56666e',2,'#394b54');box(x-17,95,34,12,'#91a5a8',2);for(let j=0;j<6;j++)line(c,x,112,vx+side*(42+j*39),425,'#a4b4b7',1.4);}
   for(const side of [-1,1]){line(c,vx+side*35,327,vx+side*246,600,'#3d505a',5);line(c,vx+side*35,345,vx+side*246,654,'#9aabae',2);for(let j=0;j<6;j++){const d=(j+1)/6,x=vx+side*(35+211*d*d),y=345+309*d*d;line(c,x,y,x,y-18-58*d,'#40525b',3*d+1);}}
  }else if(id==='square'){
   for(let j=0;j<5;j++){const x=j*90-9,y=168+(j*23)%40;box(x,y,83,196,tint(wall,.87+j%3*.1),1,'#605b57');polygon(c,[[x-4,y],[x+41,y-29],[x+87,y]],'#5b6266');for(let row=0;row<3;row++)for(let col=0;col<2;col++){box(x+13+col*36,y+20+row*51,18,30,'#4b5a63',2,'#c3b49d');line(c,x+13+col*36,y+47+row*51,x+31+col*36,y+47+row*51,'#c3b49d',2);}}
   box(0,358,432,10,'#6d6c65');
  }else if(id==='station'){
   for(const side of [-1,1])for(let j=3;j>=0;j--){const d=1-j*.23,x=vx+side*(38+145*d),y=350+144*d;line(c,x,y,x,y-285*d,'#344750',9*d);line(c,x,y-285*d,vx,y-320*d,'#4d626c',5*d);}
   box(126,251,180,93,'#7f929a',7,'#415562');for(let i=0;i<4;i++)box(140+i*39,266,29,35,'#354d61',3);box(132,311,168,7,'#a6b0a6');
   line(c,119,355,0,768,'#d9b86d',4);line(c,313,355,432,768,'#d9b86d',4);
  }
  // Fixed, scale-dependent surface marks; no random per-frame flicker.
  c.save();c.globalAlpha=.22;c.strokeStyle=light;c.lineWidth=.7;c.beginPath();for(let i=0;i<90;i++){const y=450+(i*83)%312,x=(i*137+19)%432,d=(y-450)/312;c.moveTo(x,y);c.lineTo(x+2+d*9,y+1);}c.stroke();c.restore();
  c.restore();
 }
 // Shared perspective and material pass for every remaining graphic set.
 // Existing location-specific scenery is kept; near geometry is added at
 // scene edges with depth-scaled silhouettes, rather than covering the actors.
 comicDepth(t,P,id){
  if(this.options.characterStyle!=='graphic'||CUSTOM_ART_SETS.has(id)||SPATIAL_SETS.has(id)||['archive','alley','factory'].includes(id))return;
  // Cache only deterministic, time-independent depth geometry; leave
  // moving waves, blinking equipment, and all acting at full frame rate.
  const kind=EXTRA_SETS[id]?.kind||id;
  if(['water','racks','screens'].includes(kind)||this.options.disableDepthCache)return this.paintComicDepth(t,P,id);
  const w=this.canvas.width,h=this.canvas.height;
  if(!Number.isFinite(w)||!Number.isFinite(h))return this.paintComicDepth(t,P,id);
  const key=[id,w,h,P.accent,P.secondary,P.base,P.sky].join('|');
  const cache=this._depthLayerCache||(this._depthLayerCache=new Map());
  let layer=cache.get(key);
  if(!layer){
   if(typeof OffscreenCanvas!=='undefined')layer=new OffscreenCanvas(w,h);
   else if(typeof document!=='undefined'&&document.createElement){layer=document.createElement('canvas');layer.width=w;layer.height=h;}
   if(!layer)return this.paintComicDepth(t,P,id);
   const target=this.c,lc=layer.getContext('2d',{alpha:true});
   if(!lc)return this.paintComicDepth(t,P,id);
   try{this.c=lc;lc.setTransform(w/W,0,0,h/H,0,0);this.paintComicDepth(t,P,id);}
   finally{this.c=target;}
   // Only two native-size layers, including during a transition.
   if(cache.size>=2)cache.delete(cache.keys().next().value);
   cache.set(key,layer);
  }
  this.c.drawImage(layer,0,0,W,H);
 }
 paintComicDepth(t,P,id){
  if(this.options.characterStyle!=='graphic'||['archive','alley','factory'].includes(id))return;
  const c=this.c,e=EXTRA_SETS[id],kind=e?.kind||id,a=e?.a||({cafe:'#89624b',home:'#78645d',office:'#455b70',workshop:'#506670',station:'#66747e',park:'#46654d'})[id]||'#526477',b=e?.b||tint(a,1.46);
  const outdoors=['water','boats','mountains','dunes','forest','houses','bridge','planes','snow','rain','market','plaza','park','station'].includes(kind);
  const natural=['water','mountains','dunes','forest','park','houses'].includes(kind);
  c.save();
  if(outdoors){
   // Distant atmospheric layers, ground plane and scale-dependent near texture.
   const haze=c.createLinearGradient(0,140,0,465);haze.addColorStop(0,tint(b,1.05)+'00');haze.addColorStop(.78,tint(b,1.05)+'30');haze.addColorStop(1,tint(b,1.05)+'00');
   rounded(c,0,120,432,345,0,haze);
   if(natural){
    c.save();c.globalAlpha=.62;
    for(let i=0;i<76;i++){const x=(i*137+17)%432,y=472+(i*71)%292,d=(y-454)/314,w=3+15*d;
     if(['forest','park','houses'].includes(kind)){polygon(c,[[x,y],[x+w*.38,y-5-9*d],[x+w*.55,y],[x+w*.8,y-4*d],[x+w,y]],tint(a,.56));}
     else{line(c,x,y,x+w,y+(kind==='mountains'?2:0),tint(b,.78),.5+d);}
    }
    c.restore();
    if(kind==='forest'||kind==='park'){
     for(const side of [-1,1])for(let i=0;i<4;i++){
      const d=1-i*.21,x=216+side*(55+159*d),y=420+88*d;
      polygon(c,[[x-13*d,y],[x-6*d,y-265*d],[x+6*d,y-265*d],[x+18*d,y]],tint(a,.48),tint(a,.38),1);
      for(let j=0;j<4;j++)line(c,x,y-160*d-j*22*d,x+side*(30+j*9)*d,y-190*d-j*22*d,tint(a,.5),3*d);
      for(let j=0;j<6;j++){const xx=x+Math.sin(j*2.4+i)*39*d,yy=y-245*d+Math.cos(j*2.2)*27*d;circle(c,xx,yy,24*d,tint(a,.76+j%3*.12));}
     }
    }
    if(kind==='water'){
     for(let i=0;i<3;i++){const y=444+i*12;c.save();c.globalAlpha=.30;line(c,0,y,432,y+Math.sin(t*.6+i)*2,tint(b,1.12),1+i*.5);c.restore();}
     if(id==='beach')for(let i=0;i<18;i++){const x=(i*83)%432,y=492+(i*47)%252;circle(c,x,y,1+(y-492)/180,tint(a,.54));}
    }
    if(kind==='mountains'||kind==='dunes'){
     for(const side of [-1,1])for(let j=0;j<4;j++){const x=216+side*(85+j*39),y=512+j*54,d=.32+j*.15;polygon(c,[[x-24*d,y],[x-7*d,y-19*d],[x+14*d,y-24*d],[x+28*d,y]],tint(a,.72),tint(a,.53),1);}
    }
   }else{
    // Paving joints and curbs converge to the horizon. Avoid long grid lines on beaches.
    for(let i=-5;i<=5;i++)line(c,216,454,216+i*116,768,tint(a,.5),1.2);
    for(let i=1;i<8;i++){const y=454+314*(i/8)**2;line(c,0,y,432,y,tint(a,.61),1);}
    for(const side of [-1,1]){
     polygon(c,[[216+side*55,454],[216+side*80,454],[216+side*225,768],[216+side*174,768]],tint(a,.82),tint(a,.45),1.4);
     if(['bridge','boats','station'].includes(kind))for(let i=0;i<5;i++){
      const d=1-i*.17,x=216+side*(57+144*d),y=454+170*d;
      rounded(c,x-3*d,y-90*d,6*d,90*d,1,tint(a,.43));line(c,x,y-90*d,x-side*34*d,y-90*d,tint(b,.83),3*d);
     }
     if(['market','plaza','snow','rain','planes'].includes(kind))for(let i=0;i<3;i++){
      const d=1-i*.26,x=216+side*(63+137*d),y=454+65*d;
      line(c,x,y,x,y-126*d,tint(a,.37),4*d);circle(c,x,y-126*d,7*d,tint(b,1.18));
     }
    }
   }
  }else{
   // Perspective ceiling and side walls give interior objects real spatial context.
   const wallH=454;
   for(const side of [-1,1]){
    const edge=side<0?0:432,inner=216+side*145;
    polygon(c,[[edge,0],[inner,132],[inner,wallH],[edge,560]],tint(a,.64),tint(a,.45),1.7);
    for(let i=0;i<4;i++){
     const d=1-i*.23,x=216+side*(42+155*d),y=454+95*d;
     line(c,x,y-380*d,x,y,tint(b,.57),2.7*d);
     line(c,x,y-380*d,x+side*30*d,y-405*d,tint(b,.86),1.2*d);
    }
    line(c,edge,560,inner,wallH,tint(b,.69),4);
   }
   for(let i=0;i<5;i++){
    const u=i/5,y=25+u*122,xx=18+u*139;line(c,xx,y,432-xx,y,tint(a,.48),3*(1-u)+1);
    if(i%2===0){rounded(c,185+u*15,y+3,62-u*30,5,1,tint(b,1.1));}
   }
   for(let i=-5;i<=5;i++)line(c,216,454,216+i*110,768,tint(a,.42),1.1);
   for(let i=1;i<=9;i++){const y=454+314*(i/9)**2;line(c,0,y,432,y,tint(a,.68),.8);}
   // Per-location near props have side/top faces and local shadows.
   for(const side of [-1,1])for(let i=2;i>=0;i--){
    const d=1-i*.25,x=216+side*(62+135*d),y=454+98*d,w=65*d,h=96*d;
    if(['shelves','racks','crates','screens','workshop','machines','pipes','tubes'].includes(kind)){
     polygon(c,[[x-w/2,y-h],[x+w/2,y-h],[x+w*.70,y-h-13*d],[x-w*.32,y-h-13*d]],tint(b,.83));
     rounded(c,x-w/2,y-h,w,h,1,tint(a,.76),tint(a,.42),1.3);
     polygon(c,[[x+w/2,y-h],[x+w*.70,y-h-13*d],[x+w*.70,y-13*d],[x+w/2,y]],tint(a,.48));
     if(kind==='shelves')for(let j=0;j<4;j++)rounded(c,x-w*.42+j*w*.22,y-h*.82,w*.17,h*.58,1,tint(b,.58+j*.12));
     else if(kind==='racks'||kind==='screens'){for(let j=0;j<4;j++){line(c,x-w*.38,y-h*.83+j*h*.18,x+w*.38,y-h*.83+j*h*.18,tint(b,.65),2*d);circle(c,x+w*.28,y-h*.77+j*h*.18,1.5*d,Math.sin(t*2+j+i)>0?b:a);}}
     else if(kind==='pipes'||kind==='tubes'){line(c,x-w*.26,y-h*.8,x-w*.26,y-5*d,tint(b,.9),7*d);circle(c,x-w*.26,y-h*.46,8*d,tint(a,.65),b,1);}
     else{line(c,x-w*.35,y-h*.77,x+w*.35,y-h*.25,tint(b,.55),1.5);line(c,x-w*.35,y-h*.25,x+w*.35,y-h*.77,tint(b,.55),1.5);}
    }else if(['bed','tables','counters','gym','cafe','home','office','restaurant','school','board'].includes(kind)){
     const top=y-54*d;polygon(c,[[x-w*.58,top],[x+w*.58,top],[x+w*.74,top-16*d],[x-w*.40,top-16*d]],tint(b,.92),tint(a,.51),1);
     rounded(c,x-w*.58,top,w*1.16,9*d,1,tint(a,.66));
     for(const j of [-1,1])line(c,x+j*w*.43,top+8*d,x+j*w*.43,y,tint(a,.43),5*d);
     if(kind==='bed')rounded(c,x-w*.45,top-11*d,w*.9,14*d,4*d,'#c7d3cb');
     if(['cafe','tables'].includes(kind)){rounded(c,x-7*d,top-13*d,14*d,12*d,3*d,tint(b,1.13));circle(c,x+8*d,top-7*d,4*d,null,tint(b,1.13),1.5*d);}
    }else{
     // Corridors, museums, courtrooms, theatres and transport compartments.
     rounded(c,x-w*.18,y-h*2.8,w*.36,h*2.8,2,tint(a,.82),tint(a,.46),1.2);
     rounded(c,x-w*.32,y-h*2.8,w*.64,8*d,1,tint(b,.86));
     rounded(c,x-w*.32,y-8*d,w*.64,8*d,1,tint(b,.68));
    }
   }
  }
  c.restore();
 }
 // V20: set-specific atmospheric layers in logical scene coordinates.
 // Each layer is drawn behind the actors; it cannot cover faces or subtitles.
 setDetail(t,P,kind='workshop'){
  const c=this.c;
  const sets=['archive','cafe','home','office','workshop','alley','station','park'];
  if(!sets.includes(kind))return false;
  c.save();
  if(kind==='archive'||kind==='home'||kind==='cafe'){
   // Fine wall grain, deliberately static in world space.
   c.globalAlpha=.20;
   c.beginPath();c.strokeStyle='#b49a84';c.lineWidth=.7;c.lineCap='round';
   for(let i=0;i<78;i++){
    const x=(i*137+17)%432,y=(i*83+41)%460;
    c.moveTo(x,y);c.lineTo(x+3+i%5,y+1);
   }
   c.stroke();
   c.globalAlpha=.32;
   if(kind==='archive'){
    for(let row=0;row<4;row++)for(let j=0;j<8;j++){
     const x=25+j*13.3,y=145+row*65;
     line(c,x,y-12,x+5,y-12,'#d9b78a',1.2);
    }
   }else if(kind==='cafe'){
    // Steam rises and fades continuously above the existing coffee cup.
    for(let i=0;i<3;i++){
     const y=317-((t*12+i*11)%40);
     c.globalAlpha=.22*Math.sin(Math.PI*(317-y)/40);
     c.strokeStyle='#e5d5c5';c.lineWidth=1.7;c.beginPath();
     c.moveTo(322+i*5,y);c.quadraticCurveTo(329+i*5+Math.sin(t+i)*3,y-8,321+i*5,y-14);c.stroke();
    }
   }else{
    c.globalAlpha=.3;
    for(let i=0;i<7;i++)line(c,172+i*29,86,175+i*29,310,'#b9c2c6',.8);
   }
  }else if(kind==='office'||kind==='workshop'){
   // Specular streaks across glass, and small independent indicator lights.
   c.globalAlpha=.15;
   const glass=kind==='office'?[127,86,263,282]:[26,120,109,116];
   c.save();c.beginPath();c.rect(...glass);c.clip();
   polygon(c,[[glass[0]-20,glass[1]],[glass[0]+14,glass[1]],
    [glass[0]+glass[2],glass[1]+glass[3]],[glass[0]+glass[2]-30,glass[1]+glass[3]]],'#d4f0f3');
   c.restore();
   c.globalAlpha=.55;
   for(let i=0;i<5;i++){const x=32+i*17,y=kind==='office'?345:289;
    c.globalAlpha=.30+.22*Math.sin(t*1.1+i)**2;circle(c,x,y,1.8,i%2?P.secondary:P.accent);
   }
  }else if(kind==='alley'){
   // Wet paving: broken reflections become wider towards the foreground.
   for(let i=0;i<14;i++){
    const y=407+i*23,x=105+(i*67)%220,w=12+i*4;
    c.globalAlpha=.12+.025*Math.sin(t*.8+i);
    rounded(c,x,y,w,2+i*.16,1,i%2?'#e0a472':'#8db8d6');
    line(c,x-20,y+5,x+w*.5,y+5,'#637a8e',.8);
   }
   c.globalAlpha=.30;
   for(let i=0;i<9;i++){
    const y=61+i*34;line(c,0,y,86-y*.05,y+4,'#536071',.9);
    line(c,348+y*.04,y+8,432,y+10,'#536071',.9);
   }
  }else if(kind==='station'){
   // Receding platform seams, reflected light and structural roof supports.
   c.globalAlpha=.30;
   for(let i=0;i<9;i++){
    const x=25+i*48;line(c,216,400,x,768,'#9da2a1',1.4);
   }
   for(let i=0;i<5;i++){
    const x=62+i*74;
    line(c,x,178,x+25,284,'#a5bec8',2);
    line(c,x+8,181,x+32,277,'#a5bec8',.8);
   }
   c.globalAlpha=.19;line(c,0,427,432,427,'#e6c984',4);
  }else if(kind==='park'){
   // Layered foliage highlights and a wind-driven leaf drift.
   for(let i=0;i<32;i++){
    const x=(i*97+13)%432,y=255+(i*37)%151;
    c.globalAlpha=.25;circle(c,x+Math.sin(t*.6+i)*2,y,3+i%4,'#789671');
   }
   for(let i=0;i<7;i++){
    const x=(i*83+t*(3+i%3))%452-10,y=270+(i*61+t*4)%179;
    c.globalAlpha=.48;polygon(c,[[x-4,y],[x+4,y-2],[x+2,y+3]],'#a7b77a');
   }
  }
  c.restore();return true;
 }
 ambience(t,P,kind='workshop',intensity=1){
  if(!(this.options.characterStyle==='graphic'&&CUSTOM_ART_SETS.has(kind)))this.setDetail(t,P,kind);
  const c=this.c;const sunny=kind==='park'||kind==='cafe'||kind==='station'||kind==='home';
  const src=sunny?[350,150]:[78,182],x=src[0]+Math.sin(t*.35)*7,y=src[1];
  c.save();
  const glow=c.createRadialGradient(x,y,2,x,y,328);
  glow.addColorStop(0,sunny?'#ffdd9e48':'#70bde73c');
  glow.addColorStop(.39,sunny?'#ffad7422':'#3d9ab320');
  glow.addColorStop(1,'#ffffff00');
  c.globalAlpha=.74*Math.max(.2,Math.min(1.5,intensity));rounded(c,0,0,W,H,0,glow);
  // Narrow beams create a visual direction; soft edges are provided by the translucent gradient.
  c.globalAlpha=.07;
  polygon(c,[[x,y],[x-85,555],[x+165,555]],sunny?'#ffddac':'#73c6df');
  // Floating airborne particles, seeded from index and t (no random frame flicker).
  c.globalAlpha=.2;
  for(let i=0;i<17;i++){
   const px=(i*73.7+38+Math.sin(t*.65+i)*10)%W;
   const py=((i*121.3+25+t*(i%3+1)*2)%520);
   circle(c,px,py,i%4===0?2.1:1,sunny?'#f5daac':'#9ccad8');
  }
  c.restore();
 }
 // Deterministic atmosphere, with independent back/front layers. No assets or APIs.
 // Scene-space key and fill lighting. Back pass adds light pools and a
 // restrained volumetric cone; front pass adds atmospheric separation.
 comicLighting(t,P,layer='back'){
  if(this.options.characterStyle!=='graphic'||!this._sceneLight)return;
  const c=this.c,L=this._sceneLight,[x,y]=L.key,back=layer==='back',power=L.power??1,soft=L.softness??.65;
  const key=L.color||'#f2ce9a',fill=L.fill||'#708caa';
  c.save();
  if(back){
   const g=c.createRadialGradient(x,y,4,x,y,290+soft*100);
   g.addColorStop(0,key+'45');g.addColorStop(.45,key+'15');g.addColorStop(1,key+'00');
   c.globalAlpha=.72*power;rounded(c,0,0,W,H,0,g);
   if(L.beam){
    const end=clamp(x+(216-x)*.9,85,347),beam=c.createLinearGradient(x,y,end,690);
    beam.addColorStop(0,key+'32');beam.addColorStop(.6,key+'0e');beam.addColorStop(1,key+'00');
    polygon(c,[[x-9,y],[x+9,y],[end+110+soft*30,704],[end-110-soft*30,704]],beam);
    c.globalAlpha=.16*power;
    for(let i=0;i<20;i++){
     const u=((i*37+t*9)%100)/100,v=((i*53)%100)/100;
     const xx=x+(end-x)*u+(v-.5)*200*u,yy=y+(680-y)*u;
     circle(c,xx,yy,.5+u*.85,key);
    }
   }
   const bounce=c.createRadialGradient(W-x,574,5,W-x,574,245);
   bounce.addColorStop(0,fill+'29');bounce.addColorStop(1,fill+'00');
   c.globalAlpha=.62;rounded(c,0,0,W,H,0,bounce);
  }else{
   const v=c.createRadialGradient(216,385,145,216,385,465);
   v.addColorStop(0,'#0b142000');v.addColorStop(.73,'#0b142009');v.addColorStop(1,'#0b14204a');
   c.globalAlpha=.55;rounded(c,0,0,W,H,0,v);
  }
  c.restore();
 }
 weather(t,P,kind='clear',layer='back',intensity=1){
  const c=this.c,front=layer==='front',k=Math.max(0,Math.min(1.5,Number(intensity)||0));
  if(kind==='clear'||k===0)return;
  const mod=(x,n)=>((x%n)+n)%n;
  c.save();
  if(kind==='rain'||kind==='storm'||kind==='snow'||kind==='wind'||kind==='embers'||kind==='dust'){
   const rain=kind==='rain'||kind==='storm',snow=kind==='snow',wind=kind==='wind',ember=kind==='embers';
   const count=rain?(front?56:86):snow?(front?24:43):(front?13:27);
   const speed=rain?420:snow?34:wind?75:ember?-47:14;
   c.globalAlpha=(front?.43:.24)*k;
   for(let i=0;i<count;i++){
    const depth=.55+((i*37)%100)/100;
    const y=mod(i*137.1+t*speed*depth+ (front?133:0),H+80)-40;
    const x=mod(i*79.23+t*(rain?-90:wind?130:22)*depth+Math.sin(t*.9+i*2)* (snow?19:6),W+80)-40;
    if(rain){line(c,x,y,x-7*depth,y+(front?29:18)*depth,front?'#ccecff':'#a3c5d6',front?1.4:.8);if(!front&&i%7===0){const sy=510+((i*137)%244);c.save();c.globalAlpha*=.48;const r=2+((t*4+i)%1)*7;c.beginPath();c.ellipse(x,sy,r,r*.22,0,0,TAU);c.strokeStyle='#bad5e1';c.lineWidth=.7;c.stroke();c.restore();}}
    else if(snow)circle(c,x,y,(front?2.8:1.6)*depth,'#edf7ff');
    else if(wind){c.save();c.translate(x,y);c.rotate(t*2+i);polygon(c,[[-5,0],[0,-3],[6,0],[0,3]],'#bca271');c.restore();}
    else circle(c,x,y,(front?2.4:1.2)*depth,ember?'#ffac55':'#cfb899');
   }
   if(kind==='storm'&&!front){
    const p=mod(t,7.1),flash=Math.max(0,1-Math.abs(p-2.3)/.12)*.14;
    c.globalAlpha=flash*k;rounded(c,0,0,W,H,0,'#d5e8ff');
   }
  }else if(kind==='fog'||kind==='smoke'){
   const col=kind==='fog'?'#b4d0dc':'#8c8c8c';
   c.globalAlpha=(front?.10:.23)*k;
   for(let i=0;i<5;i++){
    const x=mod(i*149+t*(kind==='fog'?12:21),W+320)-160;
    const y=(front?560:275)+i*30+Math.sin(t*.35+i)*20;
    const g=c.createRadialGradient(x,y,5,x,y,front?165:220);
    g.addColorStop(0,col);g.addColorStop(1,col+'00');rounded(c,0,0,W,H,0,g);
   }
  }else if(!front&&['sunset','moonlight','neon','spotlight','emergency'].includes(kind)){
   const x=216+Math.sin(t*.7)*140,y=kind==='spotlight'?65:185;
   const col=kind==='sunset'?'#ffc179':kind==='moonlight'?'#80b7ff':kind==='neon'?'#ce74ff':kind==='emergency'?(Math.sin(t*2.2)>0?'#ef7265':'#779ef0'):'#f4d8ab';
   const g=c.createRadialGradient(x,y,1,x,y,330);
   g.addColorStop(0,col+'aa');g.addColorStop(1,col+'00');
   c.globalAlpha=.24*k;rounded(c,0,0,W,H,0,g);
   if(kind==='spotlight'){c.globalAlpha=.12*k;polygon(c,[[x-5,y],[x+5,y],[x+150,620],[x-150,620]],col);}
  }
  c.restore();
 }
 // V13: independent near-plane graphics, moving faster than the far background.
 // No photos, network fetch, animated sprites or extra shaders.
 foreground(t,P,kind='workshop',motion=0,depth=true){
  const c=this.c;c.save();
  if(this.options.characterStyle==='graphic'&&CUSTOM_ART_SETS.has(kind)){c.restore();return;}
  // Avoid the generic workshop portal in natural and outdoor scenes.
  if(EXTRA_SETS[kind])kind=EXTRA_SETS[kind].base;
  if(kind==='park'){
   c.globalAlpha=.35;
   for(let i=0;i<8;i++){
    const x=i*63-21+Math.sin(t*.7+i)*7-(depth?motion*.75:0);
    polygon(c,[[x,488],[x+12,463],[x+24,488]],'#192f29');
   }
  }else if(kind==='alley'||kind==='station'){
   const bloom=c.createRadialGradient(48,465,3,48,465,111);
   bloom.addColorStop(0,'#e7b98735');bloom.addColorStop(1,'#e7b98700');
   rounded(c,0,340,180,220,0,bloom);
   c.globalAlpha=.42;line(c,0,502,432,508,'#677887',1);
  }
  if(!depth){c.restore();return}
  // A near layer tracks the camera in the opposite direction to distant scenery.
  // It deliberately stays near the frame edges to avoid covering faces and captions.
  c.translate(-motion*.7,0);
  c.globalAlpha=.54;
  c.filter='blur(1.6px)';
  if(kind==='park'){
   line(c,-32,116,-3,535,'#142d2d',32);
   for(let i=0;i<8;i++){
    const x=-38+Math.sin(i*2.9+t*.19)*17,y=130+i*36;
    polygon(c,[[x,y],[x+46,y-15],[x+25,y+21]],i%2?'#245047':'#173f3c');
   }
   line(c,476,140,442,520,'#163330',30);
   for(let i=0;i<7;i++){
    const x=455+Math.sin(i*2.1+t*.22)*9,y=165+i*34;
    polygon(c,[[x,y],[x-45,y-10],[x-23,y+20]],i%2?'#2c5b4d':'#183d37');
   }
  }else if(kind==='alley'){
   polygon(c,[[-31,0],[13,0],[32,472],[-30,600]],'#0d1b2c');
   line(c,12,0,29,471,'#3f4d64',5);
   polygon(c,[[463,0],[421,0],[402,470],[471,605]],'#0f1b2d');
   line(c,422,0,403,472,'#43506a',5);
   for(let y=105;y<470;y+=75){
    rounded(c,-10,y,38,4,1,'#7d6470');
    rounded(c,405,y+17,38,4,1,'#6b7880');
   }
  }else if(kind==='station'){
   rounded(c,-24,70,74,410,5,'#344657','#8c999e',6);
   rounded(c,397,70,66,410,5,'#344657','#83939f',6);
   rounded(c,-4,415,59,18,3,'#d1b789');
   rounded(c,380,415,80,18,3,'#c8a57c');
  }else if(kind==='archive'){
   polygon(c,[[-28,60],[24,75],[18,520],[-30,555]],'#372b31','#997b62',4);
   polygon(c,[[456,59],[411,75],[416,520],[461,557]],'#3a2f35','#977055',4);
   for(let i=0;i<5;i++){
    rounded(c,-11,131+i*71,38,7,2,'#8a6954');
    rounded(c,410,144+i*69,43,7,2,'#987455');
   }
  }else if(kind==='cafe'||kind==='home'){
   rounded(c,-38,202,59,350,18,'#3b2b38','#80604d',4);
   rounded(c,416,234,67,314,15,'#422e39','#8b6852',4);
   const glow=c.createRadialGradient(5,480,4,5,480,135);
   glow.addColorStop(0,'#ffd7a433');glow.addColorStop(1,'#ffd7a400');
   rounded(c,-30,330,130,265,0,glow);
  }else{
   // Workshop and office: a wide foreground portal with independent movement.
   // The subjects remain inside an unobstructed central 300-pixel safe region.
   polygon(c,[[-34,58],[63,88],[47,557],[-33,596]],'#18293a','#496077',3);
   polygon(c,[[469,58],[365,89],[380,556],[470,590]],'#18283d','#536a7d',3);
   line(c,59,109,50,527,P.secondary,3.5);
   line(c,372,109,380,523,P.accent,3.5);
   rounded(c,-12,327,51,12,3,'#708c99');
   rounded(c,394,302,53,12,3,'#b88f66');
  }
  c.filter='none';
  c.globalAlpha=.19;
  const low=c.createLinearGradient(0,485,0,735);
  low.addColorStop(0,'#00000000');
  low.addColorStop(1,'#071323aa');
  rounded(c,-50,480,540,260,0,low);
  c.restore();
 }
 desk(t,P){const c=this.c;polygon(c,[[-10,574],[444,568],[465,609],[-25,612]],'#be7952','#392337',7);rounded(c,-20,598,470,137,2,'#513044');
  for(let k=0;k<5;k++)line(c,0,619+k*26,W,623+k*26,'#6a4050',1);
  polygon(c,[[142,569],[283,569],[310,601],[123,600]],'#151c2c','#151321',5);
  for(let i=0;i<4;i++)for(let j=0;j<14;j++)rounded(c,134+j*10.7+i*1.9,577+i*5,8,3,1,(i+j)%5===0?'#b88c78':'#5f6f7b');
  rounded(c,353,553,39,42,6,'#274355','#141827',3);circle(c,394,566,10,null,'#c68d63',5);rounded(c,354,549,38,8,3,'#ad8e77');
  // tiny cactus
  rounded(c,23,548,38,49,4,'#9d654e');line(c,42,555,44,493,'#3d835d',10);line(c,44,512,25,506,'#4e9f71',7);line(c,44,524,63,513,'#3f8c62',8);circle(c,44,489,6,'#3f8c62');
 }
 // A puppet rather than simply translating a character image. Torso/arms/face/legs use different transformations.
 human(t,{x=247,y=430,scale=1,pose='type',emotion='focus',walk=0,variant=0,facing=1,gazeX=0,gazeY=0,mouthOpen=null,actionStrength=1,actionPhase=0,contactTarget=null,costume=null,viewAngle=null,gaitDistance=null,seated=false,handTargets=null,prop=null,P}){
  const c=this.c;c.save();c.translate(x,y);c.scale(scale*(facing<0?-1:1),scale);
  const comicLight=this.options.characterStyle==='graphic'?actorLight(x,y,this._sceneLight):null;
  const legExtra=this.options.characterStyle==='graphic'?33:0;
  // Cast shadow and contact shadow share the same ground position.
  // Soft penumbra widens with distance from the feet.
  if(comicLight){
   const foot=173+legExtra,dx=comicLight.shadowX*(facing<0?-1:1)/scale,dy=comicLight.shadowY/scale;
   c.save();c.translate(dx*.48,foot+dy*.4);c.rotate(Math.atan2(dy,dx||.001));
   c.scale(1+Math.abs(dx)/72,.15+comicLight.softness*.14);
   const shade=c.createRadialGradient(0,0,5,0,0,57);
   shade.addColorStop(0,'#10152182');shade.addColorStop(.48,'#10152147');shade.addColorStop(1,'#10152100');
   circle(c,0,0,57,shade);c.restore();
  }
  // Contact shadow anchors the character to the scene plane (before legs/body).
  c.save();c.translate(0,169+legExtra);c.scale(comicLight?.78:1,comicLight?.14:.25);
  const shadow=c.createRadialGradient(0,0,4,0,0,83);
  shadow.addColorStop(0,'#03091582');shadow.addColorStop(.45,'#03091555');shadow.addColorStop(1,'#03091500');
  circle(c,0,0,83,shadow);c.restore();
  const custom=ACTION_PROFILES[pose];
  const locomotion=['run','walk','march','sneak'].includes(pose);
  const identityPhase=characterId(variant)*.73;
  const graphicMotion=this.options.characterStyle==='graphic';
  const arc=graphicMotion?motionArc(pose,Number.isFinite(actionPhase)?actionPhase:0):null;
  const cycle=graphicMotion&&Number.isFinite(gaitDistance)?gaitDistance*(pose==='run'?.42:.62)/((pose==='run'?74:46)*scale):walk;
  const sitting=seated||pose==='sit';
  const bob=seated?45:locomotion?(pose==='run'?3-10*Math.sin(cycle*TAU)**2:1.2-3.8*Math.sin(cycle*TAU)**2):
   Math.sin(t*2.1+identityPhase)*(graphicMotion?.38:.85)+(arc?arc.bob:-(pose==='jump'?28*Math.max(0,Math.sin(t*3)):0)+(pose==='sit'?22:pose==='crouch'?30:0));
  c.translate(0,bob);const sw=Math.sin(t*1.5+identityPhase)*1.65;
  const look=characterId(variant);
  const art=this.options.characterStyle||'editorial',graphic=art==='graphic',silhouette=art==='silhouette';
  const editorial=art!=='legacy';
  const anatomy=graphic?anatomyFor(look):{width:1,hipLift:0,torsoY:1,headX:1,headY:1,legWidth:1,hand:1};
  const torsoOffset=103*(1-anatomy.torsoY)-anatomy.hipLift;
  const outline=graphic?'#171822':editorial?'#26303b':'#101321';
  if(silhouette)c.filter='brightness(0.23) saturate(0.12)';
  const wardrobe=[['#202c40','#34475e'],['#5d345c','#a25c86'],['#38554c','#668a72'],['#6c4240','#b36f63'],['#21394b','#538e9b'],['#4c3b33','#a08263'],['#453f63','#7973ab'],['#34464e','#87aab5']];
  const original=CHARACTER_PROFILES[look];
  const wardrobeContext={period:{jacket:look%3===0?'coat':'suit',hairStyle:look%4===0?'cap':'part',coat:['#554b40','#494d50','#6a5a4d','#404b46'][look%4],coatHi:['#8a7b64','#777e80','#a08b72','#73827a'][look%4]},uniform:{jacket:'uniform',hairStyle:'cap',coat:'#4b5546',coatHi:'#85907a'},workwear:{jacket:'overalls',hairStyle:'cap',coat:'#4d5863',coatHi:'#89949c'},business:{jacket:'suit',hairStyle:'part',coat:'#394354',coatHi:'#748396'},casual:{jacket:'sweater',hairStyle:'swept',coat:'#506477',coatHi:'#879fab'},sport:{jacket:'sport',hairStyle:look===19?'ponytail':'swept',coat:'#315c67',coatHi:'#9fc6c5'}};
  const profile=costume&&wardrobeContext[costume]?{...original,...wardrobeContext[costume]}:{...original};
  // A wardrobe change must not erase hair silhouette or individual identity.
  if(costume==='casual'||costume==='business'||costume==='sport'){
   const h=original.hairStyle;
   profile.hairStyle=h&&!['helmet','hat','cap','chef'].includes(h)?h:look%3===0?'part':'swept';
   if(costume==='casual'){profile.coat=['#516c77','#786052','#545f76','#65785e'][look%4];profile.coatHi=['#91a9b3','#b49b87','#959fb5','#a0af93'][look%4];}
  }
  if(graphic&&!profile.hairStyle)profile.hairStyle=['swept','long','part','curly','swept','bob','part','curly'][look%8];
  let [coat,coatHi]=profile.coat?[profile.coat,profile.coatHi]:wardrobe[look];
  let skin=profile.skin||['#edb18b','#e6aa8b','#f0bf9b','#d9a07f','#e5ac8d','#d9a07e','#f0b694','#d29b7d'][look];
  const hair=profile.hair||['#202332','#7f4076','#3b3434','#54372e','#222a34','#5d3d2f','#342e42','#66402f'][look];
  if(comicLight){coat=tint(coat,comicLight.strength);coatHi=tint(coatHi,comicLight.strength);skin=tint(skin,.6+.4*comicLight.strength);}
  const litSide=(comicLight?.side||-1)*(facing<0?-1:1);
  const voiceEnergy=Number.isFinite(mouthOpen)?clamp(mouthOpen,0,1):0;
  // Per-actor easing makes gestures enter, hold and finish instead of popping instantly.
  const acting=clamp(Number.isFinite(actionStrength)?actionStrength:1);
  const phase=clamp(Number.isFinite(actionPhase)?actionPhase:0);
  const gestureLean=graphic?(['read','book','write','take-note','inspect'].includes(pose)?.075:pose==='handoff'||pose==='handshake'?.085:pose==='recoil'?-.09:pose==='run'?.09:pose==='gesture'?.035:0):0;
  const bodyReaction=pose==='bow'?.22:pose==='sneak'?.10:pose==='dance'?Math.sin(t*3)*.09:pose==='turn'?Math.sin(t*2)*.08:pose==='recoil'?-Math.sin(Math.PI*phase)*.11:pose==='nod'?Math.sin(Math.PI*phase*2)*.019:pose==='listen'?-.035:0;
  const weight=graphic?weightShift(pose,t,Number.isFinite(gaitDistance)?gaitDistance*(pose==='run'?.42:.62)/((pose==='run'?74:46)*scale):walk,acting,phase,identityPhase):{x:0,drop:0,counter:0};
  // leg joint cycles, feet separated from body
  // Two-bone leg rig: support foot and lifting swing, faster airborne motion when running.
  for(let i=-1;i<=1;i+=2){
   const stride=pose==='run'?74:46,stance=pose==='run'?.42:.62;
   const grounded=graphic&&locomotion&&Number.isFinite(gaitDistance);
   const gait=grounded?gaitDistance*stance/(stride*scale):walk;
   const step=locomotion?stepCycle(gait+(i===1?0:.5),pose==='run'):{x:0,lift:0};
   const stanceWidth=graphic?anatomy.stance:26;const hipX=i*stanceWidth*.78+weight.x,footX=i*stanceWidth+step.x+(sitting||pose==='crouch'?i*13:0),footY=164+legExtra-step.lift-bob-(arc?.lift||0)-(arc?.knee||0)*(i===1?1:.6)+(!arc&&pose==='jump'?bob:0);
   const guideX=graphic&&locomotion?hipX+step.x*.40+22:hipX+step.x*.56+i*(pose==='crouch'?11:4),guideY=129+legExtra*.52-step.lift*.38-bob*.45;
   const joint=editorial?solveJoint(hipX,103+weight.drop-anatomy.hipLift,footX-3,footY-10,34+legExtra*.52+anatomy.hipLift*.52,31+legExtra*.48+anatomy.hipLift*.48,guideX,guideY):{x:guideX,y:guideY};
   // Neutral stances should extend the knee rather than maintain a perpetual squat.
   const still=graphic&&!locomotion&&!sitting&&!['crouch','jump','lift'].includes(pose);
   const hipY=103+weight.drop-anatomy.hipLift;
   const kneeX=still?mix(hipX,footX-3,.52):seated?i*37:joint.x,kneeY=still?mix(hipY,footY-10,.54):seated?125:joint.y;
   if(graphic){const trouser=tint(coat,i===-1?.60:.72);sculptLimb(c,hipX,103+weight.drop-anatomy.hipLift,kneeX,kneeY,footX-3,footY-10,trouser,[35*anatomy.legWidth,23*anatomy.legWidth,17*anatomy.legWidth],litSide);}
   else{line(c,hipX,103+weight.drop-anatomy.hipLift,kneeX,kneeY,editorial?tint(coat,.48):'#121724',24);line(c,kneeX,kneeY,footX-3,footY-10,editorial?tint(coat,.48):'#121724',22);sleeve(c,hipX,105+weight.drop,kneeX,kneeY,coat,21);sleeve(c,kneeX,kneeY,footX-3,footY-10,coat,19);}
   if(editorial&&!graphic){
    const col=tint(coat,.69),light=tint(coat,1.16);
    line(c,kneeX-6,kneeY-2,kneeX+5,kneeY+2,col,1.5);
    line(c,kneeX-5,kneeY+3,kneeX+4,kneeY+6,light,1);
   }
   const shoe=editorial?['suit','uniform','coat'].includes(profile.jacket)?'#42382f':tint(coatHi,.69):look%2?'#ac7e85':'#e2d4b3';
   if(graphic){c.save();c.translate(footX,footY+5);c.rotate(step.pitch||0);c.translate(-footX,-footY-5);c.beginPath();c.moveTo(footX-14,footY-12);c.lineTo(footX+5,footY-12);c.quadraticCurveTo(footX+11,footY-4,footX+19,footY-2);c.quadraticCurveTo(footX+24,footY+3,footX+16,footY+7);c.lineTo(footX-15,footY+7);c.quadraticCurveTo(footX-19,footY+1,footX-14,footY-12);c.closePath();c.fillStyle=material(c,footX,footY-12,footX,footY+7,shoe);c.fill();c.strokeStyle=outline;c.lineWidth=1.3;c.stroke();}
   else rounded(c,footX-(editorial?18:22),footY-9,editorial?36:44,18,6,material(c,footX,footY-9,footX,footY+9,shoe),outline,editorial?1.5:3);
   line(c,footX-18,footY+5,footX+18,footY+5,tint(shoe,.59),3);
   for(let k=0;k<3;k++)line(c,footX-7+k*5,footY-5,footX-4+k*5,footY-1,tint(shoe,1.18),1.2);
   if(graphic)c.restore();
  }
  if(comicLight){
   // Grounded feet get a short, dark contact patch independent of cast-shadow direction.
   // Draw before the torso, on the ground plane only.
   const opacity=.20+.12*(1-comicLight.softness);
   c.save();c.globalAlpha=opacity;
   for(const side of [-1,1]){
    const stride=pose==='run'?74:46,stance=pose==='run'?.42:.62;
    const cycle=Number.isFinite(gaitDistance)?gaitDistance*stance/(stride*scale):walk;
    const step=locomotion?stepCycle(cycle+(side===1?0:.5),pose==='run'):{x:0,lift:0};
    if(step.lift<1&&(pose!=='jump'||(arc?.lift||0)<1)&&!seated){
     c.save();c.translate(side*(graphic?anatomy.stance:26)+step.x+(sitting||pose==='crouch'?side*13:0),173+legExtra-bob);
     c.scale(1,.14);const g=c.createRadialGradient(0,0,1,0,0,23);
     g.addColorStop(0,'#080e17');g.addColorStop(1,'#080e1700');circle(c,0,0,23,g);c.restore();
    }
   }c.restore();
  }
  // neck, head shadow
  rounded(c,-17*anatomy.width+weight.x,7+weight.drop+torsoOffset,33*anatomy.width,43*anatomy.torsoY,10,material(c,-17+weight.x,8+torsoOffset,17+weight.x,42+torsoOffset,skin),outline,graphic?1.5:3);
  // torso slightly rotates while gesturing
  const torsoAngle=(bodyReaction+gestureLean)*acting+(arc?.lean||0)+weight.counter+(pose==='gesture'||pose==='wave'?Math.sin(t*4)*.017*acting:pose==='run'?.065*Math.sin(walk*TAU):pose==='think'?-.035*acting:0)+
    (pose==='handoff'||pose==='handshake'?.025*Math.sin(Math.PI*phase)*acting:0);
  c.save();if(graphic)c.translate(weight.x,weight.drop+torsoOffset);c.rotate(torsoAngle);
  // A visible breathing cycle without scaling the limbs and head as a single sticker.
  const orientation=graphic?(Number.isFinite(viewAngle)?clamp(viewAngle,-Math.PI,Math.PI):pose==='turn'?Math.PI*smooth(phase):locomotion?.92:Math.abs(gazeX)*.82):0;
  const rear=graphic?smooth(clamp((-Math.cos(orientation)+.10)/.55)):0;
  const sideAmount=graphic?Math.abs(Math.sin(orientation)):0;
  const bodyTurn=graphic?clamp((locomotion?.24:0)+gazeX*.20+(['handoff','handshake','reach'].includes(pose)?.20:0),-.48,.48):0;
  const torsoScale=profile.shoulder*(1+Math.sin(t*1.8+look*.52)*.008+voiceEnergy*.009)*(1-Math.abs(bodyTurn)*.28)*(1-sideAmount*.24)*anatomy.width;
  c.scale(torsoScale,anatomy.torsoY);
  if(graphic){
   c.beginPath();c.moveTo(-61,39);c.quadraticCurveTo(-58,25,-39,18);c.lineTo(42,18);
   c.quadraticCurveTo(59,23,63,43);c.quadraticCurveTo(53,79,50,94);c.quadraticCurveTo(55,108,61,120);
   c.lineTo(-60,120);c.quadraticCurveTo(-48,98,-53,78);c.quadraticCurveTo(-56,57,-61,39);c.closePath();
   const fabric=c.createLinearGradient(litSide*62,22,-litSide*62,117);fabric.addColorStop(0,tint(coat,1.23));fabric.addColorStop(.44,coat);fabric.addColorStop(1,tint(coat,.66));c.fillStyle=fabric;c.fill();c.strokeStyle=tint(coat,.45);c.lineWidth=1.25;c.stroke();
  }else polygon(c,[[-62,38],[-39,18],[42,18],[63,42],[72,120],[-71,120]],material(c,-62,22,62,117,coat),editorial?tint(coat,.52):outline,editorial?1.7:4.5);
  if(graphic){/* The continuous fabric surface is the torso; avoid a second polygonal plate. */}
  else polygon(c,[[-48,36],[-14,24],[23,24],[52,39],[39,99],[-37,99]],material(c,-48,25,52,100,coatHi));
  if(graphic){
   // Hand-inked shadow masses follow the light direction in local rig space.
   c.save();if(litSide>0)c.scale(-1,1);
   c.save();c.globalAlpha*=.45;c.beginPath();c.moveTo(32,25);c.quadraticCurveTo(52,36,49,73);c.quadraticCurveTo(42,96,58,118);c.lineTo(34,118);c.quadraticCurveTo(19,96,32,68);c.closePath();c.fillStyle=tint(coat,.70);c.fill();c.restore();
   c.save();c.globalAlpha=.48;c.strokeStyle=tint(coat,.48);c.lineWidth=1;c.beginPath();
   for(let j=0;j<8;j++){const x=29+j*4,y=85+j*3;c.moveTo(x,y);c.lineTo(x+9,y-12);}
   c.stroke();c.restore();
   c.restore();
   if(comicLight){
    c.save();c.globalAlpha=.33*comicLight.power;
    const edge=litSide*57;
    line(c,litSide*40,23,edge,43,comicLight.color,1.8);
    line(c,edge,43,litSide*61,104,comicLight.color,1.2);
    c.restore();
   }
   for(const side of [-1,1]){
    line(c,side*39,36,side*48,50,tint(coat,.5),1.8);
    line(c,side*45,103,side*28,109,tint(coatHi,1.16),1.1);
   }
  }
  // Folds and stitched hems follow the body transform, not the camera.
  c.save();c.globalAlpha=.45;
  for(const side of [-1,1]){
   c.strokeStyle=tint(coat,.68);c.lineWidth=1.8;c.beginPath();c.moveTo(side*57,49);
   c.quadraticCurveTo(side*35,77,side*54,111);c.stroke();
   line(c,side*57,106,side*30,113,tint(coat,1.22),1.2);
  }
  line(c,-61,115,61,115,tint(coat,.55),2);c.restore();
  c.save();c.globalAlpha=.2;line(c,-50,44,-49,104,P.accent,3);
  line(c,51,45,50,107,'#bcd8e0',2);c.restore();
  if(graphic){c.save();c.globalAlpha*=1-rear;}
  polygon(c,[[-18,22],[18,22],[5,57],[-8,57]],'#172538');
  if(!graphic){line(c,-15,42,-16,87,'#d7c4af',3);line(c,16,42,17,85,'#d7c4af',3);
  rounded(c,-22,98,43,13,5,'#29394d');if(look>=4){line(c,-40,59,38,59,P.accent,2.4);circle(c,-37,59,3,P.accent)}}
  // Distinct outerwear: hoodie strings, scarves, sporting trim, utility pockets, lapels.
  if(profile.jacket==='scarf'){
   polygon(c,[[-31,16],[22,18],[28,35],[-16,50],[-37,37]],'#d2a177','#775b62',2);
   polygon(c,[[8,42],[26,33],[19,102],[7,109]],'#c98c74');
   line(c,10,98,21,102,'#e7c2a0',2);
  }else if(profile.jacket==='sport'){
   line(c,-44,46,-45,100,P.accent,5);line(c,46,45,45,99,P.secondary,5);
   polygon(c,[[-17,25],[15,25],[0,50]],'#c1d9d3');
   rounded(c,-17,75,35,5,2,'#263d4d');
  }else if(profile.jacket==='coat'){
   polygon(c,[[-38,24],[-4,45],[-31,90],[-53,35]],'#e0c9af');
   polygon(c,[[39,24],[5,45],[30,89],[54,34]],'#d6b8a1');
   for(let k=0;k<3;k++)circle(c,4,57+k*17,3,P.accent);
  }else if(['suit','uniform','lab','overalls','apron','sweater'].includes(profile.jacket)){
   const j=profile.jacket;
   if(j==='suit'||j==='lab'||j==='uniform'){
    polygon(c,[[-36,23],[0,55],[-23,81],[-49,35]],j==='lab'?'#e8eee6':tint(coat,.65));
    polygon(c,[[36,23],[0,55],[23,81],[49,35]],j==='lab'?'#e8eee6':tint(coat,.65));
    line(c,0,51,0,116,tint(coat,.5),2);
    if(j==='suit')polygon(c,[[-6,39],[6,39],[10,81],[0,92],[-10,81]],'#b56b56');
    if(j==='uniform'){for(const side of [-1,1])rounded(c,side*39-13,23,26,8,2,'#c9aa70');for(let k=0;k<3;k++)circle(c,5,66+k*14,3,'#d4b778');}
    if(j==='lab'){rounded(c,22,62,24,22,3,'#d8e1da','#738e93',1);line(c,29,64,29,78,'#586b7e',2);}
   }else if(j==='overalls'||j==='apron'){
    polygon(c,[[-33,45],[33,45],[45,119],[-45,119]],tint(coatHi,.9),outline,2);
    for(const side of [-1,1]){line(c,side*27,22,side*23,50,coatHi,9);circle(c,side*23,51,4,'#d9bf88');}
    rounded(c,-20,76,40,23,3,tint(coat,.8));
   }else{for(let y=48;y<112;y+=7)line(c,-44,y,44,y,tint(coat,.83),1.4);}
  }else if(profile.jacket==='utility'){
   rounded(c,-44,75,32,26,4,'#263444','#a4ac9c',2);
   rounded(c,18,75,30,26,4,'#263444','#a4ac9c',2);
   line(c,-23,85,-10,85,P.accent,3);line(c,24,86,40,86,P.secondary,3);
  }else{
   line(c,-20,39,-20,87,'#d6dfd6',3);line(c,18,39,18,84,'#d6dfd6',3);
   rounded(c,-31,91,62,13,5,'#172637','#687c8c',2);
  }
  if(graphic){
   // Fabric follows the local body shape; vary weave instead of adding random noise.
   c.save();c.globalAlpha*=.23;const weave=tint(coatHi,1.10);
   if(['suit','coat','uniform','lab','overalls','utility'].includes(profile.jacket)){
    for(let j=0;j<9;j++){const x=-35+j*8;line(c,x,45,x-2,109,weave,.55);}
   }
   if(profile.jacket==='sport'){for(const side of [-1,1]){line(c,side*44,44,side*40,104,tint(coatHi,1.2),1.4);line(c,side*38,48,side*35,101,weave,.9);}}
   c.restore();
   // Jacket-specific textile seams, pockets, buttonholes and knitted cuffs.
   c.save();c.globalAlpha*=.78;
   const seam=tint(coat,.55),thread=tint(coatHi,1.14),jacket=profile.jacket;
   if(['coat','suit','uniform','lab','utility'].includes(jacket)){
    for(const side of [-1,1]){
     const px=side*32;
     polygon(c,[[px-12,83],[px+12,82],[px+10,97],[px-10,98]],tint(coat,.82),seam,1.1);
     line(c,px-12,83,px+12,82,thread,1.3);
     for(let k=0;k<4;k++)line(c,px-9+k*6,86,px-7+k*6,86,seam,.75);
    }
    for(let k=0;k<3;k++){circle(c,4,68+k*15,2.6,tint(coatHi,.8),seam,.8);line(c,3,67+k*15,5,69+k*15,seam,.8);}
   }else if(jacket==='sweater'||jacket==='hoodie'){
    for(let i=0;i<12;i++){const xx=-48+i*8;line(c,xx,111,xx,119,seam,1.1);}
    if(jacket==='sweater')for(let i=0;i<10;i++){const xx=-40+i*8;for(let yy=45;yy<103;yy+=9){line(c,xx-2,yy,xx,yy+3,thread,.7);line(c,xx,yy+3,xx+2,yy,thread,.7);}}
   }
   c.restore();
   c.restore();
   if(rear>0){
    c.save();c.globalAlpha*=rear;
    // Back of the same coat: collar, shoulder yoke and centre seam.
    polygon(c,[[-38,22],[-18,15],[18,15],[39,24],[23,36],[-22,36]],tint(coatHi,.72),outline,1.4);
    c.beginPath();c.moveTo(-55,48);c.quadraticCurveTo(0,63,55,48);
    c.strokeStyle=tint(coat,.57);c.lineWidth=1.8;c.stroke();
    line(c,0,38,0,117,tint(coat,.54),1.5);
    if(['overalls','apron'].includes(profile.jacket)){
     line(c,-30,25,28,89,tint(coatHi,.83),8);line(c,30,25,-28,89,tint(coatHi,.83),8);
    }
    if(profile.jacket==='uniform')for(const side of [-1,1])rounded(c,side*39-12,23,24,7,2,'#baa278');
    c.restore();
   }
  }
  // arm joints: shoulder/elbow/wrist vary continuously with actions
  const type=pose==='type',point=pose==='point',gesture=pose==='gesture',celebrate=pose==='celebrate',walkpose=['walk','run','march','sneak'].includes(pose);
  const wrists={};
  function arm(side){const shX=side*48,shY=43;let elbowX,elbowY,handX,handY;
   if(pose==='handoff'&&side===1){
    elbowX=79;elbowY=56;
    handX=98+Math.sin(Math.PI*phase)*3;
    handY=58-6*Math.sin(Math.PI*phase);
   }else if(pose==='handshake'&&side===1){
    elbowX=77;elbowY=56;handX=98+Math.sin(t*5)*2*acting;
    handY=58+Math.sin(t*8)*3*acting;
   }
   else if(pose==='read'||pose==='hold'){elbowX=side*69;elbowY=72;handX=side*36;handY=77+Math.sin(t*1.7+side)*2;}
   else if(pose==='phone'){elbowX=side*(side===1?82:65);elbowY=side===1?28:78;handX=side===1?53:-63;handY=side===1?-24:105;}
   else if(pose==='think'){elbowX=side*(side===1?66:73);elbowY=side===1?58:86;handX=side===1?37:-70;handY=side===1?-8:111;}
   else if(pose==='listen'){elbowX=side*(side===1?74:68);elbowY=side===1?38:86;handX=side===1?48:-60;handY=side===1?-50:114;}
   else if(pose==='recoil'){elbowX=side*81;elbowY=24;handX=side*97;handY=4+Math.sin(t*2.5)*3;}
   else if(pose==='nod'){elbowX=side*63;elbowY=78;handX=side*58;handY=117;}
   else if(pose==='wave'){const lift=Math.sin(t*6.1)*.7+Math.sin(t*2.05)*.3;elbowX=side*(side===1?70:55);elbowY=side===1?-8:84;handX=side===1?94+lift*11:-54;handY=side===1?-64+Math.sin(t*6.1+1.1)*7:112;}
   else if(point&&side===1){elbowX=80;elbowY=3;handX=131;handY=-33+Math.sin(t*5)*3;}
   else if(celebrate){elbowX=side*79;elbowY=18;handX=side*(91+Math.sin(t*4+side)*4);handY=-28+Math.sin(t*4+side)*6;}
   else if(gesture){
    // Conversational gestures keep the hands close to the torso;
    // only one arm stresses the phrase while the other rests naturally.
    if(side===1){
     elbowX=75;elbowY=63;handX=82+Math.sin(t*2.5)*7;handY=31+Math.sin(t*3.2)*8;
    }else{
     elbowX=-72;elbowY=82;handX=-45+Math.sin(t*1.7)*3;handY=109;
    }
   }
   else if(walkpose){
    // Arms counter-swing opposite to the stepping leg with deliberate elbow flexion.
    const running=pose==='run',cycle=graphic&&Number.isFinite(gaitDistance)?gaitDistance*(running?.42:.62)/((running?74:46)*scale):walk,phase=cycle*TAU+(side===1?Math.PI:0),drive=Math.sin(phase)*(pose==='sneak'?.45:pose==='march'?1.22:1);
    elbowX=side*65+drive*(running?24:15);
    elbowY=running?70+Math.cos(phase)*5:89+Math.cos(phase)*3;
    handX=side*72+drive*(running?39:26);
    handY=running?78-Math.max(0,Math.cos(phase))*10:107-Math.max(0,Math.cos(phase))*5;
   }
   else if(custom){const j=side===-1?0:4,q=Math.sin(t*custom.rate+side*.8)*custom.amp*(graphic?.58:1);[elbowX,elbowY,handX,handY]=custom.joints.slice(j,j+4);elbowX+=q*.3;elbowY+=q*.4;handX+=q;handY+=q*.65;
    if(graphic&&pose==='jump'){const drive=clamp((arc.flight||0)*1.4+(arc.load||0)*.12);elbowY=mix(88,elbowY,drive);handY=mix(119,handY,drive);handX=mix(side*68,handX,drive);}
    if(graphic&&pose==='lift'){handY=mix(105,handY,smooth(clamp((phase-.22)/.48)));elbowY=mix(93,elbowY,smooth(clamp((phase-.12)/.5)));}
   }
   else if(type){elbowX=side*67;elbowY=78;handX=side*(33+Math.sin(t*19+side)*3);handY=142+Math.sin(t*18+side)*2;}
   else{elbowX=side*65;elbowY=83;handX=side*60;handY=116;}
   // Blend all arm joints from neutral to the target pose. Smooth actionStrength
   // avoids teleporting the hands at a scene start or cut.
   const armDrive=graphic&&walkpose?1:acting;
   elbowX=mix(side*65,elbowX,armDrive);
   elbowY=mix(83,elbowY,armDrive);
   handX=mix(side*60,handX,armDrive);
   handY=mix(116,handY,armDrive);
   // Shared scene-space target is inverse-transformed into each actor's rig.
   // The same contact point stays aligned despite differing outfits and facing.
   const target=handTargets?.[side]||(side===1?contactTarget:null);
   if(target&&Number.isFinite(target.x)&&Number.isFinite(target.y)){
    const dx=(target.x-x)/(scale*(facing<0?-1:1))-weight.x,dy=(target.y-y)/scale-bob-weight.drop-torsoOffset;
    const tx=(dx*Math.cos(torsoAngle)+dy*Math.sin(torsoAngle))/torsoScale;
    const ty=(-dx*Math.sin(torsoAngle)+dy*Math.cos(torsoAngle))/anatomy.torsoY;
    const contact=clamp(target.strength??acting);handX=mix(handX,tx,contact);handY=mix(handY,ty,contact);
    elbowX=mix(elbowX,(shX+handX)/2+side*10,contact);
    elbowY=mix(elbowY,(shY+handY)/2+15,contact);
   }
   if(editorial){
    const joint=solveJoint(shX,shY,handX,handY,43,43,elbowX,elbowY);
    // Blend the analytical bend with the authored elbow pose. Hands remain
    // exactly where the animation/interaction placed them.
    elbowX=mix(elbowX,joint.x,.72);elbowY=mix(elbowY,joint.y,.72);
   }
   wrists[side]={x:handX,y:handY};
   if(graphic){const near=side*bodyTurn>=0?1:.91;sculptLimb(c,shX,shY,elbowX,elbowY,handX,handY,tint(coat,near),[31*near,24*near,17*near],litSide);}
   else{line(c,shX,shY,elbowX,elbowY,editorial?tint(coat,.52):outline,25);line(c,elbowX,elbowY,handX,handY,editorial?tint(coat,.52):outline,22);sleeve(c,shX,shY,elbowX,elbowY,coat,23);sleeve(c,elbowX,elbowY,handX,handY,coat,20);}
   if(editorial){
    const angle=Math.atan2(handY-elbowY,handX-elbowX);
    const nx=-Math.sin(angle),ny=Math.cos(angle);
    for(let k=0;k<2;k++){
     const x=elbowX+(handX-elbowX)*(.13+k*.11),y=elbowY+(handY-elbowY)*(.13+k*.11);
     line(c,x-nx*7,y-ny*7,x+nx*4,y+ny*4,tint(coat,.73),1.35);
    }
   }
   // A wrist-aligned cuff and palm give the arm a readable joint and silhouette.
   const angle=Math.atan2(handY-elbowY,handX-elbowX)-Math.PI/2;
   c.save();c.translate(handX,handY);c.rotate(angle);if(graphic)c.scale(anatomy.hand,anatomy.hand);
   rounded(c,-10,-17,20,9,3,material(c,-10,-17,10,-8,coatHi),outline,1.5);
   if(graphic)graphicHand(c,pose,side,skin,outline,acting,point,celebrate,gesture);
   else rounded(c,-9,-9,18,22,7,material(c,-9,-9,9,13,skin),outline,2);
   c.restore();
   // Legacy art retains its original hand rendering; graphic fingers must not
   // be drawn again in torso coordinates (would detach from rotated wrists).
   if(graphic)return;
   if(point&&side===1){
    line(c,handX+4,handY-7,handX+21,handY-16,skin,6);
    circle(c,handX+21,handY-16,3,skin);
   }else if(pose==='wave'&&side===1){
    // Four fingers plus an opposing thumb, all following the eased action.
    for(let k=0;k<4;k++){
     const fx=handX-6+k*4;
     line(c,fx,handY-4,fx+(k-1.5)*1.5*acting,handY-8-[9,13,11,7][k]*acting,skin,3.5);
    }
    line(c,handX-7,handY+1,handX-7-7*acting,handY-3-4*acting,skin,4);
   }else if(celebrate){
    for(let k=-1;k<=1;k++)line(c,handX+k*4,handY-6,handX+k*5,handY-14,skin,3);
   }else if(gesture&&side===1){
    line(c,handX+6,handY+1,handX+15,handY-3,skin,5);
   }
  }
  if(graphic&&orientation<0){arm(1);arm(-1);}else{arm(-1);arm(1);}
  // Props are anchored to the animated torso, not laid over a static background.
  if(graphic){c.save();c.globalAlpha*=1-rear*.82;}
  if(prop==='sample'){
   c.save();c.translate((wrists[-1].x+wrists[1].x)/2,(wrists[-1].y+wrists[1].y)/2-15);c.rotate(-.12+Math.sin(t*1.4)*.12);
   rounded(c,-11,-41,22,54,8,'#b9dce0b0','#dcebea',1.5);rounded(c,-8,-18,16,27,6,'#5a9d88');rounded(c,-13,-44,26,8,2,'#52696c');line(c,-6,-33,-6,1,'#f0fffa',1.6);c.restore();
  }else if(prop==='envelope'){
   c.save();c.translate(wrists[1].x+2,wrists[1].y-12);c.rotate(-.23);rounded(c,-31,-20,62,40,3,'#ddc59a','#78614d',1.5);polygon(c,[[-29,-18],[0,5],[29,-18]],'#c4a77f','#927356',1);circle(c,0,4,4,'#934c42');c.restore();
  }else if(pose==='read'||pose==='hold'){
   c.save();c.translate((wrists[-1].x+wrists[1].x)/2,(wrists[-1].y+wrists[1].y)/2-2);
   c.rotate(Math.atan2(wrists[1].y-wrists[-1].y,wrists[1].x-wrists[-1].x));
   rounded(c,-38,-27,76,58,5,'#eed3a3','#664b40',3);
   polygon(c,[[-36,-25],[0,-2],[36,-25]],'#d5b68a','#7e614c',1.5);
   for(let i=0;i<3;i++)line(c,-24,6+i*7,24-i*5,6+i*7,'#92785e',2);
   circle(c,19,-8,7,'#bd4f45');c.restore();
  }else if(pose==='phone'){
   c.save();c.translate(wrists[1].x+1,wrists[1].y-4);c.rotate(-.12+Math.sin(t*2)*.018);
   rounded(c,-11,-22,25,43,5,'#121927','#687d88',3);
   rounded(c,-7,-15,18,27,2,'#398a9f');rounded(c,-4,-9,12,3,1,P.accent);
   circle(c,2,17,2,'#adbfd0');c.restore();
  }else if(pose==='carry'||pose==='lift'){
   c.save();c.translate((wrists[-1].x+wrists[1].x)/2,(wrists[-1].y+wrists[1].y)/2-10);
   rounded(c,-43,-33,86,63,4,'#a47c50',outline,2);
   polygon(c,[[-43,-33],[-28,-44],[55,-44],[43,-33]],'#d4b281',outline,1.5);
   line(c,-35,-23,35,20,'#705136',3);line(c,-35,20,35,-23,'#705136',3);
   rounded(c,-13,-34,26,8,2,'#56483a');c.restore();
  }else if(['cup','drink','eat','write','draw','camera','book','take-note','type-phone','hammer','shovel','sweep','play-music'].includes(pose)){
   c.save();c.translate(wrists[1].x,wrists[1].y);c.rotate(-.16+Math.sin(t*3)*.08);
   if(['cup','drink','eat'].includes(pose)){rounded(c,-13,-22,25,29,4,'#d9b899',outline,2);circle(c,15,-8,7,null,'#d9b899',3);}
   else if(['write','draw','take-note'].includes(pose)){rounded(c,-43,-10,49,34,3,'#e0d5b9',outline,1.2);for(let i=0;i<3;i++)line(c,-37,-2+i*7,-5,-2+i*7,'#988b76',1);line(c,-5,4,15,-27,'#d0ac69',4);}
   else if(pose==='camera'){rounded(c,-22,-15,40,28,4,'#263344',outline,2);circle(c,0,-1,9,'#85aeb9',outline,2);}
   else if(pose==='type-phone'){rounded(c,-12,-23,24,43,4,'#284c65',outline,2);}
   else if(pose==='book'){rounded(c,-67,-34,79,58,3,'#755742',outline,2);rounded(c,-64,-31,73,51,2,'#eee1c6',outline,1);line(c,-28,-30,-28,19,'#998366',1.5);for(let i=0;i<5;i++){line(c,-59,-21+i*7,-33,-21+i*7,'#a4937b',1);line(c,-23,-21+i*7,4,-21+i*7,'#a4937b',1);}}
   else if(pose==='play-music'){rounded(c,-30,-14,35,43,12,'#a96d49',outline,2);line(c,0,0,44,-27,'#d1b582',6);}
   else{line(c,0,10,12,-58,'#b28c5d',6);rounded(c,0,-63,24,12,2,'#71808a',outline,1);}
   c.restore();
  }else if(pose==='think'){
   c.save();c.globalAlpha=.68;circle(c,43,-66,4,P.secondary);circle(c,51,-88,6,P.secondary);c.restore();
  }
  if(graphic)c.restore();
  c.restore();
  // independent head neck pivot
  c.save();c.translate(weight.x+sw*.25+Math.sin(Math.PI*phase)*(pose==='recoil'?-7:0),4+weight.drop+profile.neck+torsoOffset-(graphic?3:0)+(pose==='nod'?Math.sin(Math.PI*phase*2)*4*acting:0));
  c.rotate((emotion==='surprise'?-.07:emotion==='happy'?.07:emotion==='sad'?-.085:Math.sin(t*1.1)*.016)+
    (pose==='nod'?Math.sin(Math.PI*phase*2)*.075*acting:pose==='listen'?-.085*acting:pose==='recoil'?-.13*Math.sin(Math.PI*phase)*acting:0)+(pose==='phone'?.045*Math.sin(t*2):0)+
    (pose==='handoff'||pose==='handshake'?-.035*Math.sin(Math.PI*phase)*acting:0)+
    // Audio-induced head nod is deliberately small: no jittery bobbing at syllable level.
    voiceEnergy*.024*Math.sin(t*3.7+look*.4));
  const yaw=graphic?clamp(Math.sin(orientation)*.88+gazeX*.35,-1,1):0;
  const turn=yaw*.24;
  const traits=faceTraits(look),express=graphic?.48+.52*acting:1;
  if(graphic)c.translate(turn*22,0);c.scale(profile.headX*(graphic?anatomy.headX:editorial?.81:1)*(1-Math.abs(turn)),profile.headY*(graphic?anatomy.headY:editorial?.84:1));
  if(graphic){c.save();c.globalAlpha*=1-rear;}
  // Softer jaw silhouette and light falloff, retaining the existing identity dimensions.
  if(graphic){
   const a=Math.abs(yaw),sign=yaw<0?-1:1;
   c.save();c.scale(sign,1);
   // Curved anatomy replaces the polygonal jaw. Keep the existing head rig.
   c.beginPath();c.moveTo(-39,-85);c.bezierCurveTo(-42,-108,-20,-117,4,-113);
   c.bezierCurveTo(30,-113,43,-98,39+a*3,-51);
   c.bezierCurveTo(40+a*8,-26,30+a*5,-7,20+a*8+traits.jaw,4);
   c.quadraticCurveTo(7+a*14,19+traits.chin,-9+a*10,13+traits.chin);
   c.bezierCurveTo(-25-traits.jaw,8,-39,-16,-39,-42);c.closePath();
   const face=c.createLinearGradient(litSide*34,-87,-litSide*38,10);
   face.addColorStop(0,tint(skin,1.15));face.addColorStop(.43,skin);face.addColorStop(1,tint(skin,.70));
   c.fillStyle=face;c.fill();c.strokeStyle=tint(skin,.43);c.lineWidth=1.8;c.stroke();
   c.restore();
   c.save();if(litSide>0)c.scale(-1,1);
   const cheek=c.createRadialGradient(-20,-33,2,-20,-33,25);
   cheek.addColorStop(0,tint(skin,1.16));cheek.addColorStop(1,tint(skin,1.16)+'00');
   circle(c,-20,-33,25,cheek);
   const shade=c.createRadialGradient(20,-22,1,20,-22,19);
   shade.addColorStop(0,tint(skin,.73)+'99');shade.addColorStop(1,tint(skin,.73)+'00');circle(c,20,-22,19,shade);
   c.beginPath();c.moveTo(28,-63);c.quadraticCurveTo(34,-39,26,-16);c.quadraticCurveTo(20,-5,14,0);c.strokeStyle=tint(skin,.78);c.lineWidth=1.5;c.stroke();
   c.save();c.globalAlpha=.36;c.lineWidth=.8;c.strokeStyle=tint(skin,.48);c.beginPath();
   for(let j=0;j<6;j++){const x=19+j*2.4,y=-17+j*2;c.moveTo(x,y);c.lineTo(x+4,y-9);}
   c.stroke();c.restore();c.restore();
  }else if(editorial){
   // Less oversized head; asymmetric, tapered jaw and softly shaded facial planes.
   c.beginPath();c.moveTo(-36,-87);c.bezierCurveTo(-43,-111,-13,-117,15,-110);
   c.bezierCurveTo(40,-107,44,-80,38,-44);c.bezierCurveTo(38,-12,18,12,3,16);
   c.bezierCurveTo(-15,14,-35,-7,-37,-34);c.closePath();
   c.fillStyle=material(c,-36,-90,37,12,skin);c.fill();c.strokeStyle=tint(skin,.54);c.lineWidth=1.6;c.stroke();
   polygon(c,[[23,-75],[36,-46],[27,-15],[12,8],[20,-25]],tint(skin,.90));
   polygon(c,[[-30,-68],[-17,-76],[-12,-38],[-27,-22]],tint(skin,1.07));
  }else rounded(c,-41,-104,83,119,31,material(c,-36,-90,37,12,skin),outline,4);
  c.save();c.globalAlpha=.24;
  c.strokeStyle=tint(skin,.66);c.lineWidth=1.7;c.beginPath();c.moveTo(-33,-19);
  c.quadraticCurveTo(-31,7,-11,12);c.stroke();c.restore();
  if(!graphic){c.save();c.globalAlpha=.15;const faceLight=c.createRadialGradient(-22,-77,5,0,-43,82);
  faceLight.addColorStop(0,'#fff6dd');faceLight.addColorStop(1,'#4b2335');
  rounded(c,-37,-100,75,108,28,faceLight);c.restore();}
  // hair / colored shadow / ear details
  if(!graphic)polygon(c,[[28,-94],[41,-75],[39,-16],[26,2],[20,-4],[29,-36]],'#b8826f');
  if(graphic){
   for(const side of [-1,1]){const far=Math.max(0,side*yaw),radius=12*(1-far*.72);circle(c,side*(40-far*7),-49,radius,skin,outline,1.5);}
  }else{circle(c,-40,-49,12,skin,outline,2);circle(c,41,-47,12,skin,outline,2);}
  for(const side of [-1,1]){
   const far=graphic?Math.max(0,side*yaw):0;
   c.strokeStyle=tint(skin,.74);c.lineWidth=2*(1-far*.6);c.beginPath();c.arc(side*(41-far*7),-48,6*(1-far*.72),side<0?-.9:1.2,side<0?1.5:3.7);c.stroke();
  }
  if(profile.hairStyle!=='bald')polygon(c,[[-43,-82],[-40,-110],[-23,-126],[18,-123],[39,-106],[45,-76],[25,-87],[8,-88],[-15,-81]],hair);
  // Outfit variants 0-3 knit beanies, 4/6 asymmetrical hair, 5 beret, 7 side-parted fringe.
  if(profile.hairStyle){
   const h=profile.hairStyle;
   if(h==='bald'){for(const side of [-1,1]){rounded(c,side*35-6,-92,12,28,5,hair);for(let j=0;j<4;j++)line(c,side*35-4+j*2,-89,side*35-5+j*2,-68,tint(hair,.82),.8);}}
   else if(h==='long'||h==='bob'||h==='ponytail'||h==='bun'){
    for(const side of [-1,1])rounded(c,side*39-11,-106,22,h==='long'?130:72,11,hair);
    polygon(c,[[-45,-83],[-41,-116],[-15,-135],[25,-131],[45,-109],[37,-79],[18,-108],[-15,-91]],hair,outline,2);
    if(h==='bun')circle(c,22,-136,22,hair,outline,2);
    if(h==='ponytail')polygon(c,[[32,-101],[56,-111],[70,-83],[64,-18],[43,-47]],hair,outline,2);
   }else if(h==='curly'){for(let i=0;i<8;i++)circle(c,-39+i*11,-108-Math.sin(i*.5)*13,15,hair,outline,1);}
   else if(h==='helmet'||h==='cap'||h==='hat'||h==='chef'){
    const col=h==='helmet'?'#d4a740':h==='chef'?'#f1e9dc':coatHi;
    rounded(c,-48,-133,96,53,23,col,outline,3);
    rounded(c,-53,-91,108,12,4,tint(col,.78),outline,2);
    if(h==='chef')for(let i=0;i<4;i++)circle(c,-35+i*23,-135,19,col,outline,1);
    if(h==='hat')rounded(c,-62,-90,124,11,4,col,outline,2);
   }else{c.beginPath();c.moveTo(-44,-83);c.bezierCurveTo(-50,-121,-24,-139,1,-134);c.bezierCurveTo(29,-138,46,-120,45,-92);c.quadraticCurveTo(31,-103,11,-110);c.quadraticCurveTo(-5,-89,-44,-83);c.closePath();c.fillStyle=material(c,-32,-131,37,-85,hair);c.fill();c.strokeStyle=outline;c.lineWidth=1.6;c.stroke();}
  }else if(look<4){
   polygon(c,[[-48,-82],[-43,-119],[-23,-134],[24,-134],[40,-118],[48,-80],[41,-71],[-42,-71]],['#d6e9e4','#f1a9ba','#c0e2ac','#edc1ad'][look],outline,5);
   for(let i=-3;i<=3;i++)line(c,i*11,-125,i*10,-81,look%2?'#cf7e9d':'#8eaaa9',2.2);
   rounded(c,-47,-85,94,17,5,look%2?'#ec91b0':'#b8d2d0',outline,3);
   rounded(c,-14,-140,28,10,3,P.accent);
  }else if(look===4||look===6){
   polygon(c,[[-44,-94],[-42,-114],[-13,-136],[34,-128],[48,-91],[28,-93],[14,-81],[0,-102],[-19,-78]],hair,outline,3);
   polygon(c,[[-28,-105],[0,-125],[19,-91],[-15,-75]],look===4?'#3b4653':'#62546f');
   rounded(c,-48,-83,16,44,7,hair);
  }else if(look===5){
   polygon(c,[[-45,-103],[-39,-123],[-4,-139],[38,-127],[48,-105],[36,-85],[-39,-83]],'#b67d59',outline,4);
   rounded(c,-50,-94,102,15,6,'#d7a57b',outline,2);
   circle(c,7,-135,4,P.accent);
  }else{
   polygon(c,[[-47,-93],[-35,-122],[-3,-136],[34,-130],[43,-106],[14,-94],[-4,-83],[-12,-100],[-33,-79]],hair,outline,3);
   polygon(c,[[-16,-122],[25,-125],[36,-101],[2,-104]],'#9d6450');
  }
  if(graphic&&(!profile.hairStyle||['part','swept','long','bob','ponytail','bun','curly'].includes(profile.hairStyle))){
   c.save();c.globalAlpha=.36;c.strokeStyle=tint(hair,1.65);c.lineWidth=1.4;c.beginPath();
   for(let j=0;j<12;j++){const x=-34+j*5.4,dir=x<faceTraits(look).part?-1:1;c.moveTo(x,-111+(j%3)*2);c.quadraticCurveTo(x+dir*8,-128+(j%2)*5,x+dir*12,-119);}
   c.stroke();c.restore();
  }
  // Project the central face features toward the viewing direction, while
  // compressing the far half of the face. The skull/hair remain independently drawn.
  if(graphic){c.save();c.translate(yaw*13,0);c.scale(1-Math.abs(yaw)*.25,1);}
  // V14: animation-friendly brows, soft eyelids and gaze — no binary blink jumps.
  const surprise=emotion==='surprise'||pose==='recoil',angry=emotion==='angry',sad=emotion==='sad',happy=emotion==='happy';
  const browDrift=Math.sin(t*.95+look*.46)*1.35;
  c.save();c.strokeStyle=hair;c.lineWidth=4;c.lineCap='round';
  for(const side of [-1,1]){
   const far=graphic?Math.max(0,side*yaw):0;
   c.save();if(graphic){c.translate(side*20*far*.58,0);c.scale(1-far*.58,1);}
   const a=side*10,b=side*30,baseline=-52+browDrift+(graphic?traits.eyeGap*.25:0);
   if(graphic)c.lineWidth=traits.brow+(angry?.8:0);
   const lift=(surprise?-9:sad?side*-3:angry?side*4:happy?2:0)*express;
   const mid=(angry?side*4:sad?-5:surprise?-5:1)*express;
   c.beginPath();c.moveTo(a,baseline+lift+mid);
   c.quadraticCurveTo(side*20,baseline-4+lift,b,baseline+lift-mid);
   c.stroke();c.restore();
  }
  c.restore();
  const blinkTime=((t+(look%4)*.19)%4.1+4.1)%4.1;
  const secondBlink=((t+look*.23)%6.8+6.8)%6.8;
  const closing=Math.max(smooth(pulse(blinkTime,1.87,.16)),smooth(pulse(secondBlink,5.4,.14)));
  const squint=happy ? .20 : angry ? .12 : sad ? .08 : 0;
  const eyeH=Math.max(1.15,(surprise?(editorial?15:20):(editorial?11:15))*(graphic?traits.eyeHeight:1)*(1-squint)*(1-closing*.96));
  const eyeY=-43+(15-eyeH)*.35;
  for(const side of [-1,1]){
   const eyeX=(side===-1?-29:11)+(graphic?side*traits.eyeGap:0),far=graphic?Math.max(0,side*yaw):0;
   c.save();if(graphic){const center=eyeX+8.5;c.translate(center,0);c.scale((1-far*.68)*traits.eyeWidth/17,1);c.rotate(side*traits.eyeTilt);c.translate(-center,0);}
   // Almond-shaped lids instead of rectangular eyes. Clip the iris during blinks.
   c.save();c.beginPath();c.moveTo(eyeX,eyeY+eyeH*.55);
   c.quadraticCurveTo(eyeX+8.5,eyeY-eyeH*.38,eyeX+17,eyeY+eyeH*.5);
   c.quadraticCurveTo(eyeX+8.5,eyeY+eyeH*1.37,eyeX,eyeY+eyeH*.55);
   c.closePath();c.fillStyle=graphic?'#e9e4d9':'#fff7df';c.fill();c.strokeStyle=graphic?tint(skin,.44):outline;c.lineWidth=graphic?1.05:1.7;c.stroke();c.clip();
   if(eyeH>6){
    const px=eyeX+9+Math.sin(t*.88)*.65+clamp(gazeX,-1,1)*(graphic?4.7:3.4);
    const py=eyeY+eyeH*.57+clamp(gazeY,-1,1)*1.8;
    const radius=Math.min(graphic?4.6:editorial?3.7:4.6,eyeH*.40);
    circle(c,px,py,radius,['#526f6a','#77604e','#465c78','#78654d'][look%4]);
    circle(c,px,py,radius*.60,'#18212b');
    circle(c,px-1.3,py-1.5,.95,'#fff');
   }
   c.restore();
   if(happy&&closing<.5){
    line(c,eyeX-3,eyeY+eyeH+4,eyeX+5,eyeY+eyeH+6,'#a36e66',1.4);
   }c.restore();
  }
  // Small face and equipment details make the eight identities readable in close-ups.
  if(profile.detail==='round-glasses'||profile.detail==='square-glasses'){
   c.save();c.lineWidth=3;c.strokeStyle=profile.detail==='round-glasses'?'#d6b891':'#4a5065';
   if(profile.detail==='round-glasses'){
    circle(c,-20,-33,16,null,c.strokeStyle,3);circle(c,20,-33,16,null,c.strokeStyle,3);
   }else{
    rounded(c,-37,-48,33,30,6,null,c.strokeStyle,3);rounded(c,4,-48,33,30,6,null,c.strokeStyle,3);
   }
   line(c,-4,-33,4,-33,c.strokeStyle,3);line(c,-37,-35,-46,-43,c.strokeStyle,2);line(c,37,-35,46,-43,c.strokeStyle,2);
   c.restore();
  }else if(profile.detail==='headphones'){
   c.save();c.strokeStyle='#e7d6b3';c.lineWidth=8;c.beginPath();c.arc(0,-63,49,Math.PI*1.01,Math.PI*1.99);c.stroke();
   rounded(c,-52,-69,15,40,7,'#708b94','#31495c',3);
   rounded(c,38,-69,15,40,7,'#708b94','#31495c',3);c.restore();
  }else if(profile.detail==='freckles'){
   for(let side of [-1,1])for(let i=0;i<3;i++){
    circle(c,side*(19+i*5),-14-(i%2)*4,1.5,'#b67862');
   }
  }else if(profile.detail==='stubble'){
   c.save();c.globalAlpha=.35;polygon(c,[[-32,-10],[-27,14],[0,21],[25,13],[32,-10],[19,5],[-13,7]],'#654e4c');c.restore();
  }else if(profile.detail==='eyebrow-notch'){
   line(c,18,-54,22,-48,skin,5);
  }else if(profile.detail==='moustache'){
   polygon(c,[[-20,-6],[-5,-12],[0,-8],[5,-12],[20,-6],[11,0],[0,-3],[-11,0]],hair);
  }else if(profile.detail==='wrinkles'){
   for(const side of [-1,1])for(let j=0;j<3;j++)line(c,side*28,-24+j*6,side*35,-21+j*6,tint(skin,.7),1.1);
  }else if(profile.detail==='brow'){
   line(c,-28,-56,-9,-53,'#2c303d',6);line(c,9,-53,29,-56,'#2c303d',6);
  }
  if(graphic){const n=traits.nose,nx=yaw*9; c.beginPath();c.moveTo(nx-1,-36);c.quadraticCurveTo(nx-2,-25,nx-6-n*.35,-16+n);c.quadraticCurveTo(nx-4,-10+n,nx+5+n*.35,-13+n);c.strokeStyle=tint(skin,.65);c.lineWidth=1.15;c.stroke();line(c,nx+2,-30,nx+4,-17+n,tint(skin,1.12),1.2);circle(c,nx-3,-13+n,1.2,tint(skin,.6));}
  else if(editorial){polygon(c,[[0,-34],[-7,-13],[3,-10],[6,-15]],tint(skin,.86));line(c,-6,-12,2,-10,tint(skin,.65),1.2);line(c,1,-31,5,-16,tint(skin,1.09),1.2);}else{line(c,-1,-30,-5,-12,'#bd7a66',2.6);line(c,-5,-12,3,-10,'#bd7a66',2);}
  const audioDriven=Number.isFinite(mouthOpen)?clamp(mouthOpen):null;
  const speechShape=audioDriven===null?clamp(.48+.28*Math.sin(t*9.5+look*.7)+.19*Math.sin(t*16.7+look)):audioDriven;
  const speaking=emotion==='surprise'||(audioDriven===null?
    (emotion==='speak'&&Math.sin(t*11+look*1.7)>.05)||(emotion==='happy'&&Math.sin(t*12+look*1.3)>.65):
    (audioDriven>.13&&(emotion==='speak'||emotion==='happy')));
  if(speaking){
   const openness=surprise?1:Math.max(.08,speechShape);
   const height=surprise?13:2+openness*13;
   if(graphic){const w=traits.mouth;c.beginPath();c.moveTo(-w,0);c.quadraticCurveTo(0,-2,w,0);c.bezierCurveTo(w*.8,height*.8,w*.42,height,0,height);c.bezierCurveTo(-w*.42,height,-w*.8,height*.8,-w,0);c.closePath();c.fillStyle='#62383e';c.fill();c.strokeStyle=tint(skin,.72);c.lineWidth=1.3;c.stroke();}else rounded(c,-10,-1,20,height,5,'#713e4b','#a56b65',2);
   if(!surprise&&height>7){line(c,-5,2.1,5,2.1,'#d8c3ad',1.7);line(c,-4,height*.77,4,height*.77,'#ab6764',1.8);}
  }
  else if(emotion==='happy'){const w=graphic?traits.mouth:14;c.strokeStyle='#703f48';c.lineWidth=graphic?1.8:3.4;c.beginPath();c.moveTo(-w,-1);c.quadraticCurveTo(0,9,w,-1);c.stroke();line(c,-w,-1,-w-2,-3,tint(skin,.72),1.15);line(c,w,-1,w+2,-3,tint(skin,.72),1.15);}
  else if(emotion==='sad'){c.strokeStyle='#703f48';c.lineWidth=3.3;c.beginPath();c.arc(0,11,10,Math.PI+.25,2*Math.PI-.25);c.stroke();c.save();c.globalAlpha=.58;polygon(c,[[29,-19],[26,-11],[31,-7],[34,-12]],'#84c7d9');c.restore()}
  else if(angry){c.strokeStyle='#813c3f';c.lineWidth=3.7;c.beginPath();c.moveTo(-12,6);c.quadraticCurveTo(0,-2,12,6);c.stroke()}
  else if(surprise){rounded(c,-8,-1,16,21,8,'#733747','#bc7770',2)}
  else line(c,graphic?-traits.mouth:-8,2,graphic?traits.mouth:10,1,'#824c4a',graphic?1.8:2.8);
  if(graphic){
   line(c,-traits.mouth*.6,10,traits.mouth*.6,10,tint(skin,.76),.9);
   if(traits.age>.7){for(const side of [-1,1]){for(let j=0;j<3;j++)line(c,side*25,-27+j*5,side*32,-25+j*5,tint(skin,.7),.9);line(c,side*13,-11,side*19,4,tint(skin,.78),1);}}
   if(angry)line(c,-2,-59,1,-52,tint(skin,.64),1.2);
   if(surprise)for(let j=0;j<2;j++)line(c,-15+j*2,-72+j*5,15-j*2,-72+j*5,tint(skin,.76),.9);
  }
  // Blush and cheek contour blend softly rather than flat circles.
  for(const side of [-1,1]){
   const x=side*26,g=c.createRadialGradient(x,-15,1,x,-15,12);
   g.addColorStop(0,tint(skin,.87)+'80');g.addColorStop(1,tint(skin,.87)+'00');
   c.fillStyle=g;c.fillRect(x-12,-27,24,24);
  }
  if(graphic){
   c.restore(); // face projection
   c.restore(); // front visibility
   if(rear>0){
    c.save();c.globalAlpha*=rear;
    // Rear skull, nape and individually recognizable hair/hat silhouette.
    const h=profile.hairStyle|| (look<4?'cap':look===5?'hat':'part');
    const bald=h==='bald',long=['long','bob','ponytail','bun'].includes(h);
    polygon(c,[[-37,-89],[-26,-111],[21,-111],[38,-88],[36,-36],[24,-9],[13,5],[-13,5],[-26,-9],[-38,-36]],material(c,-36,-90,36,10,skin),outline,2);
    circle(c,-37,-48,8,skin,outline,1);circle(c,37,-48,8,skin,outline,1);
    if(!bald){
     c.beginPath();c.moveTo(-42,-80);c.bezierCurveTo(-46,-128,36,-143,44,-81);
     c.lineTo(36,long?8:-29);c.quadraticCurveTo(0,long?23:-8,-36,long?8:-29);c.closePath();
     c.fillStyle=material(c,-35,-105,35,-26,hair);c.fill();c.strokeStyle=outline;c.lineWidth=2;c.stroke();
     if(h==='bun')circle(c,3,-105,22,hair,outline,2);
     if(h==='ponytail')polygon(c,[[13,-80],[30,-70],[25,23],[9,35],[3,-19]],hair,outline,2);
     if(h==='curly')for(let i=0;i<7;i++)circle(c,-30+i*10,-100+(i%2)*3,12,hair);
     if(['cap','hat','helmet','chef'].includes(h)){
      const hat=h==='helmet'?'#d4a740':h==='chef'?'#f1e9dc':coatHi;
      rounded(c,-46,-132,92,51,20,hat,outline,2);
      rounded(c,-47,-92,94,11,3,tint(hat,.75),outline,1.5);
     }else for(let i=0;i<7;i++){const xx=-27+i*9;c.beginPath();c.moveTo(xx,-107);c.quadraticCurveTo(xx+5,-72,xx*.65,-36);c.strokeStyle=tint(hair,1.3);c.lineWidth=.9;c.stroke();}
    }
    if(profile.detail==='headphones'){rounded(c,-45,-69,12,37,5,'#657e85',outline,1);rounded(c,33,-69,12,37,5,'#657e85',outline,1);}
    c.restore();
   }
  }
  c.restore();c.restore();
  const wrist=wrists[1],wx=wrist.x*torsoScale,wy=wrist.y*anatomy.torsoY;
  return {wrist:{x:x+(facing<0?-1:1)*scale*(weight.x+wx*Math.cos(torsoAngle)-wy*Math.sin(torsoAngle)),
   y:y+scale*(bob+weight.drop+torsoOffset+wx*Math.sin(torsoAngle)+wy*Math.cos(torsoAngle))}};
 }
 characterProfile(variant){
  const id=characterId(variant);
  return {id,...CHARACTER_PROFILES[id]};
 }
 bot(t,x,y,s,P){const c=this.c;c.save();c.translate(x,y+Math.sin(t*4)*5);c.scale(s,s);
  c.shadowColor=P.accent;c.shadowBlur=13;rounded(c,-31,-29,62,59,16,P.accent,'#482b44',6);c.shadowBlur=0;
  rounded(c,-18,-38,36,16,7,P.accentDark,'#482b44',3);rounded(c,-24,-13,48,29,11,'#ec8662');
  rounded(c,-17,-9,8,14,3,'#1b2540');rounded(c,8,-9,8,14,3,'#1b2540');
  line(c,-25,17,-35,31,'#ffb97e',11);line(c,25,17,35,31,'#ffb97e',11);
  line(c,-18,28,-17,40,'#ffb97e',12);line(c,18,28,17,40,'#ffb97e',12);
  circle(c,32,-25,5,P.secondary);
  c.restore();
 }
 stageCard(t,P,{title,subtitle,value}){const c=this.c;
  c.save();c.shadowColor='#070d1b';c.shadowBlur=30;rounded(c,45,154,342,314,18,'#121d32','#547486',3);c.restore();
  rounded(c,63,173,306,42,7,'#1c2f49');circle(c,82,195,6,P.accent);circle(c,102,195,6,P.secondary);
  c.font='bold 14px sans-serif';c.fillStyle='#b8cbd2';c.fillText(title,122,200);
  c.textAlign='center';c.font='900 51px sans-serif';c.fillStyle='#f9e5be';c.fillText(value,216,292);
  c.font='bold 13px sans-serif';c.fillStyle=P.secondary;c.fillText(subtitle,216,323);
  // properly animated spline/chart, not static poster
  const p=smooth((t-5.1)/2);let pts=[];
  for(let k=0;k<8;k++)pts.push([70+k*42,414-(k*7 + Math.sin(k*1.7)*29)*p]);
  for(let i=0;i<6;i++)line(c,70,354+i*19,363,354+i*19,'#314456',1);
  c.strokeStyle=P.accent;c.lineWidth=6;c.lineJoin='round';c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();
  for(let i=0;i<8;i++)circle(c,...pts[i],4,'#ffe1a8');
 }
 liveMonitor(t,P){const c=this.c;rounded(c,48,139,337,333,13,'#0f1d32','#50627d',6);
  rounded(c,60,154,311,285,5,'#101b31');
  for(let i=0;i<13;i++){const bar=8+((i*39)%35)+clamp((t-6.2)*17,0,55);rounded(c,76+i*22,372-bar,13,bar,2,i%3===0?P.secondary:P.accent)}
  rounded(c,86,189,245,18,5,'#253f54');c.font='bold 14px sans-serif';c.fillStyle='#e7e4dc';c.fillText('MOTION ENGINE',96,203);
  for(let j=0;j<5;j++){rounded(c,86,225+j*25,215-(j*17)%49,6,2,j%2?P.accent:'#5fb6ab')}
  rounded(c,95,448,240,18,5,'#26394d');
 }
 scene0(t,P){const c=this.c;this.room(t,P);
  // camera slow push with subtle vertical drift
  const move=smooth(t/4.1),sc=mix(1,1.12,move);c.save();c.translate(216,320);c.scale(sc,sc);c.translate(-216,-320);
  this.human(t,{x:250,y:435,scale:1.12,pose:t>2.45?'gesture':'type',emotion:t>2.45?'surprise':'focus',P});this.desk(t,P);
  c.restore();this.bot(t,385,495,.49,P);
 }
 scene1(t,P){const c=this.c;this.room(t,P); // punch-in to person, camera is continuous near section
  const p=smooth((t-4.15)/1.2);c.save();c.translate(216,340);let sc=1.04+.10*p;c.scale(sc,sc);c.translate(-216,-340);
  this.human(t,{x:200,y:418,scale:1.18,pose:'point',emotion:'speak',P});
  this.bot(t,347,462,.83,P);this.desk(t,P);c.restore();
  for(let i=0;i<6;i++){const x=273+i*22,y=170+i*31+Math.sin(t*2+i)*4;circle(c,x,y,2.4,P.secondary)}
  rounded(c,269,129,139,62,10,'#13283a','#527e88',2);c.fillStyle=P.accent;c.font='900 19px sans-serif';c.fillText('100% CODE',280,155);c.font='bold 10px sans-serif';c.fillStyle='#b7dad7';c.fillText('NO GENERATION',282,175);
 }
 scene2(t,P){this.skyline(t,P);const c=this.c;
  let g=c.createLinearGradient(0,400,0,768);g.addColorStop(0,'#1b2540');g.addColorStop(1,'#2c1a34');c.fillStyle=g;c.fillRect(0,403,432,365);
  for(let i=0;i<7;i++){line(c,216,470,i*90-90,768,'#4a3b55',2);line(c,0,475+i*50,432,475+i*50,'#443c50',1)}
  // architectural columns create depth
  rounded(c,-25,90,73,415,8,'#573747','#1d1b33',7);rounded(c,386,80,75,437,8,'#55384b','#1d1b33',7);
  for(let y=90;y<490;y+=45){rounded(c,-20,y,50,6,1,'#6c4a58');rounded(c,402,y,51,6,1,'#6c4a58')}
  const w=(t-8.1)*2.2;
  this.human(t,{x:130+(t-8.1)*35,y:426,scale:1.3,pose:'walk',emotion:'happy',walk:w,P});
  this.bot(t,90+(t-8.1)*45,562,.66,P);
  c.save();c.shadowBlur=22;c.shadowColor=P.accent;rounded(c,302,194,89,63,8,'#24364c','#c78f65',3);c.restore();c.font='900 15px sans-serif';c.fillStyle='#f7d4a7';c.fillText('RENDER',315,222);c.fillText('READY',324,244);
 }
 scene3(t,P){const c=this.c;this.room(t,P);c.save();c.translate(216,316);const sc=1.15+.27*smooth((t-12.9)/2.7);c.scale(sc,sc);c.translate(-216,-316);
  this.human(t,{x:227,y:393,scale:1.23,pose:'gesture',emotion:t<14.1?'surprise':'happy',P});this.desk(t,P);c.restore();
  for(let i=0;i<12;i++){const ang=(i*2.399)+t*.18;const r=160+Math.sin(t*1.2+i)*12,cx=216+Math.cos(ang)*r,cy=328+Math.sin(ang)*r;rounded(c,cx,cy,6,6,2,i%2?P.accent:P.secondary)}
 }
 scene4(t,P){const c=this.c;this.skyline(t,P);c.fillStyle='#0b1426';c.fillRect(0,387,432,381);
  this.stageCard(t,P,{title:'ГОТОВЫЙ РЕЗУЛЬТАТ',subtitle:'АРТ · ДВИЖЕНИЕ · МОНТАЖ',value:'30 FPS'});
  this.bot(t,216,537,1.13,P);
  const amt=clamp((t-16.9)*1.4);if(amt>0){c.globalAlpha=amt;rounded(c,47,609,338,58,10,P.accent);c.textAlign='center';c.fillStyle='#1b2332';c.font='900 20px sans-serif';c.fillText('ГОЛОСОВАЯ STUDIO',216,646);c.textAlign='start';c.globalAlpha=1}
 }
 caption(t,P){const c=this.c;const cap=this.options.captions?.find(z=>t>=z.start&&t<z.end);if(!cap)return;
  const input=String(cap.text||'').replace(/\s+/g,' ').trim().slice(0,160);
  if(!input)return;
  const maxWidth=366,maxLines=3;
  function wrap(size){
   c.font=`900 ${size}px "DejaVu Sans", sans-serif`;
   const words=input.split(' ').filter(Boolean),out=[];let current='';
   for(const word of words){const candidate=current?current+' '+word:word;
    if(current&&c.measureText(candidate).width>maxWidth){out.push(current);current=word;}else current=candidate;
   }
   if(current)out.push(current);
   return out;
  }
  let fontSize=25,lines=wrap(fontSize);
  while(fontSize>18&&(lines.length>maxLines||lines.some(x=>c.measureText(x).width>maxWidth))){fontSize-=2;lines=wrap(fontSize)}
  if(lines.length>maxLines){
   const rest=lines.slice(maxLines-1).join(' ');lines=lines.slice(0,maxLines-1);
   let tail=rest;while(tail.length>1&&c.measureText(tail+'…').width>maxWidth)tail=tail.slice(0,-1);
   lines.push(tail.trimEnd()+'…');
  }
  // Compact translucent subtitle shading: retain the scene, feet and props.
  const g=c.createLinearGradient(0,620,0,744);g.addColorStop(0,'#0a122400');g.addColorStop(.4,'#0b122b80');g.addColorStop(1,'#070d1d20');c.fillStyle=g;c.fillRect(0,620,W,124);
  const progress=clamp((t-cap.start)/.2);c.save();c.globalAlpha=progress;c.translate(0,(1-smooth(progress))*13);
  c.textAlign='center';c.font=`900 ${fontSize}px "DejaVu Sans", sans-serif`;
  for(let i=0;i<lines.length;i++){const y=681+(i-(lines.length-1)/2)*29;
   c.lineWidth=6;c.strokeStyle='#0b1020';c.strokeText(lines[i],W/2,y,maxWidth);
   c.fillStyle=i===lines.length-1&&lines.length>1?P.accent:'#fff4e7';c.fillText(lines[i],W/2,y,maxWidth);
  }
  c.restore();c.textAlign='left';
 }
 draw(time){if(this.options.plan&&window.MotionDirector?.render(this,Number(time)||0))return;this.c.setTransform(this.canvas.width/W,0,0,this.canvas.height/H,0,0);const realTime=clamp(Number(time)||0,0,Number(this.options.duration)||18);const t=realTime*18/(Number(this.options.duration)||18);const P=palettes[this.options.style]||palettes.amber;
  this.clear(P.base);let scene= t<3.3?0:t<6.1?1:t<12.5?2:t<15.7?3:4;
  const c=this.c;c.save();
  if(scene===0)this.scene0(t,P);else if(scene===1)this.scene1(t,P);else if(scene===2)this.scene2(t,P);else if(scene===3)this.scene3(t,P);else this.scene4(t,P);
  c.restore();
  // cut masks pulse but never freeze/unintended gaps
  for(const b of [3.3,6.1,12.5,15.7]){const s=pulse(t,b,.13);if(s>0){c.save();c.globalAlpha=.55*s;c.fillStyle=P.accent;c.fillRect(0,0,W,H);c.restore()}}
  // cinematic edge darkening
  const vg=c.createRadialGradient(W/2,H/2,220,W/2,H/2,510);vg.addColorStop(0,'#0000');vg.addColorStop(1,'#03071490');c.fillStyle=vg;c.fillRect(0,0,W,H);
  this.caption(realTime,P);this.grain(t);
 }
}
MotionEngine.actorLight=actorLight;
MotionEngine.stepCycle=stepCycle;
MotionEngine.solveJoint=solveJoint;
MotionEngine.weightShift=weightShift;
MotionEngine.motionArc=motionArc;
MotionEngine.faceTraits=faceTraits;
MotionEngine.anatomyFor=anatomyFor;
MotionEngine.characterCount=CHARACTER_PROFILES.length;
MotionEngine.environments=Object.freeze({...Object.fromEntries(['archive','cafe','home','office','workshop','station','park','alley'].map(x=>[x,{name:x,base:x}])),...EXTRA_SETS});
MotionEngine.actions=Object.freeze([...['idle','walk','run','type','point','gesture','celebrate','read','hold','phone','think','listen','recoil','nod','wave','handoff','handshake'],...Object.keys(ACTION_PROFILES)]);
MotionEngine.characters=CHARACTER_PROFILES.map((p,id)=>({id,name:p.name||'Герой '+(id+1)}));
window.MotionEngine=MotionEngine;window.MotionPalettes=Object.keys(palettes);
})();
