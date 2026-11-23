// Inspect ACTUAL decoded Wan image-to-video frames. An H.264 MP4 is not
// necessarily animation: a model can return a frozen first frame, strobing,
// or arbitrary scene changes. We measure 6 genuine frames per second after
// decoding. This is a conservative technical heuristic, not a beauty judge.
import {spawn} from 'node:child_process';

const WIDTH=96,HEIGHT=170,PIXELS=WIDTH*HEIGHT,SAMPLE_FPS=6,MAX_FRAMES=54;
const quantile=(arr,p)=>{
 const s=[...arr].sort((a,b)=>a-b);
 return s.length?s[Math.min(s.length-1,Math.floor(p*(s.length-1)))]:0;
};
const r=n=>Number(n.toFixed(3));
function summary(frames){
 if(!Array.isArray(frames)||frames.length<10||frames.length>MAX_FRAMES||
  frames.some(f=>!Buffer.isBuffer(f)||f.length!==PIXELS))
  throw Error('Need 10–54 complete decoded frames for motion QA');
 const changes=[],fractions=[],brightness=[];
 for(let i=0;i<frames.length;i++){
  let totalLight=0;
  const b=frames[i],p=frames[i-1];
  let motion=0,active=0;
  for(let j=0;j<PIXELS;j++){
   const v=b[j];totalLight+=v;
   if(p){const d=Math.abs(v-p[j]);motion+=d;if(d>=13)active++;}
  }
  brightness.push(totalLight/PIXELS);
  if(p){changes.push(motion/PIXELS);fractions.push(active/PIXELS);}
 }
 const max=quantile(changes,1),p90=quantile(changes,.9);
 const fractionalP90=quantile(fractions,.9);
 const tail=changes.slice(-Math.min(6,changes.length));
 const tailFrozen=tail.length>=5&&tail.every(x=>x<.40);
 let flashes=0;
 for(let i=1;i<brightness.length;i++)
  if(Math.abs(brightness[i]-brightness[i-1])>42)flashes++;
 const repeatedLumaJumps=flashes>=3;
 const manyHardCuts=changes.filter(x=>x>60).length>=2;
 // Reject only almost byte-identical streams. A blinking eye or fingers
 // moving within a small region must remain REVIEW, not be discarded.
 const frozen=max<.035&&fractionalP90<.0005;
 const warnings=[];
 if(frozen)warnings.push('Нейросеть почти не создала движения: видеоряд выглядит как неподвижное фото');
 else if(p90<1.9&&fractionalP90<.025)
  warnings.push('Движение слабое или сосредоточено в слишком малой области: проверь людей, руки и объекты');
 if(tailFrozen&&!frozen)warnings.push('Финальная секунда замерла: модель перестала оживлять сцену');
 if(repeatedLumaJumps)warnings.push('Обнаружены резкие перепады яркости: возможное мерцание');
 if(manyHardCuts)warnings.push('Резкие смены изображения: возможная потеря непрерывности сцены');
 const status=frozen?'REJECT':warnings.length?'REVIEW':'PASS';
 return {
  reviewed:'real-decoded-frames-grayscale',status,
  sampleRate:SAMPLE_FPS,samples:frames.length,
  medianDifference:r(quantile(changes,.5)),p90Difference:r(p90),
  activePixelFractionP90:r(fractionalP90),
  maxDifference:r(max),lastSecondNearlyStatic:tailFrozen,
  brightnessMin:r(quantile(brightness,0)),brightnessMax:r(quantile(brightness,1)),
  flickerEvents:flashes,hardCutEvents:changes.filter(x=>x>60).length,
  warnings,
  verifiedHistoricalAccuracy:false,verifiedArtisticQuality:false,
  requiresHumanVisualReview:true,
  actualGenerativeModelExecutionNotProvedByFrameDifferences:true
 };
}
export function inspectWanSamples(frames){return summary(frames);}
export async function inspectWanMotion(file,{spawnImpl=spawn,timeoutMs=18000}={}){
 if(typeof file!=='string'||!file.startsWith('/')||file.length>600)
  throw Error('Invalid private MP4 path');
 if(!Number.isFinite(timeoutMs)||timeoutMs<100||timeoutMs>120000)
  throw Error('Invalid motion inspection timeout');
 const args=['-hide_banner','-loglevel','error','-nostdin','-i',file,
  '-map','0:v:0','-vf','fps=6,scale=96:170:flags=fast_bilinear,format=gray',
  '-f','rawvideo','-pix_fmt','gray','-an','-sn','pipe:1'];
 const bytes=await new Promise((resolve,reject)=>{
  let child,done=false,parts=[],total=0,err='';
  const doneWith=(error,value)=>{
   if(done)return;
   done=true;clearTimeout(timer);
   error?reject(error):resolve(value);
  };
  const timer=setTimeout(()=>{
   child?.kill('SIGKILL');
   doneWith(Error('Анимация слишком долго декодируется'));
  },timeoutMs);
  try{
   child=spawnImpl('ffmpeg',args,{stdio:['ignore','pipe','pipe']});
   child.stdout.on('data',chunk=>{
    total+=chunk.byteLength;
    if(total>MAX_FRAMES*PIXELS){
     child.kill('SIGKILL');
     return doneWith(Error('AI-видео превышает ограничение числа кадров для QA'));
    }
    parts.push(chunk);
   });
   child.stderr?.on('data',x=>{err=(err+String(x)).slice(-300)});
   child.once('error',e=>doneWith(e));
   child.once('close',code=>code===0?doneWith(null,Buffer.concat(parts,total)):
    doneWith(Error('FFmpeg не смог проверить кадры Wan: '+(err||code))));
  }catch(e){doneWith(e);}
 });
 if(bytes.length%PIXELS!==0)throw Error('Повреждённый вывод проверочного декодера кадров');
 const count=bytes.length/PIXELS;
 return summary(Array.from({length:count},(_,i)=>bytes.subarray(i*PIXELS,(i+1)*PIXELS)));
}
