/* Motion Cinema V16. Subtle theatrical light/contrast in 2D Canvas.
 * Fully deterministic local gradients; no GPU, paid service, image generation or music.
 * Applied to a finished scene before captions and grain, preserving text legibility. */
(()=>{'use strict';
const W=432,H=768;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,Number(x)||0));
const MOODS={
 archive:{key:[286,186],warm:'#f6c68a',shadow:'#122e4a',rim:'#f5d3a5'},
 cafe:{key:[350,137],warm:'#ffd19b',shadow:'#212d48',rim:'#ffdba4'},
 home:{key:[310,157],warm:'#e7bb9d',shadow:'#202949',rim:'#deb59c'},
 office:{key:[95,144],warm:'#9ecde9',shadow:'#112d45',rim:'#81bce1'},
 workshop:{key:[88,215],warm:'#8dcfe4',shadow:'#152d46',rim:'#97bfd2'},
 alley:{key:[355,138],warm:'#d5b9a1',shadow:'#0c203f',rim:'#7ba4c1'},
 station:{key:[332,109],warm:'#f4d3a3',shadow:'#152e48',rim:'#f5d4a7'},
 park:{key:[309,115],warm:'#f4dbad',shadow:'#183a42',rim:'#d5e7b9'},
 basement:{key:[166,92],warm:'#c9b48f',shadow:'#27323d',rim:'#b6a990'},
 'server-room':{key:[102,110],warm:'#9bd3dc',shadow:'#173342',rim:'#91cad5'},
 laboratory:{key:[310,100],warm:'#d6e5dc',shadow:'#2c4750',rim:'#c8e2db'},
 school:{key:[60,190],warm:'#f0d7ae',shadow:'#364744',rim:'#f1e3c2'},
 gym:{key:[210,80],warm:'#e2ded2',shadow:'#354653',rim:'#d3e1e4'},
 warehouse:{key:[315,105],warm:'#e8c798',shadow:'#3b3935',rim:'#e5cfad'},
 factory:{key:[88,160],warm:'#e8c49b',shadow:'#293e46',rim:'#d6b99b'},
 bridge:{key:[315,140],warm:'#e3d6bf',shadow:'#354e61',rim:'#d0e3e6'},
 square:{key:[338,110],warm:'#f0d9b9',shadow:'#3e4a58',rim:'#ecdbc2'},
 forest:{key:[294,96],warm:'#e2d9a7',shadow:'#253e35',rim:'#c9dbad'},
 river:{key:[322,160],warm:'#f3cfa2',shadow:'#28495b',rim:'#c1d9dc'},
 beach:{key:[322,160],warm:'#f4d2a0',shadow:'#34596a',rim:'#e7e1bf'},
 mountain:{key:[322,160],warm:'#e3e0d5',shadow:'#324c65',rim:'#dce5ec'},
 theatre:{key:[216,100],warm:'#f8c58a',shadow:'#392838',rim:'#eab996'},
 library:{key:[290,145],warm:'#eacda6',shadow:'#433e3a',rim:'#e6d4b2'}
};
const presetNames=['off','cinema','noir','warm'];
function gradient(c,colors,x1=0,y1=0,x2=W,y2=H){
 const g=c.createLinearGradient(x1,y1,x2,y2);
 for(const [stop,color] of colors)g.addColorStop(stop,color);
 return g;
}
function halo(c,x,y,radius,color,strength){
 const g=c.createRadialGradient(x,y,2,x,y,radius);
 g.addColorStop(0,color);g.addColorStop(.15,color);g.addColorStop(1,'#00000000');
 c.globalAlpha=strength;c.fillStyle=g;c.fillRect(0,0,W,H);
}
// All compositing happens in logical 432×768 units regardless of output resolution.
function apply(c,t,details={},selected='cinema'){
 const mode=presetNames.includes(selected)?selected:'cinema';
 if(mode==='off')return {mode,applied:false};
 const location=details.location||'workshop';
 const baseMood=MOODS[location]||MOODS.workshop;
 const atmosphere=details.atmosphere||'clear';
 const weather={rain:{warm:'#a6c3d6',shadow:'#243e52',rim:'#a9c9db'},storm:{warm:'#a7b9cd',shadow:'#233347',rim:'#bed1e2'},fog:{warm:'#d4dcd3',shadow:'#586969',rim:'#e0e2d4'},sunset:{key:[390,190],warm:'#f5bd7f',shadow:'#4c495c',rim:'#efc89a'},moonlight:{key:[72,96],warm:'#a5c5ed',shadow:'#253c58',rim:'#bbd3f1'}};
 const mood={...baseMood,...weather[atmosphere]};
 const graphic=details.graphic===true;
 const sceneMode=details.mode||'portrait',emotion=details.emotion||'focus';
 const energy=sceneMode==='chase'||sceneMode==='reveal'?1.2:
  sceneMode==='letter'||sceneMode==='history'?.78:1;
 const dark=mode==='noir'?1.5:mode==='warm'?.72:1;
 const pulse=.94+.06*Math.sin(Number(t||0)*.72+location.length*.31);
 c.save();c.setTransform(c.canvas.width/W,0,0,c.canvas.height/H,0,0);
 // Filmic shadow lift on the left and upper corner. It remains intentionally
 // translucent so character skin, mouth and hand actions stay readable.
 c.globalCompositeOperation='multiply';c.globalAlpha=mode==='noir'?.47:graphic?.16:.30;
 c.fillStyle=gradient(c,[
  [0,mode==='noir'?'#36445a':mood.shadow],[.48,'#8b9aae'],[1,'#c0aeae']
 ],0,40,432,690);
 c.fillRect(0,0,W,H);
 c.globalCompositeOperation='screen';
 const [baseX,baseY]=mood.key;
 const x=baseX+Math.sin(t*.35+location.length)*9;
 const y=baseY+Math.sin(t*.23)*5;
 halo(c,x,y,284,mode==='noir'?'#c2cfdf35':mood.warm+'40',clamp(.80*energy*pulse/dark,0,.92));
 // Colored ambience from the opposite side (warm key / cool fill).
 halo(c,x>W/2?54:396,340,285,mode==='warm'?'#efad6530':'#5e9ecb35',
  mode==='noir'?.17:.32*energy);
 c.globalCompositeOperation='source-over';
 // Split-tone image: warm skin lights vs blue-teal shadows, mixed by position.
 c.globalAlpha=mode==='noir'?.18:mode==='warm'?.19:graphic?.075:.13;
 c.fillStyle=gradient(c,[
  [0,mode==='warm'?'#9c6b48':'#1a4757'],
  [.47,'#25253c00'],
  [1,mode==='noir'?'#253548':'#b8784d']
 ]);
 c.fillRect(0,0,W,H);
 // Make artistic presets meaningfully distinct while keeping all drawn details.
 // Saturation blend with a neutral grey field reduces color without a costly pixel loop.
 if(mode==='noir'){
  c.globalCompositeOperation='saturation';c.globalAlpha=.68;
  c.fillStyle='#888888';c.fillRect(0,0,W,H);
  c.globalCompositeOperation='multiply';c.globalAlpha=.12;
  c.fillStyle=gradient(c,[[0,'#6b859f'],[.57,'#b0c0cf'],[1,'#8199ad']]);
  c.fillRect(0,0,W,H);
  c.globalCompositeOperation='source-over';
 }else if(mode==='warm'){
  c.globalCompositeOperation='soft-light';c.globalAlpha=.32;
  c.fillStyle=gradient(c,[[0,'#f2af63'],[.48,'#c97d4e'],[1,'#ffc887']]);
  c.fillRect(0,0,W,H);
  c.globalCompositeOperation='source-over';
 }
 // Guided shafts in the background at a safe 4% alpha, not intense washout.
 if(details.enableBeams!==false&&mode!=='noir'){
  c.save();c.globalCompositeOperation='screen';c.globalAlpha=(mode==='warm'?.055:.040)*energy;
  c.fillStyle=mood.rim;
  c.beginPath();c.moveTo(x,y);
  c.lineTo(x+(x>W/2?-190:145),646);
  c.lineTo(x+(x>W/2?75:-60),646);
  c.closePath();c.fill();c.restore();
 }
 // Edge falloff keeps the frame directed toward the characters without hard
 // black letterbox bars (critical for vertical 9:16 video and captions).
 c.globalAlpha=mode==='noir'?.75:graphic?.34:.52;
 const vignette=c.createRadialGradient(216,349,164,216,362,520);
 vignette.addColorStop(0,'#00000000');
 vignette.addColorStop(.63,'#0b102300');
 vignette.addColorStop(1,mode==='noir'?'#080b14cc':'#050f24a0');
 c.fillStyle=vignette;c.fillRect(0,0,W,H);
 if(emotion==='surprise'||emotion==='angry'){
  // Brief, subtle contrast accent for reaction beats; does not flash the screen.
  c.globalAlpha=.018+Math.sin(t*2.0)**2*.011;
  c.fillStyle=emotion==='angry'?'#cf7449':'#9ab7ce';
  c.fillRect(0,0,W,H);
 }
 c.restore();
 return {mode,applied:true,location};
}
// A single full-frame raster pass; no pixel readback or network dependency.
// Different treatments use contrast, paper grain, ink hatch and luminance,
// not merely a new colour palette. Cached buffers prevent allocation per frame.
function artStyle(engine,style){
 if(!['graphic','archival','silhouette'].includes(style))return false;
 const c=engine.c,source=engine.canvas,w=source.width,h=source.height;
 let buffer=engine._artBuffer;
 if(!buffer||buffer.width!==w||buffer.height!==h){
  if(typeof OffscreenCanvas!=='undefined')buffer=new OffscreenCanvas(w,h);
  else if(typeof document!=='undefined')buffer=document.createElement('canvas');
  if(!buffer)return false;buffer.width=w;buffer.height=h;engine._artBuffer=buffer;
 }
 const bc=buffer.getContext('2d');bc.setTransform(1,0,0,1,0,0);bc.clearRect(0,0,w,h);bc.drawImage(source,0,0);
 c.save();c.setTransform(1,0,0,1,0,0);
 c.filter=style==='graphic'?'saturate(0.94) contrast(1.13)':style==='archival'?'grayscale(1) contrast(1.32) sepia(0.24)':'grayscale(1) contrast(1.9) brightness(0.88)';
 c.drawImage(buffer,0,0);c.filter='none';
 c.setTransform(w/W,0,0,h/H,0,0);
 if(style==='graphic'){
  // Screen-printed diagonal ink, faint enough to preserve faces and hands.
  // Local ink is painted by the rig; keep the full frame free of a striped filter.
  c.globalAlpha=.07;c.fillStyle='#d0b58b';c.globalCompositeOperation='soft-light';c.fillRect(0,0,W,H);
  c.globalCompositeOperation='source-over';
  c.globalAlpha=.09;c.strokeStyle='#17202a';c.lineWidth=.6;c.beginPath();
  for(let i=0;i<140;i++){const x=(i*139+11)%W,y=(i*83+37)%H;c.moveTo(x,y);c.lineTo(x+2,y+1);}c.stroke();
 }else if(style==='archival'){
  c.globalAlpha=.14;c.fillStyle='#ebd3a3';c.globalCompositeOperation='multiply';c.fillRect(0,0,W,H);
  c.globalCompositeOperation='source-over';c.globalAlpha=.12;c.strokeStyle='#6a5a48';c.lineWidth=.6;c.beginPath();
  for(let i=0;i<170;i++){const x=(i*137+21)%W,y=(i*79+11)%H;c.moveTo(x,y);c.lineTo(x+1+i%4,y+.6);}c.stroke();
 }else{
  c.globalAlpha=.15;c.fillStyle='#101728';c.globalCompositeOperation='multiply';c.fillRect(0,0,W,H);
 }
 c.restore();return true;
}
window.MotionCinema={version:17,apply,artStyle,MOODS,presets:presetNames};
})();