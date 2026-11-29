export function routeClear(points,bounds,obstacles,r=.36){
 if(!Array.isArray(points)||points.length<2||points.length>128)return false;
 const margin=r+.08;
 if(points.some(p=>!Array.isArray(p)||p.length!==2||p.some((v,i)=>!Number.isFinite(v)||v<bounds.min[i]+margin-1e-7||v>bounds.max[i]-margin+1e-7)))return false;
 for(let k=1;k<points.length;k++)for(const box of obstacles){
  const a=points[k-1],b=points[k];let lo=0,hi=1,hit=true;
  for(let i=0;i<2;i++){
   const d=b[i]-a[i],min=box.min[i]-r,max=box.max[i]+r;
   if(Math.abs(d)<1e-10){if(a[i]<min||a[i]>max){hit=false;break;}}
   else{let t=(min-a[i])/d,u=(max-a[i])/d;if(t>u)[t,u]=[u,t];lo=Math.max(lo,t);hi=Math.min(hi,u);if(lo>hi){hit=false;break;}}
  }
  if(hit)return false;
 }
 return true;
}

export function pathLength(points){let length=0;for(let i=1;i<points.length;i++)length+=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);return length;}

export function pathAt(points,d){
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(len<1e-8)continue;
  if(d<=len||i===points.length-1){const u=Math.max(0,Math.min(1,d/len));return {position:a.map((v,j)=>v+(b[j]-v)*u),direction:b.map((v,j)=>(v-a[j])/len)};}
  d-=len;
 }
 return {position:points.at(-1).slice(),direction:[0,1]};
}

export function chooseBakedRoute(candidates,start,front,bounds,obstacles,speed,limit){
 if(!(speed>0))return null;
 let best=null,score=-Infinity;
 for(const p of candidates||[]){
  if(!Array.isArray(p)||p.length<2||Math.hypot(p[0][0]-start[0],p[0][1]-start[1])>.025)continue;
  const points=[start.slice(),...p.slice(1).map(x=>x.slice())],length=pathLength(points);
  if(length<.65||length>limit+.001||!routeClear(points,bounds,obstacles))continue;
  const initial=pathAt(points,.05).direction,end=points.at(-1),progress=(end[0]-start[0])*front[0]+(end[1]-start[1])*front[1];
  const value=progress+.4*length+.45*(initial[0]*front[0]+initial[1]*front[1])-.05*(points.length-2);
  if(value>score){score=value;best={start:start.slice(),direction:initial,length,speed,blocked:false,points,source:'recast-baked'};}
 }
 return best;
}

export function freeFloorTriangles(bounds,obstacles,step=.25){
 const positions=[],indices=[];const nx=Math.ceil((bounds.max[0]-bounds.min[0])/step),nz=Math.ceil((bounds.max[1]-bounds.min[1])/step);
 if(nx*nz>200000)throw Error('Nav floor too large');
 for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
  const x=bounds.min[0]+i*step,z=bounds.min[1]+j*step,X=Math.min(x+step,bounds.max[0]),Z=Math.min(z+step,bounds.max[1]);
  if(obstacles.some(b=>x<=b.max[0]&&X>=b.min[0]&&z<=b.max[1]&&Z>=b.min[1]))continue;
  const k=positions.length/3;positions.push(x,0,z,x,0,Z,X,0,Z,X,0,z);indices.push(k,k+1,k+2,k,k+2,k+3);
 }
 return {positions,indices};
}
