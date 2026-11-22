// FFmpeg-only camera choreography for licensed photos and locally made AI art.
// This is 2D motion of a STILL image, not generative video or moving people.
export const CAMERA_MODES=Object.freeze(['none','push','pan','cinematic']);
export function cameraFilter(mode,index,frames,{width=720,height=1280}={}){
 if(!CAMERA_MODES.includes(mode))throw Error('Неизвестный режим движения камеры');
 if(mode==='none')return '';
 if(!Number.isInteger(index)||index<0||index>1000)throw Error('Неверная сцена');
 if(!Number.isFinite(frames)||frames<2||frames>3600)throw Error('Неверная длина движения камеры');
 if(width!==720||height!==1280)throw Error('Размер кадра должен быть 720×1280');
 const N=Math.max(2,Math.ceil(frames)-1);
 const t='(on/'+N+')';
 let z,x,y;
 if(mode==='pan'){
  z='1.09';
  x=index%2===0?'(iw-iw/zoom)*'+t:'(iw-iw/zoom)*(1-'+t+')';
  y='(ih-ih/zoom)/2';
 }else if(mode==='push'){
  z=index%2===0?'min(zoom+0.0009,1.13)':'max(1.13-on*0.0009,1.0)';
  x='(iw-iw/zoom)/2';y='(ih-ih/zoom)/2';
 }else{
  // Six independent motions produce variety across a historical montage.
  // All zooms 1.00-1.14 and x/y coordinates remain inside safe boundaries.
  switch(index%6){
   case 0:z='(1.0+0.14*'+t+')';x='(iw-iw/zoom)/2';y='(ih-ih/zoom)*0.45';break;
   case 1:z='(1.14-0.11*'+t+')';x='(iw-iw/zoom)*(0.15+0.7*'+t+')';y='(ih-ih/zoom)/2';break;
   case 2:z='1.11';x='(iw-iw/zoom)*'+t;y='(ih-ih/zoom)*(0.65-0.2*'+t+')';break;
   case 3:z='1.14';x='(iw-iw/zoom)*(1-'+t+')';y='(ih-ih/zoom)*(0.35+0.3*'+t+')';break;
   case 4:z='(1.02+0.12*'+t+')';x='(iw-iw/zoom)*(0.3+0.4*'+t+')';y='(ih-ih/zoom)*(0.15+0.65*'+t+')';break;
   default:z='(1.14-0.08*'+t+')';x='(iw-iw/zoom)*(0.7-0.5*'+t+')';y='(ih-ih/zoom)*(0.8-0.5*'+t+')';
  }
 }
 return "zoompan=z='"+z+"':x='"+x+"':y='"+y+"':d=1:s="+width+"x"+height+":fps=30,";
}
