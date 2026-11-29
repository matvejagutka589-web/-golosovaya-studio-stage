// Architectural staging in metres. Complete replacements of selected
// pilot sets, not overlays on existing toy-like geometry. Keep actor lane clear.
export const architecturalSets=['office','archive','library','basement','alley','cafe','laboratory','server-room','school','factory','garage','workshop','warehouse'];
export const periodSets=['palace','castle','museum','court','hospital','home','bunker','train','theatre'];
export function buildArchitecture(w,id,era='default'){
 if(periodSets.includes(id))return buildPeriodSet(w,id,era);
 if(!architecturalSets.includes(id))return false;
 if(era!=='default'&&['office','archive','library','cafe','school','factory'].includes(id))return buildPeriodSet(w,id,era);
 const b=(x,y,z,X,Y,Z,c)=>w.box([x,y,z],[X,Y,Z],c);
 const rod=(a,b,d,c)=>w.rod(a,b,d,c);
 const cylinder=(x,y,z,X,Y,Z,c)=>w.draw('cylinder',[x,y,z],[X,Y,Z],c);
 const lamp=(x,y,z,X,Y,Z,c)=>w.draw('box',[x,y,z],[X,Y,Z],c,0,null,1);
 const wood='#70503b',trim='#4e3d31',paper='#d8c8aa',iron='#333b3e',plaster='#a9a69b';
 const historic=id==='archive'||id==='library',alley=id==='alley',cellar=id==='basement',cafe=id==='cafe',technical=['laboratory','server-room','school','factory','garage','workshop','warehouse'].includes(id);
 b(0,-.12,0,50,.2,50,alley?'#596364':cellar?'#545a59':historic?'#795d40':cafe?'#826044':technical?'#737b79':'#8b7760');
 function wall(col){b(0,1.85,-5.5,11.6,3.7,.18,col);for(const side of [-1,1])b(side*5.6,1.85,-2, .18,3.7,7,col);}
 function molding(z=-5.32){b(0,.09,z,11.1,.18,.12,trim);b(0,3.55,z,11.1,.15,.14,trim);for(const side of [-1,1])b(side*5.48,.09,-2,.12,.18,7,trim);}
 function window(x,y,z,width,height,frame=iron){
  b(x,y,z,width+.15,height+.16,.09,frame);
  b(x,y,z+.052,width,height,.025,'#344b58');
  for(let i=0;i<3;i++){let xx=x-width*.33+i*width*.33;
   b(xx,y,z+.072,width*.30,height-.10,.018,i%2?'#8bafb6':'#7799a8');
   b(xx-width*.09,y+.10,z+.085,width*.028,height*.74,.008,'#b6c9ca');
  }
  for(let i=0;i<4;i++)b(x-width*.5+i*width/3,y,z+.10,.038,height+.03,.07,frame);
  for(const yy of [y-height*.5,y,y+height*.5])b(x,yy,z+.10,width+.055,.042,.07,frame);
  b(x,y-height*.5-.075,z+.18,width+.23,.085,.32,frame);
 }
 function desk(x,z,wide=1.35){
  b(x,.76,z,wide,.07,.64,wood);for(const s of [-1,1])for(const t of [-1,1])b(x+s*(wide*.5-.09),.36,z+t*.25,.065,.72,.065,iron);
  b(x,.53,z-.21,wide-.10,.25,.065,trim);
  b(x-.12,.82,z-.16,.42,.035,.29,'#242f35');b(x-.12,1.09,z-.22,.43,.39,.055,iron);b(x-.12,1.10,z-.181,.39,.34,.015,'#536f7e');
  for(let k=0;k<4;k++)b(x+.36,.81+k*.011,z+.12,.23,.009,.17,paper);
 }
 function cabinet(x,z,width,height,books=true){
  b(x,height*.5,z,width,height,.12,trim);for(const s of [-1,1])b(x+s*(width*.5-.035),height*.5,z+.19,.07,height,.40,wood);
  for(let row=0;row<5;row++){let y=.16+row*(height-.22)/5;b(x,y,z+.19,width,.055,.43,wood);if(row===4||!books)continue;
   let k=0;for(let xx=x-width*.43;xx<x+width*.40;){const bw=.09+.032*((k+row*2)%4),bh=.23+.045*((k*7+row)%4),color=['#543b31','#3e5148','#777254','#4d5460','#92724c','#73634d'][(k+row*3)%6];b(xx+bw*.5,y+.03+bh*.5,z+.21,bw-.012,bh,.22,color);b(xx+bw*.5,y+.085,z+.325,bw*.63,.012,.006,'#b5a47b');xx+=bw;k++;}
  }
  b(x,height-.035,z+.19,width+.08,.07,.46,wood);
 }
 function pendant(x,z,y=2.8){
  rod([x,3.7,z],[x,y+.18,z],.026,iron);
  cylinder(x,y+.06,z,.35,.18,.35,iron);lamp(x,y-.04,z,.21,.035,.21,'#e6cf9e');
 }
 if(historic){
  wall('#8e806b');molding();
  for(const x of [-3.7,-1.72,1.72,3.7])cabinet(x,-5.05,1.72,2.76);
  window(0,2.15,-5.36,1.24,1.88,trim);
  for(const s of [-1,1]){b(s*2.05,.76,-2.65,1.25,.07,.64,wood);for(let k=0;k<3;k++)b(s*2.05-.19,.81+k*.011,-2.62,.38,.009,.25,paper);b(s*2.05+.35,.86,-2.8,.23,.15,.16,trim);b(s*2.05,.40,-2.65,1.12,.69,.57,wood);for(let k=0;k<3;k++){b(s*2.05,.21+k*.22,-2.35,1.03,.18,.034,trim);b(s*2.05,.21+k*.22,-2.32,.20,.027,.04,'#b5a27a');}pendant(s*1.8,-2.1);}
 }else if(cellar){
  wall('#67645c');molding();b(0,1.23,-5.35,1.26,2.46,.10,'#292f31');b(0,1.21,-5.27,1.09,2.31,.07,'#4b4e47');b(.42,1.08,-5.20,.12,.045,.055,'#af9771');
  for(let s of [-1,1]){for(let j=0;j<3;j++){let x=s*(1.9+j*.42);rod([x,.12,-5.15],[x,3.08,-5.15],.09,iron);for(let k=0;k<4;k++)b(x,.55+k*.68,-5.15,.14,.07,.15,'#7e8178');}rod([s*1.9,3.07,-5.15],[0,3.07,-5.15],.11,iron);b(s*2.15,.37,-3.8,.90,.74,.65,wood);for(let k=0;k<4;k++)b(s*2.15,.15+k*.17,-3.46,.85,.025,.03,trim);pendant(s*2.4,-3.1,2.65);}
 }else if(alley){
  for(const side of [-1,1])for(let j=0;j<3;j++){
   const x=side*(3.05+j*.16),z=-2.7-j*4.1;let X=x-side*.14;
   b(x,2.5+j*.2,z,.26,5+j*.4,4.1,j%2?'#676967':'#80796c');
   for(let floor=0;floor<2;floor++)for(let k=0;k<2;k++){const zz=z-.92+k*1.84,yy=1.3+floor*2.25;b(X,yy,zz,.055,1.40,1.02,iron);b(X-side*.035,yy,zz,.025,1.24,.84,'#394a52');b(X-side*.05,yy,zz,.035,1.25,.045,'#90928a');b(X-side*.05,yy,zz,.035,.045,.85,'#90928a');b(X-side*.09,yy-.71,zz,.19,.10,1.16,'#b0a79a');}
   b(X,.10,z,.22,.20,4.08,'#656762');b(X,2.51,z,.14,.10,4.1,'#b3aaa0');
   rod([X-side*.09,.2,z-1.8],[X-side*.09,4.8,z-1.8],.07,iron);
  }
  b(0,1.9,-15.5,8,3.8,.20,'#626764');for(const side of [-1,1]){b(side*2.62,.07,-5,.58,.14,16,'#858680');b(side*2.33,.09,-5,.12,.18,16,'#9d9e95');}
 }else if(technical){
  wall(id==='school'?'#b1aa96':id==='laboratory'?'#b0bcb7':id==='server-room'?'#54636a':'#858782');molding();
  // Equipment and storage are behind or beside the central performance lane.
  const bench=(x,z,width=1.45)=>{b(x,.86,z,width,.075,.68,'#777f7c');for(const s of [-1,1])for(const t of [-1,1])b(x+s*(width/2-.08),.40,z+t*.25,.075,.80,.075,iron);b(x,.22,z,width-.16,.065,.51,'#5c6665');};
  const strip=(x,z)=>{b(x,3.52,z,1.45,.12,.26,iron);lamp(x,3.44,z,1.34,.04,.19,'#e4e5d7');};
  const panel=(x,y,z,width,height)=>{b(x,y,z,width,height,.09,iron);b(x,y,z+.052,width-.12,height-.11,.025,'#526c72');};
  for(const z of [-1.2,-3.1,-4.5])for(const side of [-1,1])strip(side*1.65,z);
  if(id==='laboratory'){
   for(const side of [-1,1]){
    const x=side*2.12,z=-3.15;bench(x,z,1.65);b(x,.43,z,1.48,.66,.56,'#a1b0ac');
    for(let j=0;j<3;j++){b(x-.48+j*.48,.48,z+.31,.44,.54,.035,'#c1c8bc');b(x-.48+j*.48,.64,z+.34,.17,.022,.025,iron);}
    for(let j=0;j<6;j++){let xx=x-.62+j*.24;const h=.16+.035*(j%4);cylinder(xx,.9+h/2,z-.12,.092,h,.092,['#89b1a8','#b7bc99','#849eaf'][j%3]);cylinder(xx,.91+h,z-.12,.10,.028,.10,iron);}
    b(x+.36,.98,z+.13,.32,.17,.25,iron);b(x+.36,1.10,z+.13,.13,.08,.13,'#c5cebc');
    panel(x,2.10,-5.32,1.65,1.12);for(let k=0;k<4;k++)b(x,1.78+k*.19,-5.25,1.34,.026,.018,'#a1bcc0');
   }
   window(0,2.15,-5.34,1.55,1.50,iron);
  }else if(id==='server-room'){
   for(const side of [-1,1])for(let j=0;j<3;j++){
    const x=side*(1.73+j*.92),z=-4.5-j*.07;b(x,1.29,z,.79,2.58,.77,iron);
    for(const dx of [-.35,.35])b(x+dx,1.30,z+.42,.045,2.54,.07,'#7b898a');
    for(let k=0;k<12;k++){let y=.20+k*.178;b(x,y,z+.415,.65,.145,.06,'#46525a');for(let n=0;n<3;n++)b(x-.21+n*.12,y,z+.454,.075,.022,.012,'#222e35');lamp(x+.27,y,z+.46,.027,.018,.016,(j+k)%3?'#91b6a0':'#e0be78');}
    rod([x-.21,2.55,z],[x-.21,3.13,z],.055,'#657878');
   }
   bench(2.15,-2.1,1.24);panel(2.15,1.13,-2.28,.52,.35);
  }else if(id==='school'){
   b(0,2.08,-5.32,4.3,1.65,.13,wood);b(0,2.08,-5.22,4.12,1.47,.045,'#36574d');b(0,1.30,-5.13,4.27,.055,.20,wood);
   // Chalk diagrams, no fake legible writing.
   for(let k=0;k<5;k++)b(-.93,2.58-k*.19,-5.19,1.31-(k%3)*.21,.012,.014,'#c4cbbb');
   for(let k=0;k<3;k++)b(.90+k*.25,1.76+k*.13,-5.19,.16,.19+k*.12,.012,'#a0b3a7');
   for(const side of [-1,1]){window(side*3.52,2.12,-5.32,1.5,1.62,wood);for(let j=0;j<2;j++){const x=side*2.2,z=-3.2-j*.88;b(x,.75,z,.94,.055,.48,wood);for(const dx of [-.38,.38])for(const dz of [-.17,.17])b(x+dx,.35,z+dz,.052,.70,.052,iron);b(x,.43,z+.44,.40,.06,.37,wood);b(x,.67,z+.60,.42,.38,.065,wood);}}
  }else if(id==='warehouse'){
   for(const side of [-1,1])for(let j=0;j<3;j++){
    const x=side*(1.95+j*1.02),z=-4.45;for(const dx of [-.42,.42])for(const dz of [-.31,.31])b(x+dx,1.43,z+dz,.06,2.86,.06,iron);
    for(let k=0;k<4;k++){let y=.22+k*.65;b(x,y,z,.94,.065,.70,'#64716b');for(let n=0;n<2;n++){const xx=x-.23+n*.46,h=.28+.06*((n+j+k)%3);b(xx,y+.04+h/2,z,.40,h,.52,'#937b58');b(xx,y+.045+h,z,.08,.012,.50,'#c4b18a');b(xx,y+.14,z+.267,.16,.07,.009,paper);}}
   }
   for(const s of [-1,1])b(s*2.1,.08,-2.2,.8,.16,.7,wood);
  }else{
   // Machine-shop silhouettes, workbench hardware, and conduit.
   for(const side of [-1,1])for(let j=0;j<2;j++){
    const x=side*(2.02+j*1.10),z=-3.5-j*.75;bench(x,z,1.06);b(x,.44,z,.94,.67,.56,'#596966');
    for(let k=0;k<3;k++){b(x,.23+k*.19,z+.30,.82,.15,.045,'#7e8981');b(x,.23+k*.19,z+.33,.23,.027,.027,iron);}
    if(id==='factory'){b(x,1.26,z,.90,.75,.55,'#6e8280');cylinder(x,1.72,z,.44,.21,.44,iron);b(x,1.36,z+.31,.53,.36,.06,'#29383b');lamp(x+.34,1.59,z+.34,.055,.05,.025,'#a4b8a0');}
    else {b(x,1.52,z-.32,.97,.86,.07,'#6a7776');for(let k=0;k<5;k++){const xx=x-.35+k*.175;rod([xx,1.24,z-.27],[xx,1.68-(k%2)*.12,z-.27],.028,iron);b(xx,1.64-(k%2)*.12,z-.245,.09,.07,.04,'#b5bab0');}b(x+.29,1.01,z+.06,.23,.24,.21,iron);}
   }
   for(const side of [-1,1]){rod([side*2.0,.35,-5.16],[side*2.0,3.25,-5.16],.10,iron);rod([side*2.0,3.25,-5.16],[0,3.25,-5.16],.10,iron);window(side*3.55,2.15,-5.32,1.4,1.55,iron);}
  }
 }else{
  wall(cafe?'#8c7b69':plaster);molding();
  for(const x of [-3.6,0,3.6])window(x,2.10,-5.34,cafe?1.70:2.4,1.85,cafe?trim:iron);
  if(cafe){b(0,.55,-4.65,2.6,1.10,.68,wood);b(0,1.13,-4.65,2.72,.08,.76,'#aaa08c');for(let k=0;k<7;k++)b(-1.14+k*.38,.55,-4.27,.025,1.0,.028,trim);}
  for(const side of [-1,1]){const x=side*2.06,z=-2.45;
   if(cafe){cylinder(x,.36,z,.14,.72,.14,iron);cylinder(x,.74,z,.83,.075,.83,wood);cylinder(x-.16,.83,z,.08,.12,.08,paper);b(side*2.6,.42,-3.85,1.4,.21,.68,'#675d51');b(side*2.6,.82,-4.12,1.4,.70,.16,'#675d51');}
   else {desk(x,z,1.45);b(side*3.25,.45,-4.2,1.16,.90,.48,'#616461');for(let k=0;k<3;k++){b(side*3.25,.20+k*.28,-3.94,1.08,.24,.025,'#747975');b(side*3.25,.20+k*.28,-3.91,.19,.024,.03,iron);}}
   pendant(x,-2.6,2.75);
  }
 }
 return true;
}

// Stylized period-inspired interiors, not exact reconstructions of named buildings.
// The central action corridor stays clear; furniture lives on the sides.
export function buildPeriodSet(w,id,era='default'){
 const old=era==='historic'||id==='castle'||id==='palace',soviet=era==='soviet',stone=old?'#9b8c73':soviet?'#a4a28a':'#aab0ad',wood=old?'#604332':soviet?'#876b4f':'#6c6256',metal=old?'#74614a':'#4d5c60',gold='#b39a68',paper='#ddd2b9';
 const b=(x,y,z,X,Y,Z,c)=>w.box([x,y,z],[X,Y,Z],c);
 const rod=(a,b,d,c)=>w.rod(a,b,d,c),cyl=(x,y,z,X,Y,Z,c)=>w.draw('cylinder',[x,y,z],[X,Y,Z],c),lamp=(x,y,z,X,Y,Z,c)=>w.draw('box',[x,y,z],[X,Y,Z],c,0,null,1);
 const wall=id==='bunker'?'#626b64':id==='hospital'?'#c1cec8':id==='castle'?'#807b70':stone;
 b(0,-.12,0,50,.2,50,old?'#84745b':soviet?'#8e806b':'#818b86');
 b(0,1.85,-5.5,11.6,3.7,.18,wall);
 for(const side of [-1,1]){b(side*5.6,1.85,-2,.18,3.7,7,wall);b(side*5.48,.12,-2,.12,.24,7,wood);}
 b(0,.12,-5.34,11.1,.24,.12,wood);
 const column=(x,z)=>{b(x,.13,z,.53,.26,.51,stone);cyl(x,1.77,z,.32,3.06,.32,stone);b(x,3.40,z,.51,.24,.51,stone);};
 const arch=(x,z,y=1.42,rad=.68)=>{b(x-rad,y*.5,z,.12,y,.14,wood);b(x+rad,y*.5,z,.12,y,.14,wood);for(let i=0;i<12;i++){const a=i*Math.PI/12,d=(i+1)*Math.PI/12;rod([x+rad*Math.cos(a),y+rad*Math.sin(a),z],[x+rad*Math.cos(d),y+rad*Math.sin(d),z],.12,wood);}};
 const window=(x,z=-5.27)=>{b(x,2.18,z,1.48,1.82,.09,wood);b(x,2.18,z+.06,1.28,1.62,.025,'#809da6');for(let i=-1;i<=1;i++)b(x+i*.42,2.18,z+.09,.04,1.64,.04,wood);b(x,2.18,z+.09,1.3,.045,.04,wood);if(old)arch(x,z+.10,2.55,.66);};
 const table=(x,z,width=1.4)=>{b(x,.78,z,width,.085,.66,wood);for(const a of [-1,1])for(const d of [-1,1])b(x+a*(width/2-.10),.38,z+d*.24,.075,.76,.075,wood);};
 const cabinet=(x,z)=>{b(x,1.26,z,1.26,2.52,.48,wood);for(let row=0;row<4;row++){b(x,.38+row*.53,z+.25,1.13,.45,.035,old?'#755b42':'#a29479');b(x,.38+row*.53,z+.28,.17,.04,.045,metal);}};
 const bench=(x,z)=>{b(x,.46,z,1.35,.13,.48,wood);b(x,.80,z-.20,1.35,.56,.10,wood);for(const s of [-1,1])b(x+s*.48,.19,z,.10,.38,.35,metal);};
 const frame=(x,y,z,c)=>{b(x,y,z,.78,.95,.075,wood);b(x,y,z+.045,.66,.82,.028,c);b(x,y,z+.065,.46,.60,.012,paper);};
 for(const s of [-1,1]){
  if(id==='palace'||id==='castle'||id==='court'||id==='museum'){column(s*2.75,-4.65);column(s*4.6,-4.65);arch(s*1.32,-5.24,1.9,.75);}
  else if(id!=='bunker'&&id!=='train'&&id!=='theatre')window(s*3.2);
  if(old||soviet){rod([s*1.85,3.64,-2.7],[s*1.85,2.91,-2.7],.04,metal);cyl(s*1.85,2.87,-2.7,.45,.14,.45,metal);lamp(s*1.85,2.78,-2.7,.29,.04,.29,'#ead5a1');}
  else {lamp(s*1.9,3.42,-2.7,1.4,.055,.18,'#e4e8df');}
 }
 if(['palace','castle','court'].includes(id)){
  b(0,.13,-4.35,3.1,.26,1.18,stone);b(0,.48,-4.35,2.5,.67,.74,wood);b(0,.84,-4.35,2.65,.09,.82,wood);b(0,1.20,-4.7,.7,.77,.14,wood);
  for(const s of [-1,1]){bench(s*2.25,-3.1);b(s*4.1,1.7,-5.21,.65,2.36,.13,id==='castle'?'#6d5946':'#774a4b');}
  if(id==='palace')b(0,.004,-2.2,1.8,.018,5.8,'#794e47');
 }else if(id==='museum'){
  for(const s of [-1,1]){b(s*2.18,.43,-3.25,.64,.86,.64,stone);cyl(s*2.18,.96,-3.25,.35,.20,.35,gold);w.ball([s*2.18,1.20,-3.25],[.30,.37,.30],stone);frame(s*3.4,2.1,-5.23,'#867b64');}
 }else if(id==='hospital'){
  for(const s of [-1,1]){const x=s*2.25,z=-3.45;b(x,.55,z,1.0,.18,1.85,'#c5d1cb');b(x,.70,z-.55,.80,.12,.40,'#e3e5dc');for(const a of [-1,1])b(x+a*.49,.39,z,.05,.64,1.8,metal);b(x,.98,z-.94,1.0,.73,.07,metal);b(x+.67,.94,z-.45,.33,.08,.38,stone);rod([x+.65,.1,z-.45],[x+.65,2.1,z-.45],.04,metal);b(x+.65,1.8,z-.45,.13,.23,.08,'#d5dfd7');}
 }else if(id==='bunker'){
  b(0,1.20,-5.26,1.45,2.40,.11,'#394541');for(const s of [-1,1]){rod([s*3.4,.12,-5.15],[s*3.4,3.18,-5.15],.13,metal);rod([s*3.4,3.18,-5.15],[0,3.18,-5.15],.13,metal);table(s*2.2,-3.6);b(s*2.2,.96,-3.6,.55,.32,.30,'#38454a');lamp(s*2.4,1.02,-3.42,.065,.045,.024,'#d6ab70');}
 }else if(id==='train'){
  for(const s of [-1,1]){for(let j=0;j<3;j++){const z=-1.8-j*1.22;b(s*2.2,1.65,z,.12,3.1,1.17,stone);b(s*2.12,1.94,z,.025,.83,.80,'#819fa8');b(s*1.7,.48,z,.78,.17,.82,'#6c776d');b(s*1.7,.87,z-.38,.78,.72,.12,'#6c776d');rod([s*1.22,.13,z],[s*1.22,2.8,z],.05,metal);}}
 }else if(id==='theatre'){
  b(0,.26,-4.3,5.6,.52,1.8,wood);for(const s of [-1,1]){for(let i=0;i<8;i++)b(s*(2.1+i*.18),1.93,-5.24,.21,3.62,.16,i%2?'#76464c':'#92585c');for(let j=0;j<3;j++)bench(s*2.1,-1.6-j*1.12);}
 }else{
  for(const s of [-1,1]){table(s*2.2,-3.35);cabinet(s*3.35,-4.94);if(id==='home'||id==='cafe')bench(s*2.4,-2.2);
   if(id==='office'||id==='archive'||id==='library'||id==='school'){for(let i=0;i<4;i++)b(s*2.2,.83+i*.018,-3.35,.30,.014,.22,paper);if(soviet){b(s*2.2+.33,.96,-3.44,.34,.26,.24,metal);b(s*2.2+.33,1.09,-3.35,.29,.035,.12,paper);}else if(!old){b(s*2.2,1.11,-3.55,.47,.38,.065,metal);}}
   if(id==='factory'){b(s*2.2,1.15,-3.3,.88,.73,.55,metal);cyl(s*2.2,1.65,-3.3,.35,.27,.35,metal);}
  }
  if(id==='school'){b(0,2.02,-5.26,3.2,1.42,.10,wood);b(0,2.02,-5.19,3.04,1.25,.025,'#415b50');}
  if(id==='home')frame(0,2.0,-5.23,'#8b9179');
 }
 return true;
}

// Small metric detail layer for sets with spare peripheral space. Keep
// all new solid geometry outside the central performance corridor.
export function architecturalDetails(id,era='default'){
 const pieces=[],old=era==='historic'||['palace','castle'].includes(id),soviet=era==='soviet';
 const add=(p,size,color,shape='box',yaw=0)=>pieces.push({p,size,color,shape,yaw});
 const wood=old?'#655043':soviet?'#756750':'#77736a',metal='#515957',stone=old?'#b0a18b':'#9da49e';
 if(['office','archive','library','school','cafe','museum','court','palace','castle','hospital','home','theatre'].includes(id)){
  for(const side of [-1,1]){
   // Deep window reveals and stepped wall trim stay at the side walls.
   const x=side*5.40;
   for(const z of [-.9,-3.35]){
    add([x,1.84,z],[.10,2.12,1.34],wood);
    add([x-side*.065,1.89,z],[.045,1.88,1.10],old?'#849696':'#819da6');
    for(const k of [-1,0,1])add([x-side*.10,1.89,z+k*.36],[.045,1.90,.035],wood);
    add([x-side*.14,.88,z],[.23,.08,1.49],stone);
    add([x-side*.10,2.91,z],[.18,.10,1.50],wood);
   }
   for(const y of [.22,3.35,3.52])add([side*5.43,y,-2.2],[.12,.06,6.1],wood);
  }
 }
 if(['factory','garage','workshop','warehouse','basement','bunker','laboratory','server-room'].includes(id)){
  for(const side of [-1,1]){
   for(let i=0;i<3;i++){const z=-1.2-i*1.45,x=side*5.31;add([x,1.52,z],[.11,2.72,.12],metal);for(const y of [.51,1.45,2.53])add([x,y,z],[.17,.08,.19],stone);}
   add([side*5.28,3.03,-2.7],[.14,.14,5.4],metal);
   for(const z of [-1.5,-3.9]){add([side*5.23,1.34,z],[.16,.46,.34],'#656d68');add([side*5.13,1.46,z],[.025,.14,.22],'#89998d');}
  }
 }
 if(['alley','square','station','bridge'].includes(id)){
  for(const side of [-1,1])for(let i=0;i<4;i++){const z=-3.2-i*2.7,x=side*(id==='alley'?2.65:id==='bridge'?2.65:3.1);add([x,.13,z],[.25,.26,.25],stone);add([x,.31,z],[.13,.35,.13],metal,'cylinder');add([x,.51,z],[.18,.07,.18],stone,'cylinder');}
 }
 return pieces;
}
export function drawArchitecturalDetails(w,id,era){
 const details=architecturalDetails(id,era);for(const o of details)w.draw(o.shape,o.p,o.size,o.color,o.yaw);return details.length;
}
