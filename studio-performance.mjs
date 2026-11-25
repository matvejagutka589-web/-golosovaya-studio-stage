// Absolute-time actor performance profiles, in metres relative to actor.
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const PI=Math.PI;
export const enhancedActions=['point','gesture','wave','stop','salute','shrug','cross-arms','clap','applaud','push','pull','phone','type-phone','check-watch','stretch','nod','listen','explain','think','hammer','sweep'];
export function performance(pose,t,p,seated=false,variant=0,enhanced=false){
 p=clamp(p);const wave=Math.sin(t*2.1),breath=Math.sin(t*2.4)*.007,base=seated?.77:1.10;
 const q={hands:{},grips:{},head:[0,.04*wave,0],torso:[0,.025*wave,0],object:null};
 const hand=(side,x,y,z,grip='relaxed')=>{q.hands[side]=[x,y,z];q.grips[side]=grip};
 const both=(width,y,z,grip)=>{hand(-1,-width,y,z,grip);hand(1,width,y,z,grip)};
 switch(pose){
 case 'read':case 'book':{const y=base+.075+breath,z=.31;both(.145,y,z,'book');q.object={kind:pose==='read'?'letter':'book',anchor:'both'};q.head=[.23,.045*Math.sin(t*1.9),-.04];q.torso=[.06,0,0];break;}
 case 'inspect':{const y=base+.23+.065*smooth(p),z=.28;hand(1,.09,y,z,'pinch');hand(-1,-.14,base-.08,.18,'relaxed');q.object={kind:'sample',anchor:1};q.head=[.16,-.10,-.08];q.torso=[.045,-.06,0];break;}
 case 'write':{hand(-1,-.135,base,.34,'flat');hand(1,.10+.037*Math.sin(t*7),base+.016+.006*Math.sin(t*12),.37+.020*Math.cos(t*5),'pen');q.object={kind:'pen',anchor:1};q.head=[.32,.04,0];q.torso=[.13,0,0];break;}
 case 'type':{for(const s of [-1,1])hand(s,s*.13+.012*Math.sin(t*10+s),base+.005+.012*Math.sin(t*19+s),.38,'type');q.head=[.07,.05*Math.sin(t*1.1),0];q.torso=[.08,0,0];break;}
 case 'camera':{both(.11,1.45+.012*wave,.26,'camera');q.object={kind:'camera',anchor:'both'};q.head=[-.035,.02*wave,0];q.torso=[.02,0,0];break;}
 case 'carry':case 'lift':{both(.19,base+(pose==='lift'?.24*smooth(p):-.08),.31,'box');q.object={kind:'box',anchor:'both'};q.torso=[.055,0,0];break;}
 case 'reach':q.head=[.12,-.09,0];q.grips[1]='pinch';break;
 case 'handoff':case 'handshake':q.head=[-.02,.03,0];q.grips[1]='grasp';q.grips[-1]='grasp';break;
 case 'wave':q.grips[1]='open';q.head=[-.03,.06*wave,.025];break;
 case 'gesture':q.head=[.035,.10*wave,.035*wave];q.torso=[0,.05*wave,0];break;
 case 'recoil':q.head=[-.14,.05,-.08];q.torso=[-.14,0,0];break;
 }
 if(enhanced){
  const phase=(Number(variant)||0)*.71,beat=Math.sin(t*2.7+phase),amp=.25+.75*smooth(p/.18)*smooth((1-p)/.20),swing=Math.sin(t*5.2+phase),Y=seated?.82:1.12;
  const move=(s,x,y,z,grip='relaxed')=>hand(s,s*.25+(x-s*.25)*amp,Y-.18+(y-(Y-.18))*amp,.08+(z-.08)*amp,grip);
  switch(pose){
  case 'point':move(1,.24,Y+.16,.54,'point');q.head=[-.025,.13,0];q.torso=[.015,.13*amp,0];break;
  case 'explain':case 'gesture':move(1,.26+.07*beat,Y+.08+.08*swing,.33+.04*beat,'open');move(-1,-.28,Y-.05-.05*beat,.23,'open');q.torso=[.02,.09*beat,0];break;
  case 'wave':move(1,.39,Y+.34+.035*swing,.20,'open');q.head=[-.04,.08*beat,.05];q.torso=[0,.04*beat,-.04];break;
  case 'stop':move(1,.24,Y+.22,.43,'open');q.torso=[-.035,.02,0];break;
  case 'salute':move(1,.24,Y+.48,.18,'flat');q.head=[-.035,0,0];q.torso=[-.035,0,0];break;
  case 'shrug':for(const s of [-1,1])move(s,s*.42,Y+.08,.21,'open');q.torso=[-.05,0,.035*beat];q.head=[-.04,.05,.08*beat];break;
  case 'cross-arms':move(1,-.14,Y+.02,.20,'relaxed');move(-1,.14,Y+.10,.24,'relaxed');q.torso=[-.035,.025,0];break;
  case 'clap':case 'applaud':{const gap=.045+.145*(.5+.5*Math.cos(t*12+phase));for(const s of [-1,1])move(s,s*gap,Y+.12,.33,'flat');q.torso=[.025,0,.025*beat];break;}
  case 'push':for(const s of [-1,1])move(s,s*.22,Y+.02,.34+.18*smooth(p),'open');q.torso=[.13*amp,0,0];break;
  case 'pull':for(const s of [-1,1])move(s,s*.12,Y+.04,.48-.26*smooth(p),'grasp');q.torso=[-.12*amp,0,0];break;
  case 'phone':move(1,.16,Y+.43,.12,'camera');q.object={kind:'phone',anchor:1,ear:true};q.head=[.045,-.08,-.07];break;
  case 'type-phone':move(-1,-.07,Y+.02,.29,'camera');move(1,.025+.018*swing,Y+.04,.33,'point');q.object={kind:'phone',anchor:-1};q.head=[.26,0,0];break;
  case 'check-watch':move(-1,-.10,Y+.07,.27,'relaxed');q.head=[.29,-.10,0];break;
  case 'stretch':for(const s of [-1,1])move(s,s*.34,Math.min(1.91,Y+.67),.12,'open');q.torso=[-.09,0,0];break;
  case 'nod':q.head=[.10*Math.sin(t*3.4+phase),.025*beat,0];break;
  case 'listen':q.head=[.025+.025*beat,.06,.065];q.torso=[.025,0,0];break;
  case 'think':move(1,.10,Y+.31,.145,'chin');q.head=[.08,-.07,.06];break;
  case 'hammer':move(1,.22,Y+.10+.20*(.5+.5*swing),.35,'grasp');q.object={kind:'hammer',anchor:1};q.torso=[.09+.04*swing,.04*beat,0];break;
  case 'cup':case 'drink':{const sip=pose==='drink'?smooth(p/.32)*(1-smooth((p-.64)/.30)):0;hand(1,.21-.11*sip,1.08+.36*sip,.23+.03*sip,'grasp');q.object={kind:'cup',anchor:1};q.head=[-.12*sip,0,0];break;}
  case 'draw':case 'take-note':{hand(-1,-.13,Y-.03,.30,'book');hand(1,.12+.045*Math.sin(t*5),Y+.005,.31+.024*Math.cos(t*7),'pen');q.object={kind:'notebook',anchor:-1};q.head=[.28,0,0];break;}
  case 'shovel':{const dig=.5+.5*Math.sin(t*3.1+phase);hand(-1,-.16,Y+.08-.15*dig,.33,'grasp');hand(1,.15,Y-.21-.18*dig,.48,'grasp');q.object={kind:'shovel',anchor:'both'};q.torso=[.12+.19*dig,.07*beat,0];break;}
  case 'eat':{const bite=smooth(p/.30)*(1-smooth((p-.64)/.30));hand(-1,-.15,Y-.12,.28,'book');hand(1,.15-.08*bite,Y-.05+.39*bite,.33-.11*bite,'pen');q.object={kind:'meal',anchor:'both'};q.head=[.12*bite,0,0];break;}
  case 'dance':{for(const s of [-1,1])move(s,s*(.30+.07*Math.sin(t*2.8+s)),Y+.13+.13*Math.sin(t*3.2+s*1.4),.18+.06*beat,'open');q.torso=[.025,.12*beat,.085*swing];q.head=[-.02,.08*beat,.04*swing];break;}
  case 'sweep':{const dx=.17*beat;move(-1,-.12+dx,Y+.08,.29,'grasp');move(1,.12+dx,Y-.16,.39,'grasp');q.object={kind:'broom',anchor:'both'};q.torso=[.13,.13*beat,0];break;}
  }
 }
 return q;
}
export const gripCurl={relaxed:.22,open:.03,book:.32,pinch:.58,pen:.64,type:.34,camera:.65,box:.28,flat:.06,grasp:.53,point:.72,chin:.43};
export function stridePhase(distance,pose){return Math.max(0,distance)/(pose==='run'?.95:.68)}

// Model-local right/left differs among imported skeletons. Infer the
// anatomical lateral axis from the neutral shoulders, never from a clip.
export function anatomicalSign(leftX,rightX){return Number.isFinite(leftX)&&Number.isFinite(rightX)&&Math.abs(rightX-leftX)>.015?Math.sign(rightX-leftX):1;}
export function profilePoint(local,axis=1){return [local[0]*axis,local[1],local[2]];}
export function handDirection(pose,side,axis=1){
 if(side===1&&['drink','cup'].includes(pose))return [.10*axis,.90,.12];
 if(side===1&&pose==='think')return [-.24*axis,.94,.12];
 if(side===1&&pose==='phone')return [-.16*axis,.98,.04];
 if(side===1&&pose==='wave')return [.18*axis,.96,.12];
 if(side===1&&pose==='stop')return [0,.98,.15];
 if(side===1&&pose==='salute')return [-.85*axis,.42,.12];
 if(pose==='clap'||pose==='applaud')return [-side*.84*axis,.12,.50];
 if(pose==='stretch')return [side*.13*axis,.98,.10];
 return null;
}

// Full-body choreography in metres. Root movement is independent of
// the imported idle clip; feet retain stable anchors during grounded actions.
export const physicalActions=['jump','crouch','sit','stand-up','lift','bow'];
export function physicalBeat(pose,p,hipHeight=.86){
 if(!physicalActions.includes(pose))return null;
 p=clamp(p);const rise=(a,b)=>smooth((p-a)/(b-a)),pulse=(a,b,c,d)=>rise(a,b)*(1-rise(c,d));
 let drop=0,air=0,back=0,lean=0,reach=.18,handY=.90,width=.24,footWidth=.125,footZ=0,load=0,grip='relaxed';
 if(pose==='jump'){
  const prep=pulse(.03,.23,.23,.34),land=pulse(.63,.76,.78,.98),u=clamp((p-.34)/.29);
  air=.32*4*u*(1-u);drop=.21*prep+.16*land;lean=.20*(prep+land);
  handY=.88-.13*prep+.52*rise(.23,.45)*(1-rise(.62,.85))+air;reach=.13+.14*prep;width=.27;
 }else if(pose==='crouch'){
  load=pulse(.04,.30,.72,.98);drop=.34*load;back=-.11*load;lean=.31*load;handY=.91-.28*load;reach=.18+.16*load;footWidth=.15;
 }else if(pose==='sit'||pose==='stand-up'){
  load=pose==='sit'?rise(.12,.73):1-rise(.18,.78);drop=Math.max(0,hipHeight-.49)*load;back=-.15*load;lean=.24*pulse(.07,.30,.48,.82);handY=.86-.15*load;reach=.17+.15*load;footZ=.18;footWidth=.14;
 }else if(pose==='lift'){
  const lower=rise(.03,.32),up=rise(.42,.86);load=lower*(1-up);drop=.32*load;back=-.06*load;lean=.35*load;handY=.89-.54*lower+.67*up;reach=.28+.08*load;width=.18;footWidth=.15;grip='box';
 }else if(pose==='bow'){
  load=pulse(.08,.36,.56,.92);drop=.09*load;back=-.06*load;lean=.53*load;handY=.85-.18*load;reach=.13+.10*load;
 }
 const hands={};for(const s of [-1,1])hands[s]=[s*width,handY,reach];
 return {pose,drop,air,back,lean,hands,grip,footWidth,footZ,load,holding:pose==='lift'?rise(.30,.42):0,hipY:hipHeight-drop+air};
}
