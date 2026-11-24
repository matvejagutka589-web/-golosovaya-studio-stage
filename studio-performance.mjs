// Absolute-time actor performance profiles, in metres relative to actor.
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const PI=Math.PI;
export function performance(pose,t,p,seated=false){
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
 return q;
}
export const gripCurl={relaxed:.22,open:.03,book:.32,pinch:.58,pen:.64,type:.34,camera:.65,box:.28,flat:.06,grasp:.53};
export function stridePhase(distance,pose){return Math.max(0,distance)/(pose==='run'?.95:.68)}
