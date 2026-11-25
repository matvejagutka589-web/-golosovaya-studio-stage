// Procedural, metric-scale outdoor sets, deterministic and instanced by World.
// Actor corridor stays level. No external image generation or network calls.
export const outdoorSets=['mountain','forest','park','beach','river','bridge','station','square'];
export function buildOutdoor(w,id){
 if(!outdoorSets.includes(id))return false;
 const b=(x,y,z,X,Y,Z,c)=>w.box([x,y,z],[X,Y,Z],c);
 const rod=(a,b,d,c)=>w.rod(a,b,d,c);
 const draw=(type,p,s,c,yaw=0)=>w.draw(type,p,s,c,yaw);
 const rnd=(i,j=0)=>{const v=Math.sin((i+1)*91.731+(j+1)*38.119)*17359.136;return v-Math.floor(v);};
 const bark=['#594a36','#64523d','#4c4439'],leaf=['#405b38','#4d6941','#596f46','#65794a','#384f36'],rock=['#777a70','#8b887a','#686f69','#9c988b'];
 const tree=(x,z,h,i,pine=false)=>{
  let dx=(rnd(i,9)-.5)*.24,dz=(rnd(i,8)-.5)*.20;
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
  hills(id==='mountain');
  // The central walkable path is level, surrounded by uneven shoulders.
  if(id!=='mountain'){b(0,-.013,-6,2.85,.025,24,'#a09379');}
  for(let i=0;i<34;i++){let s=i%2?1:-1,x=s*(2.0+rnd(i,1)*7),z=-.4-rnd(i,2)*18;
   if(id==='mountain'&&i%3===0)tree(x,z,1.7+rnd(i,4)*2.1,i,true);
   else if(id==='forest'||(id==='park'&&i%3===0))tree(x,z,2.8+rnd(i,4)*2.4,i,id==='forest'&&i%3===0);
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
  b(-3.6,1.13,-7,1.9,2.26,15,'#617985');b(-3.6,2.32,-7,1.96,.15,15,'#a7b1ae');
  for(let i=0;i<9;i++){const z=-.6-i*1.55;b(-2.625,1.50,z,.07,.75,1.12,'#273a45');b(-2.58,1.50,z,.025,.65,1.01,'#74939c');b(-2.56,1.50,z,.018,.64,.035,'#9aa9a6');b(-2.59,.53,z,.045,.075,1.34,'#a8b0a6');}
  for(let i=0;i<4;i++){let z=-1.4-i*3.35;b(-2.58,1.12,z,.048,2.02,.51,'#a0a9a4');b(-2.55,1.48,z,.025,.61,.34,'#3c5763');}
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
