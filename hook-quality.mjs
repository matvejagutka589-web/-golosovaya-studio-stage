// Quality check for the first three DISTINCT storyboard visuals.
// Screenshots, generated stills and user-provided JPG/PNG are inspected locally.
// Does not request any AI, send image data away or alter original media.
import {spawn} from 'node:child_process';
const PIXELS=24*24*3;
const MAX_READ=8192;
function frameRgb(file,timeout=14000){
 return new Promise((resolve,reject)=>{
  const proc=spawn('ffmpeg',['-hide_banner','-nostdin','-loglevel','error',
    '-i',file,'-map','0:v:0','-frames:v','1','-vf','scale=24:24:flags=bilinear',
    '-pix_fmt','rgb24','-f','rawvideo','-'],{stdio:['ignore','pipe','pipe']});
  const bytes=[];let total=0,error='',finished=false;
  const done=(err,data)=>{
   if(finished)return;finished=true;clearTimeout(timer);
   if(err)reject(err);else resolve(data);
  };
  const timer=setTimeout(()=>{proc.kill('SIGKILL');done(Error('Frame extraction timed out'));},timeout);
  proc.stdout.on('data',chunk=>{
   total+=chunk.length;
   if(total<=MAX_READ)bytes.push(chunk);
   else proc.kill('SIGKILL');
  });
  proc.stderr.on('data',part=>error=(error+part.toString()).slice(-400));
  proc.on('error',e=>done(e));
  proc.on('close',code=>{
   if(code!==0)return done(Error('Could not inspect first frame: '+error.slice(-100)));
   const data=Buffer.concat(bytes);
   if(data.length!==PIXELS)return done(Error('First frame has invalid pixel data'));
   done(null,data);
  });
 });
}
export function rgbFrameDifference(first,second){
 if(!Buffer.isBuffer(first)||!Buffer.isBuffer(second)||first.length!==PIXELS||second.length!==PIXELS)
  throw Error('Unexpected RGB frame dimensions');
 let distance=0;
 for(let i=0;i<PIXELS;i++)distance+=Math.abs(first[i]-second[i]);
 return Number((distance/PIXELS).toFixed(3));
}
export async function checkOpeningVisuals(files,{threshold=5.5}={}){
 if(!Array.isArray(files)||files.length<3)
  return {status:'SKIP',reason:'Less than three frames'};
 if(!Number.isFinite(threshold)||threshold<1||threshold>30)throw Error('Invalid similarity threshold');
 const pictures=files.slice(0,3);
 if(pictures.some(x=>!x||typeof x.path!=='string'))return {status:'SKIP',reason:'Missing frames'};
 try{
  const frames=await Promise.all(pictures.map(x=>frameRgb(x.path)));
  const distances=[rgbFrameDifference(frames[0],frames[1]),
    rgbFrameDifference(frames[1],frames[2])];
  const nearIdentical=distances.map((x,i)=>x<threshold?i+1:null).filter(x=>x!==null);
  return {status:nearIdentical.length?'WARN':'PASS',distances,nearIdentical,
    detail:nearIdentical.length
      ?'Первые планы '+nearIdentical.map(i=>i+' и '+(i+1)).join(', ')+' почти не различаются'
      :'Первые три плана визуально различаются'};
 }catch(error){
  return {status:'SKIP',reason:'Cannot inspect first frames: '+String(error?.message||error).slice(0,100)};
 }
}
