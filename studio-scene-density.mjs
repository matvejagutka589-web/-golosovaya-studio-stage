// Static staging layer. All dimensions are metres, with furniture normalized
// by its actual GLB bounds. Keep the central actor path clear.
export function sceneDressing(id){
 const models=[],shapes=[];
 const put=(name,p,size,yaw=0)=>models.push({name,p,size,yaw});
 const box=(p,size,color,yaw=0)=>shapes.push({type:'box',p,size,color,yaw});
 const round=(p,size,color,yaw=0)=>shapes.push({type:'sphere',p,size,color,yaw});
 const tube=(p,size,color,yaw=0)=>shapes.push({type:'cylinder',p,size,color,yaw});
 const paper=(x,y,z)=>{for(let n=0;n<3;n++)box([x+.012*n,y+.009*n,z],[.26,.008,.19],['#d7c6a2','#e0d2b7','#c5b594'][n],.07*n);};
 const books=(x,y,z)=>put('books',[x,y,z],.15,.13);
 const screen=(x,y,z)=>{put('computerscreen',[x,y,z],.37);put('computerkeyboard',[x,y,z+.25],[.37,.022,.14]);};
 const windowTrim=(x,z,col)=>{box([x,1.86,z],[.05,1.7,.09],col);box([x,1.86,z],[.95,.055,.09],col);box([x,1.03,z+.055],[1.12,.10,.27],col);};
 switch(id){
 case 'archive':case 'library':
  for(const side of [-1,1]){
   const x=side*1.65;put('bookcaseopen',[x,0,-4.7],[1.18,2.35,.47]);
   for(let row=0;row<4;row++){for(let k=0;k<6;k++)box([x-.44+k*.166,.29+row*.48+.12,-4.52],[.115+.012*(k%3),.24+.035*((k+row)%3),.23],['#704b38','#4b6257','#8b6344','#8d865f','#3f525f'][ (row*3+k)%5],(k%3-1)*.025);}
   put('desk',[side*2.22,0,-1.85],[1.0,.80,.62]);put('lampsquaretable',[side*2.22,.80,-2.03],.38);books(side*2.43,.80,-1.91);paper(side*1.94,.81,-1.60);
   put('sidetabledrawers',[side*3.00,0,-3.55],[.68,.91,.53]);put('cardboardboxclosed',[side*3.00,.91,-3.55],.31);
  }windowTrim(0,-5.24,'#69503c');break;
 case 'basement':
  for(const side of [-1,1]){
   put('trashcan',[side*1.94,0,-2.5],.60);put('cardboardboxclosed',[side*2.6,0,-3.6],.55,side*.14);
   box([side*1.54,.012,-1.1],[.61,.012,.38],'#44545a',side*.37);
   box([side*2.07,1.24,-4.9],[.40,.48,.11],'#343d41');for(let j=0;j<5;j++)box([side*2.07,1.08+j*.075,-4.83],[.33,.024,.03],'#8e9a95');
   put('lampwall',[side*1.55,2.31,-5.1],.32);
  }break;
 case 'alley':
  for(const side of [-1,1]){
   put('trashcan',[side*1.88,0,-2.1],.66);
   put('cardboardboxclosed',[side*2.25,0,-3.05],.32,side*.3);
   put('building-d',[side*5.4,0,-12.5],6.7,side*.14);
   for(let j=0;j<3;j++)round([side*(1.5+j*.3),.003,-.8-j*1.4],[.49+j*.14,.009,.84],'#394f56',side*.2);
   box([side*2.52,.13,-3.4],[.25,.26,4.5],'#7f8881');
  }break;
 case 'factory':case 'garage':case 'workshop':
  for(const side of [-1,1]){
   const x=side*2.05;put('sidetabledrawers',[x,0,-1.95],[.77,.92,.57]);put('cardboardboxopen',[x,.92,-1.95],.27);
   box([side*2.50,.83,-3.32],[.75,.10,.65],'#635242');
   for(let j=0;j<4;j++){box([side*2.50-.25+j*.15,.90,-3.32],[.105,.04,.26],'#52666b');}
   for(let j=0;j<4;j++)box([side*2.65,.013,-.7-j*.32],[.38,.014,.11],j%2?'#323839':'#a78d48',side*.30);
  }
  box([0,2.36,-5.30],[1.30,.24,.08],'#9a9b76');break;
 case 'laboratory':
  for(const side of [-1,1]){
   const x=side*1.70;put('desk',[x,0,-2.7],[.95,.83,.62]);put('kitchencabinetdrawer',[side*2.78,0,-3.4],[.66,.80,.59]);put('kitchenfridgesmall',[side*3.55,0,-4.65],1.1);
   for(let j=0;j<4;j++){const xx=x-.27+j*.18;tube([xx,.98,-2.74],[.074,.30,.074],['#6aaba9','#85a3c1','#a7b47f','#cbb79b'][j]);box([xx,1.145,-2.74],[.08,.027,.08],'#546a70');}
   put('glass',[x,.83,-2.43],.11);
   box([side*2.1,2.01,-5.26],[1.15,.70,.055],'#39565e');for(let j=0;j<4;j++)box([side*2.1-.12,2.21-j*.13,-5.22],[.65-j*.07,.025,.01],'#88c6c3');
  }break;
 case 'school':
  for(const side of [-1,1]){put('bookcaseopen',[side*2.65,0,-4.65],[.88,1.80,.38]);put('pottedplant',[side*2.5,0,-2.0],.75);put('sidetabledrawers',[side*1.75,0,-4.7],[.73,.82,.49]);books(side*1.75,.82,-4.7);paper(side*1.95,.83,-4.52);}
  box([0,2.92,-5.22],[.24,.24,.065],'#c9bea0');break;
 case 'server-room':
  for(const side of [-1,1]){const x=side*1.65;put('desk',[x,0,-2.8],[.95,.83,.60]);screen(x,.83,-2.89);put('computermouse',[x+.28,.83,-2.56],.032);put('sidetabledrawers',[side*2.50,0,-1.7],[.53,.67,.47]);}
  for(let j=0;j<6;j++)box([-.6+j*.24,2.02,-5.35],[.16,1.70,.06],j%2?'#2d414c':'#425c63');break;
 case 'office':
  for(const side of [-1,1]){put('loungedesignsofa',[side*2.75,0,-3.9],[1.6,.84,.69],side*.2);put('sidetabledrawers',[side*1.92,0,-2.7],[.65,.70,.52]);put('lamproundtable',[side*1.92,.70,-2.7],.32);paper(side*1.75,.71,-2.6);put('pottedplant',[side*2.0,0,-4.6],1.12);}
  put('rugrectangle',[0,-.018,-3.52],[2.3,.025,1.12]);break;
 case 'cafe':
  for(const side of [-1,1]){
   put('loungedesignsofa',[side*2.15,0,-3.8],[1.45,.76,.65],side*.18);
   put('tableround',[side*1.68,0,-2.36],[.72,.76,.72]);put('cup-coffee',[side*1.68-.15,.76,-2.36],.085);put('plate-dinner',[side*1.68+.13,.76,-2.31],[.18,.025,.18]);put('cake',[side*1.68+.13,.785,-2.31],.095);
   put('stoolbar',[side*.67,0,-4.30],.67);put('lampwall',[side*1.26,2.20,-5.15],.32);
   put('pottedplant',[side*2.8,0,-1.25],.98);
  }
  box([0,2.18,-5.23],[1.52,.83,.09],'#3b5147');
  for(let j=0;j<4;j++)box([0,2.45-j*.155,-5.17],[1.09-j*.11,.023,.012],'#d8ccaa');
  put('rugrectangle',[0,-.014,-2.98],[2.1,.025,1.7]);break;
 case 'station':
  for(const side of [-1,1]){put('bench',[side*1.92,0,-3.0],[1.17,.82,.54],side*.15);put('trashcan',[side*2.12,0,-1.25],.61);put('cardboardboxclosed',[side*2.13,0,-4.12],.35);box([side*2.00,1.88,-5.1],[.64,.43,.07],'#344e5d');}
  break;
 case 'square':
  for(const side of [-1,1]){put('building-h',[side*5.2,0,-11],6.2,side*.08);put('bench',[side*2.0,0,-2.15],[1.27,.78,.56]);put('tree-oak',[side*2.92,0,-4.0],3.05,side*.20);for(let j=0;j<4;j++)put('flower-yellowa',[side*(2.0+j*.22),0,-3.3],.24);}
  break;
 case 'bridge':
  for(const side of [-1,1])for(let j=0;j<3;j++){put('rock-largec',[side*(3.5+j*.6),-.03,-3-j*2.2],.80+j*.22);put('tree-oak',[side*(4.2+j*.72),-.03,-6-j*2.0],2.4+j*.4);}
  break;
 case 'mountain':case 'forest':case 'park':case 'river':
  for(let j=0;j<18;j++){const side=j%2?1:-1,x=side*(1.55+(j%5)*.42),z=-.6-j*.34;put(j%3===0?'stone-smalla':'grass-large',[x,0,z],.17+(j%4)*.055,j*.7);}
  for(let j=0;j<6;j++)put('flower-yellowa',[(j%2?1:-1)*(1.5+(j%3)*.28),0,-1.0-j*.4],.16,j*.6);
  break;
 case 'beach':
  for(const side of [-1,1]){put('tree-palmdetailedtall',[side*3.15,0,-5.0],3.25,side*.5);for(let j=0;j<5;j++)put(j%2?'grass-large':'stone-smalla',[side*(1.65+j*.27),0,-.8-j*.54],.18+(j%3)*.045,j);}
  break;
 }
 return {models,shapes};
}
