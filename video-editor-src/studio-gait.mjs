// Distance-driven foot planting, deterministic under seeks and export.
const clamp=x=>Math.max(0,Math.min(1,x));
export const strideLength=pose=>pose==='run'?1.02:pose==='sneak'?.58:pose==='march'?.93:.80;
export function gaitProfile(pose){
 return pose==='run'?{support:.44,lift:.165,pitch:.22,arms:.23}:pose==='sneak'?{support:.70,lift:.055,pitch:.08,arms:.06}:pose==='march'?{support:.62,lift:.125,pitch:.16,arms:.18}:{support:.62,lift:.095,pitch:.13,arms:.12};
}
export function plantedFoot(distance,side,pose='walk'){
 const L=strideLength(pose),{support,lift:height,pitch}=gaitProfile(pose),offset=side===1?.5:0,cycle=Math.max(0,distance)/L+offset,step=Math.floor(cycle),phase=cycle-step;
 const anchor=(step-offset+support*.5)*L;
 const u=clamp((phase-support)/(1-support)),ease=u*u*(3-2*u),lift=height*Math.sin(Math.PI*u)**2;
 return {lateral:side*.115,forward:anchor+L*ease-distance,lift,plant:phase<=support,worldForward:anchor+L*ease,pitch:pitch*Math.sin(2*Math.PI*u)};
}
export function locomotionBody(distance,pose){
 const cycle=Math.max(0,distance)/strideLength(pose),a=cycle*2*Math.PI,profile=gaitProfile(pose);
 const flight=pose==='run'?Math.max(0,Math.min(plantedFoot(distance,-1,pose).lift,plantedFoot(distance,1,pose).lift)):0;
 const hands={};for(const side of [-1,1]){const swing=side*Math.sin(a),running=pose==='run';hands[side]=[side*(running?.22:.25),running?1.10+.075*swing:.86+.045*Math.abs(swing), (running?.17:.06)+profile.arms*swing];}
 return {rise:flight*.35,lean:pose==='run'?.14:pose==='sneak'?.11:.025,twist:.045*Math.sin(a),hands};
}
