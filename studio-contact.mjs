// Continuous contact choreography in metres, independent of clip frame rate.
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const mix=(a,b,t)=>a+(b-a)*t;
export function contactBeat(kind,p){
 p=clamp(p);
 const exchange=['gift','key','book-exchange','tool-exchange'].includes(kind),high=kind==='high-five',shake=kind==='handshake',bump=kind==='fist-bump';
 const meet=smooth((p-.08)/.25),release=smooth((p-.72)/.25),hold=meet*(1-release),pass=exchange?smooth((p-.44)/.14):0;
 const y=high?1.37:bump?1.17:1.11,offset=exchange?(kind==='gift'?.10:.045):.018;
 const pump=shake?.021*Math.sin((p-.33)*Math.PI*13)*hold:0;
 const handA=[mix(-.28,-offset,hold),mix(.98,y+pump,hold),mix(.19,shake?.20:.23,hold)];
 const handB=[mix(.28,offset,hold),mix(.98,y+pump,hold),mix(.19,shake?.20:.23,hold)];
 if(exchange){handA[1]+= .06*(1-pass)*(1-hold);handB[1]+=.06*pass*(1-hold);}
 return {a:handA,b:handB,hold,pass,exchange,grip:high?'open':bump?'grasp':kind==='key'?'pinch':'grasp',contact:!exchange&&hold>.97};
}
