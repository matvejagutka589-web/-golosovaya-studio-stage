// Distance-driven foot planting, deterministic under seeks and export.
const clamp=x=>Math.max(0,Math.min(1,x));
export const strideLength=pose=>pose==='sneak'?.58:pose==='march'?.93:.80;
export function plantedFoot(distance,side,pose='walk'){
 const L=strideLength(pose),support=.62,offset=side===1?.5:0,cycle=Math.max(0,distance)/L+offset,step=Math.floor(cycle),phase=cycle-step;
 const anchor=(step-offset+support*.5)*L;
 const u=clamp((phase-support)/(1-support)),ease=u*u*(3-2*u),lift=(pose==='sneak'?.055:.095)*Math.sin(Math.PI*u)**2;
 return {lateral:side*.115,forward:anchor+L*ease-distance,lift,plant:phase<=support,worldForward:anchor+L*ease,pitch:.13*Math.sin(2*Math.PI*u)};
}
