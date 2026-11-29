import baked from './recast-v24-routes.mjs';
import {chooseBakedRoute,pathAt} from './path-v24.mjs';
const SPEED={"quaternius_ual1_jog_fwd_loop":2.4,"quaternius_ual1_walk_formal_loop":1.05,"quaternius_ual1_walk_loop":1.3,"quaternius_ual2_walk_carry_loop":0.8,"kaykit_cc0_running_a":2.4,"kaykit_cc0_running_b":2.4,"kaykit_cc0_walking_a":1.25,"kaykit_cc0_walking_b":1.25,"kaykit_cc0_walking_c":1.05,"kaykit_cc0_sneaking":0.55,"cmu_02_01_walk_casual":1.15,"cmu_07_01_walk_neutral":1.25,"cmu_07_04_walk_slow":0.7,"cmu_07_12_walk_brisk":1.6,"cmu_09_01_run_forward":2.6,"cmu_82_10_walk_sad":0.75,"cmu_82_12_walk_happy_brisk":1.45};
export const araTravelSpeed=id=>SPEED[id]||0;
export function planAraTravel(start,front,bounds,obstacles,speed,maxDistance=7,radius=.36){
 const zero={start:start.slice(),direction:front.slice(),length:0,speed,blocked:true};
 if(!Number.isFinite(speed)||speed<=0)return zero;
 const margin=radius+.08,lo=[bounds.min[0]+margin,bounds.min[1]+margin],hi=[bounds.max[0]-margin,bounds.max[1]-margin];
 if(start.some((v,i)=>v<lo[i]||v>hi[i]))return zero;
 const boxes=obstacles.map(b=>({min:b.min.map(v=>v-radius),max:b.max.map(v=>v+radius)}));
 if(boxes.some(b=>start.every((v,i)=>v>=b.min[i]&&v<=b.max[i])))return zero;
 const yaw=Math.atan2(front[0],front[1]);let best=zero,bestScore=-Infinity;
 for(const angle of [0,.35,-.35,.7,-.7,1.05,-1.05,1.57,-1.57,2.1,-2.1,Math.PI]){
  const d=[Math.sin(yaw+angle),Math.cos(yaw+angle)];let limit=maxDistance;
  for(let i=0;i<2;i++)if(Math.abs(d[i])>1e-8)limit=Math.min(limit,((d[i]>0?hi[i]:lo[i])-start[i])/d[i]);
  for(const b of boxes){let enter=0,exit=limit,hit=true;for(let i=0;i<2;i++){if(Math.abs(d[i])<1e-8){if(start[i]<b.min[i]||start[i]>b.max[i]){hit=false;break;}}else{let a=(b.min[i]-start[i])/d[i],z=(b.max[i]-start[i])/d[i];if(a>z)[a,z]=[z,a];enter=Math.max(enter,a);exit=Math.min(exit,z);if(enter>exit){hit=false;break;}}}if(hit&&exit>=0)limit=Math.min(limit,Math.max(0,enter-.04));}
  if(limit<.25)continue;
  const score=limit-.55*Math.abs(angle);
  if(score>bestScore){bestScore=score;best={start:start.slice(),direction:d,length:limit,speed,blocked:false};}
 }
 return best;
}
export function sampleAraTravel(route,t,span){
 const speed=route.speed||0;
 if(route.blocked||!speed||!Number.isFinite(span)||span<=0)return {distance:0,weight:0,position:route.start.slice(),clipTime:0,velocity:0};
 const total=Math.min(span,route.length/speed+.35),r=Math.min(.35,total/2),distance=Math.min(route.length,speed*(total-r)),peak=distance/(total-r),u=Math.max(0,Math.min(total,t));
 let x,v;
 if(u<r){v=peak*u/r;x=.5*v*u;}else if(u<total-r){v=peak;x=peak*(u-r/2);}else{const remaining=total-u;v=peak*remaining/r;x=distance-.5*peak*remaining*remaining/r;}
 const w=Math.max(0,Math.min(1,v/speed));
 return {distance:x,weight:w*w*(3-2*w),position:route.start.map((p,i)=>p+route.direction[i]*x),clipTime:x/speed,velocity:v};
}

// Conservative planar routes based on actual loaded object bounds. Not a navmesh.
export function travelGeometry(T,env){
 const ground=env.manifest.surfaces.find(s=>s.id===(env.manifest.indoor?'floor':'terrain'));
 if(!ground||ground.size.length!==2)throw Error('Ara travel ground missing');
 const [x,,z]=ground.position,[w,d]=ground.size;
 const bounds={min:[x-w/2,z-d/2],max:[x+w/2,z+d/2]};
 const obstacles=[];env.group.updateMatrixWorld(true);
 for(const o of env.group.children){
  if(!o.name.startsWith('prop_')&&!env.manifest.surfaces.some(s=>s.id===o.name&&s.shape==='box')&&o.name!=='wall_front')continue;
  const b=new T.Box3().setFromObject(o);if(b.isEmpty()||b.max.y<ground.position[1]+.15||b.min.y>ground.position[1]+1.65||!b.min.toArray().concat(b.max.toArray()).every(Number.isFinite))continue;
  obstacles.push({min:[b.min.x,b.min.z],max:[b.max.x,b.max.z]});
 }
 return {bounds,obstacles};
}
export function createAraTravel(T,actors,env,motions){
 const {bounds,obstacles}=travelGeometry(T,env);
 const starts=actors.map(a=>[a.root.position.x,a.root.position.z]);
 const original=actors.map(a=>({position:a.root.position.clone(),yaw:a.root.rotation.y}));
 const reservation=[];const routes=[];
 for(let i=0;i<actors.length;i++){
  const a=actors[i],root=a.root;root.updateMatrixWorld(true);
  const point=n=>root.getObjectByName(n).getWorldPosition(new T.Vector3());
  const eye=point('LeftEye').add(point('RightEye')).multiplyScalar(.5).sub(point('Head'));eye.y=0;
  const yaw=eye.lengthSq()>1e-8?Math.atan2(eye.x,eye.z):root.rotation.y;
  const front=[Math.sin(yaw),Math.cos(yaw)],speed=araTravelSpeed(motions[i]);
  const partnerBoxes=starts.filter((_,j)=>j!==i).map(p=>({min:p.map(v=>v-.36),max:p.map(v=>v+.36)}));
  const blockers=[...obstacles,...partnerBoxes,...reservation],limit=env.manifest.indoor?4:7;
  const route=chooseBakedRoute(baked.environments?.[env.environmentId]?.[i],starts[i],front,bounds,blockers,speed,limit)||planAraTravel(starts[i],front,bounds,blockers,speed,limit,.36);
  if(!route.source)route.source='v18-straight';
  const end=route.start.map((v,j)=>v+route.direction[j]*route.length);
  if(!route.blocked){const p=route.points||[route.start,end];for(let k=1;k<p.length;k++)reservation.push({min:p[k-1].map((v,j)=>Math.min(v,p[k][j])-.36),max:p[k-1].map((v,j)=>Math.max(v,p[k][j])+.36)});}
  routes.push({route,bindOffset:root.rotation.y-yaw});
 }
 return {routes,apply(t,span){
  return actors.map((a,i)=>{
   const {route,bindOffset}=routes[i],rest=original[i],root=a.root;
   root.position.copy(rest.position);root.rotation.y=rest.yaw;
   if(!route.speed)return null;
   const p=sampleAraTravel(route,t,span);
   let dir=route.direction;if(route.points){const at=pathAt(route.points,p.distance);p.position=at.position;const before=pathAt(route.points,Math.max(0,p.distance-.15)).position,after=pathAt(route.points,Math.min(route.length,p.distance+.15)).position;dir=after.map((v,j)=>v-before[j]);if(Math.hypot(...dir)<1e-6)dir=at.direction;}
   if(!route.blocked){root.position.x=p.position[0];root.position.z=p.position[1];root.rotation.y=Math.atan2(dir[0],dir[1])+bindOffset;}
   root.updateMatrixWorld(true);
   return {...p,blocked:route.blocked,clip:motions[i],navigation:route.source,waypoints:route.points?.length||2};
  });
 }};
}
