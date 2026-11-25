// Architectural staging in metres. Complete replacements of selected
// pilot sets, not overlays on existing toy-like geometry. Keep actor lane clear.
export const architecturalSets=['office','archive','library','basement','alley','cafe'];
export function buildArchitecture(w,id){
 if(!architecturalSets.includes(id))return false;
 const b=(x,y,z,X,Y,Z,c)=>w.box([x,y,z],[X,Y,Z],c);
 const rod=(a,b,d,c)=>w.rod(a,b,d,c);
 const cylinder=(x,y,z,X,Y,Z,c)=>w.draw('cylinder',[x,y,z],[X,Y,Z],c);
 const lamp=(x,y,z,X,Y,Z,c)=>w.draw('box',[x,y,z],[X,Y,Z],c,0,null,1);
 const wood='#70503b',trim='#4e3d31',paper='#d8c8aa',iron='#333b3e',plaster='#a9a69b';
 const historic=id==='archive'||id==='library',alley=id==='alley',cellar=id==='basement',cafe=id==='cafe';
 b(0,-.12,0,50,.2,50,alley?'#596364':cellar?'#545a59':historic?'#795d40':cafe?'#826044':'#8b7760');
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
  for(const s of [-1,1]){desk(s*2.05,-2.65,1.25);b(s*2.05,.40,-2.65,1.12,.69,.57,wood);for(let k=0;k<3;k++){b(s*2.05,.21+k*.22,-2.35,1.03,.18,.034,trim);b(s*2.05,.21+k*.22,-2.32,.20,.027,.04,'#b5a27a');}pendant(s*1.8,-2.1);}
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
