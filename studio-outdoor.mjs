// Procedural, metric-scale outdoor sets, deterministic and instanced by World.
// Actor corridor stays level. No external image generation or network calls.
export const outdoorSets=['mountain','forest','park','beach','river','bridge','station','square'];
// Keep the actor and contact shadows at y=0. The banks rise outside the
// performance lane, with a winding colour boundary rather than a raised strip.
export function forestFloor(THREE) {
 const width=16, depth=26, columns=64, rows=104;
 const terrain=new THREE.PlaneGeometry(width,depth,columns,rows);
 terrain.rotateX(-Math.PI/2);
 terrain.translate(0,0,-7);
 const points=terrain.getAttribute('position'), colours=[];
 const soil=new THREE.Color('#88765e'), litter=new THREE.Color('#514b31'), moss=new THREE.Color('#596744');
 for(let i=0;i<points.count;i++){
  const x=points.getX(i),z=points.getZ(i);
  const lane=Math.abs(x-.28*Math.sin(.45*z));
  const edge=THREE.MathUtils.smoothstep(lane,1.14,1.87);
  const bank=THREE.MathUtils.smoothstep(Math.abs(x),1.85,3.5);
  const variation=.5+.25*Math.sin(x*2.7+z*1.4)+.25*Math.cos(z*3.6-x*.8);
  points.setY(i,-.006+bank*(.05+.25*variation));
  const colour=litter.clone().lerp(moss,variation).lerp(soil,1-edge);
  colour.multiplyScalar(.85+.20*variation+.10*Math.sin(i*135.1));
  colours.push(colour.r,colour.g,colour.b);
 }
 terrain.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
 terrain.computeVertexNormals();
 return terrain;
}

// Each branch tier is a ring of staggered fronds, with a raised central
// rib and independent tips. The same mesh can be instanced at varying scales.
export function coniferTier(THREE) {
 const verts=[], colours=[];
 const ridge=new THREE.Color('#bdc5ab'), lower=new THREE.Color('#747e60');
 const triangle=(a,b,c)=>{for(const [p,colour] of [a,b,c]){verts.push(...p);colours.push(colour.r,colour.g,colour.b);}};
 for(let i=0;i<11;i++){
  const angle=i*2.399963, reach=.35+.15*Math.sin(i*2.71)**2;
  const dy=(i/10-.5)*.55;
  const point=(distance,side,y,shade)=>[[Math.cos(angle)*distance-Math.sin(angle)*side,y+dy,Math.sin(angle)*distance+Math.cos(angle)*side],shade];
  const root=point(.025,0,.31,ridge),tip=point(reach,0,-.18,lower),rib=point(reach*.51,0,.05,ridge);
  const left=point(reach*.45,-.12,-.12,lower),right=point(reach*.45,.12,-.12,lower);
  triangle(root,rib,left);triangle(root,right,rib);triangle(rib,tip,left);triangle(rib,right,tip);
  for(const side of [-1,1]){
   const a=point(reach*.25,0,.15,ridge), b=point(reach*.66,0,-.04,ridge);
   triangle(a,b,point(reach*.76,side*.14,-.21,lower));
  }
 }
 const tier=new THREE.BufferGeometry();
 tier.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
 tier.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
 tier.computeVertexNormals();
 return tier;
}

export function buildOutdoor(w,id){
 if(!outdoorSets.includes(id))return false;
 const b=(x,y,z,X,Y,Z,c)=>w.box([x,y,z],[X,Y,Z],c);
 const rod=(a,b,d,c)=>w.rod(a,b,d,c);
 const draw=(type,p,s,c,yaw=0)=>w.draw(type,p,s,c,yaw);
 const rnd=(i,j=0)=>{const v=Math.sin((i+1)*91.731+(j+1)*38.119)*17359.136;return v-Math.floor(v);};
 const bark=['#594a36','#64523d','#4c4439'],leaf=['#405b38','#4d6941','#596f46','#65794a','#384f36'],rock=['#777a70','#8b887a','#686f69','#9c988b'];
 const tree=(x,z,h,i,pine=false)=>{
  let dx=(rnd(i,9)-.5)*.24,dz=(rnd(i,8)-.5)*.20;
  if(pine&&id==='forest'){
   const knee=[x+dx*.45,h*.38,z+dz*.45];
   rod([x,-.02,z],knee,h*.068,bark[i%3]);
   rod(knee,[x+dx,h*.90,z+dz],h*.041,bark[(i+1)%3]);
   for(let k=0;k<9;k++){
    const t=k/8, spread=h*(.44-.37*t);
    draw('conifer-tier',[x+dx*t,h*(.27+.70*t),z+dz*t],[spread,h*.22,spread],leaf[(i+k)%5],i*.91+k*1.14);
   }
   return;
  }
  rod([x,0,z],[x+dx,h*.83,z+dz],h*.055,bark[i%3]);
  for(let j=0;j<5;j++){
   const angle=j*2.399+i*.71,yy=h*(.39+j*.105),r=h*(pine?.12:.17)*(1-j*.075),xx=x+Math.cos(angle)*r,zz=z+Math.sin(angle)*r;
   rod([x+dx*.5,yy,z+dz*.5],[xx,yy+h*.115,zz],h*.017,bark[i%3]);
   if(pine){draw('cone',[x+dx,yy+h*.20,z+dz],[h*(.62-j*.071),h*.40,h*(.57-j*.065)],leaf[(i+j)%5],angle);}
   else for(let k=0;k<3;k++){const a=angle+k*2.09,rr=r*.64;w.ball([xx+Math.cos(a)*rr,yy+h*(.10+k*.04),zz+Math.sin(a)*rr],[h*(.27+rnd(i+j,k)*.11),h*.23,h*.30],leaf[(i+j+k)%5]);}
  }
  if(!pine)w.ball([x+dx,h*.91,z+dz],[h*.37,h*.29,h*.36],leaf[(i+2)%5]);
 };
 const grass=(x,z,i)=>{for(let j=0;j<3;j++){let a=(i+j)*2.399,h=.08+rnd(i,j)*.17;rod([x,0,z],[x+Math.cos(a)*h*.45,h,z+Math.sin(a)*h*.45],.014,leaf[(i+j)%5]);}};
 const bench=(x,z)=>{for(let k=0;k<4;k++)b(x,.47,z-.16+k*.09,1.26,.038,.075,'#795f47');for(let k=0;k<3;k++)b(x,.69+k*.09,z-.20,1.26,.068,.035,'#795f47');for(const s of [-1,1]){rod([x+s*.48,0,z+.13],[x+s*.48,.46,z+.13],.052,'#384243');rod([x+s*.48,0,z-.17],[x+s*.48,.95,z-.22],.052,'#384243');}};
 const hills=(high=false)=>{for(let row=0;row<3;row++)for(let j=0;j<7;j++){let i=row*7+j;draw('ridge',[(j-3)*6+(row%2)*2,-.06,-17-row*7-rnd(i)*3],[9,high?5.4+rnd(i,3)*7:1.2+rnd(i,3)*2.7,10],(high?['#596c70','#75888a','#9eaaaa']:['#667960','#7c8b70','#97a08d'])[row],rnd(i,5)*2);}};
 const base=id==='beach'?'#b7a17c':id==='mountain'?'#858578':id==='forest'||id==='park'?'#777b5b':'#858781';
 b(0,-.12,0,50,.2,50,base);
 if(['mountain','forest','park'].includes(id)){
  if(id!=='forest')hills(id==='mountain');
  // The central walkable path is level, surrounded by uneven shoulders.
  if(id==='forest'){
   draw('forest-floor',[0,0,0],[1,1,1],'#ffffff');
   // A clearing ends in layered stands. The camera sees trunks and
   // distant crowns even when tracking laterally across the actor lane.
   for(let row=0;row<3;row++)for(let i=0;i<9;i++){
    const index=100+row*9+i,x=(i-4)*1.8+(rnd(index,2)-.5)*1.1;
    const z=-7.3-row*3.7-rnd(index,3)*2.1;
    tree(x,z,3.8+rnd(index,4)*2.8,index,true);
   }
   tree(-2.50,-1.75,4.8,70,true);
   tree(2.65,-2.25,5.4,71,true);

   for(let i=0;i<48;i++){
    const side=i%2?1:-1,x=side*(1.48+rnd(i,5)*1.65),z=1.2-rnd(i,8)*15;
    const scale=.07+rnd(i,4)*.32;
    draw('rock',[x,.01,z],[scale,scale*.51,scale*.86],rock[i%4],rnd(i,6)*6.28);
   }
  }else if(id==='park')b(0,-.013,-6,2.85,.025,24,'#a09379');
  for(let i=0;i<34;i++){let s=i%2?1:-1,x=s*(2.0+rnd(i,1)*7),z=-.4-rnd(i,2)*18;
   if(id==='mountain'&&i%3===0)tree(x,z,1.7+rnd(i,4)*2.1,i,true);
   else if(id==='forest'||(id==='park'&&i%3===0))tree(x,z,2.8+rnd(i,4)*2.4,i,id==='forest'&&i%4!==0);
   else draw('rock',[x,.02,z],[.35+rnd(i)*1.6,.24+rnd(i,4)*1.0,.45+rnd(i,6)],rock[i%4],rnd(i,7)*6.28);
  }
  for(let i=0;i<72;i++){let s=i%2?1:-1,x=s*(1.65+rnd(i,2)*5),z=-.4-rnd(i,3)*10;grass(x,z,i);}
  if(id==='park')for(const s of [-1,1])bench(s*2.35,-2.8);
 }else if(id==='beach'||id==='river'){
  hills(false);
  // Shore lies behind the actor corridor. Irregular shallow bands lead to open water.
  b(0,-.014,-12,44,.027,20,'#507e88');
  for(let i=0;i<42;i++){const x=-13+i*.65,z=-2.05+.16*Math.sin(i*.7)+rnd(i)*.13;b(x,-.005,z,.67,.013,.48,id==='beach'?'#9f947a':'#748b83');b(x,.002,z-.31,.66,.009,.085,'#a8b4ad');}
  for(let i=0;i<35;i++){const x=(rnd(i,2)-.5)*24,z=-1.85+rnd(i,3)*.42;draw('rock',[x,.025,z],[.08+rnd(i)*.21,.055+rnd(i,4)*.14,.14+rnd(i,5)*.15],rock[i%4],rnd(i,6)*6);}
  if(id==='river')for(const s of [-1,1]){bench(s*2.4,-.8);rod([s*7,.92,-1.62],[0,.92,-1.62],.055,'#525e5b');for(let i=0;i<7;i++)rod([s*i,0,-1.62],[s*i,.92,-1.62],.045,'#525e5b');}
  else for(const s of [-1,1])for(let i=0;i<3;i++){const x=s*(3.8+i*2.4),z=-.5-i*.6,h=3.4+rnd(i,3);rod([x,0,z],[x+.25,h,z],.14,'#796247');for(let j=0;j<8;j++){let a=j*Math.PI/4;rod([x+.25,h,z],[x+.25+Math.cos(a)*1.0,h-.35,z+Math.sin(a)*1.0],.045,'#657744');w.ball([x+.25+Math.cos(a)*.72,h-.20,z+Math.sin(a)*.72],[.40,.14,.52],'#526b40',a);}}
 }else if(id==='bridge'){
  b(0,-.13,-8,5.4,.23,28,'#797f7e');
  for(const s of [-1,1]){b(s*2.5,.06,-8,.23,.18,28,'#b1b1a3');rod([s*2.36,1.03,5],[s*2.36,1.03,-21],.075,'#3e5057');rod([s*2.36,.44,5],[s*2.36,.44,-21],.045,'#64777c');
   for(let j=0;j<18;j++){let z=4-j*1.45;b(s*2.36,.48,z,.068,.96,.068,'#42575e');b(s*2.36,.045,z,.17,.07,.18,'#747e7c');}
   for(let j=0;j<2;j++){let z=-6-j*10;b(s*2.75,2.56,z,.50,5.12,.63,'#768b8e');b(s*2.75,5.12,z,.67,.19,.80,'#a2aaa3');for(let k=0;k<7;k++)rod([s*2.75,4.83,z],[s*2.37,.13,z+3.4-k*1.1],.026,'#a4b1b0');}
  }
  for(let j=0;j<2;j++)b(0,4.76,-6-j*10,6.12,.34,.48,'#75878b');
  for(let i=0;i<10;i++)b(0,-.006,3-i*2.4,4.75,.012,.038,'#555e5f');
  hills(false);
 }else if(id==='station'){
  // Rails stay static; the train is generated on the same timeline as the actors.
  b(-3.6,-.025,-6,2.05,.03,32,'#676761');
  for(const side of [-1,1])b(-3.6+side*.66,.035,-6,.08,.075,32,'#6d7476');
  for(let i=0;i<34;i++)b(-3.6,.005,9-i*.91,1.72,.035,.16,'#55534e');
  for(let i=0;i<6;i++){let z=1-i*3.1;for(const s of [-1,1]){b(s*2.12,1.81,z,.14,3.62,.14,'#536369');rod([s*2.12,3.3,z],[0,3.63,z],.08,'#778789');}b(0,3.65,z,4.9,.11,.15,'#697c7d');}
  b(0,3.76,-6.5,5.4,.12,16,'#7f8e8b');b(-1.94,.004,-6.2,.14,.018,17.5,'#c0ae64');
  for(let j=0;j<48;j++)b(-1.94,.016,1-j*.34,.13,.016,.045,'#e0c77c');
  for(let j=0;j<3;j++)bench(2.25,-2.2-j*3.3);
 }else{
  for(const side of [-1,1])for(let j=0;j<4;j++){
   let x=side*(4.0+j*.25),z=-3.5-j*3.7,h=4.4+rnd(j,side+1)*2.3;b(x,h/2,z,2.5,h,3.6,['#988b79','#7b817a','#afa18a','#8c8b81'][j]);
   const X=x-side*1.28;
   for(let floor=0;floor<2;floor++)for(let k=0;k<2;k++){let yy=1.42+floor*2.0,zz=z-.83+k*1.66;b(X,yy,zz,.075,1.36,.94,'#4c5554');b(X-side*.05,yy,zz,.022,1.23,.80,'#708f99');b(X-side*.067,yy,zz,.018,1.24,.042,'#c1b8a5');b(X-side*.09,yy-.70,zz,.18,.10,1.12,'#b9ad96');}
   b(X,h-.12,z,.18,.18,3.64,'#b2a594');
  }
  for(const s of [-1,1]){bench(s*2.2,-2.2);tree(s*3.1,-4.0,3.5,s+2);for(let i=0;i<3;i++){let z=-1.5-i*4;rod([s*2.62,0,z],[s*2.62,2.6,z],.075,'#465153');w.draw('box',[s*2.62,2.62,z],[.20,.14,.20],'#e4d2ac',0,null,1);}}
  for(let j=0;j<24;j++)b(0,-.008,3-j*.72,4.6,.012,.024,'#757a74');
 }
 return true;
}

// Bounded real-time set activity. All transforms derive from absolute time,
// and use existing pooled meshes and imported rigs rather than new assets.
const wrap=(x,n)=>((x%n)+n)%n;
export function ambientPlan(id,t,weather='clear',allowPeople=true,seed=0){
 t=Number.isFinite(t)?Math.max(0,t):0;
 const people=[],vehicles=[],grass=[];
 if(allowPeople&&['station','square','park','bridge'].includes(id)){
  for(let i=0;i<2;i++){
   const a=t*(.30+i*.025)+i*Math.PI+seed*.021,rx=id==='square'?1.22:.48,rz=2.0,xc=i===0?-.55:.55,zc=-6.4-i*.6;
   const x=xc+rx*Math.sin(a),z=zc+rz*Math.cos(a),yaw=Math.atan2(rx*Math.cos(a),-rz*Math.sin(a));
   people.push({x,z,yaw,variant:(seed+17+i*7)%32,distance:t*.65,pose:'walk',t:t+i*.39,p:.5,emotion:'neutral'});
  }
 }
 if(id==='station')vehicles.push({kind:'train',x:-3.6,z:-32+wrap(20+t*2.15,72)});
 if(id==='river'||id==='beach')vehicles.push({kind:'boat',x:-15+wrap(9+t*.68,32),z:id==='river'?-5.6:-7.1,yaw:Math.PI/2,roll:.055*Math.sin(t*1.8),y:.035*Math.sin(t*1.8)});
 if(['park','forest','mountain'].includes(id)){
  const power=weather==='storm'?1.0:weather==='wind'?.8:.35;
  for(let i=0;i<12;i++){const side=i%2?1:-1,x=side*(1.64+((i*37)%9)*.12),z=-.7-i*.47,h=.13+(i%4)*.045,bend=power*.10*Math.sin(t*2.2-z*.7+i*.43);grass.push({x,z,h,bend});}
 }
 return {people,vehicles,grass};
}
export function drawAmbient(w,plan){
 const b=(x,y,z,X,Y,Z,c)=>w.box([x,y,z],[X,Y,Z],c);
 for(const a of plan.vehicles){
  if(a.kind==='train'){
   const x=a.x,z=a.z;
   b(x,1.18,z,1.90,2.22,14.8,'#617985');b(x,2.34,z,1.98,.14,14.9,'#a7b1ae');b(x,.21,z,1.72,.26,14.5,'#39434b');
   for(let i=0;i<9;i++){let zz=z+6.4-i*1.55;b(x+.975,1.51,zz,.06,.75,1.12,'#273a45');b(x+1.018,1.51,zz,.025,.65,1.01,'#74939c');b(x+1.039,1.51,zz,.018,.64,.035,'#9aa9a6');}
   for(let i=0;i<4;i++){let zz=z+5.6-i*3.35;b(x+1.025,1.12,zz,.045,2.02,.51,'#a0a9a4');b(x+1.052,1.48,zz,.025,.61,.34,'#3c5763');}
   for(const side of [-1,1])for(const zz of [-5.2,5.2])w.draw('cylinder',[x+side*.76,.17,z+zz],[.38,.14,.38],'#30383b',0,[[0,1,0],[1,0,0],[0,0,-1]]);
  }else{
   const {x,z,y}=a;
   b(x,.14+y,z,1.65,.24,.55,'#584f42');b(x,.28+y,z,1.40,.09,.48,'#ac9873');
   b(x,.43+y,z,.46,.27,.43,'#d1c6ac');b(x+.24,.46+y,z,.025,.14,.30,'#66818a');
   w.rod([x-.3,.3+y,z],[x-.3,.88+y,z],.025,'#776957');
  }
 }
 for(const g of plan.grass)for(let j=0;j<3;j++)w.rod([g.x,0,g.z],[g.x+g.bend+(j-1)*.05,g.h,g.z+(j-1)*.035],.014,['#596f46','#65794a','#405b38'][j]);
}
