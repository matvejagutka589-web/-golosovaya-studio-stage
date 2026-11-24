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

// A real animated shot should contain independent changes in people or
// objects. Estimate how much frame motion is explainable by one global camera
// translation/zoom. This is a heuristic, not optical flow or face recognition.
function cameraOnlyLikelihood(a,b){
 let raw=0,count=0;
 const samples=[];
 for(let y=20;y<HEIGHT-20;y+=5){
  for(let x=15;x<WIDTH-15;x+=5){
   samples.push([x,y]);
   raw+=Math.abs(a[y*WIDTH+x]-b[y*WIDTH+x]);
   count++;
  }
 }
 raw/=count;
 if(raw<1.65)return {raw,compensated:raw,isOnlyCamera:false};
 let best=raw;
 const scales=[.975,1,1.025];
 for(const scale of scales){
  for(let dy=-4;dy<=4;dy++){
   for(let dx=-4;dx<=4;dx++){
    if(scale===1&&dx===0&&dy===0)continue;
    let err=0;
    for(const [x,y] of samples){
     const sx=Math.round((x-WIDTH/2)/scale+WIDTH/2+dx);
     const sy=Math.round((y-HEIGHT/2)/scale+HEIGHT/2+dy);
     err+=Math.abs(a[sy*WIDTH+sx]-b[y*WIDTH+x]);
    }
    best=Math.min(best,err/count);
   }
  }
 }
 return {raw,compensated:best,
  isOnlyCamera:best<Math.min(2.0,raw*.27)&&raw>3};
}
// A brightness pulse on a static photograph is not subject animation.
// Fit a global affine luminance change, then measure the residual structure.
// Require several strong matches; slight exposure changes in moving footage are fine.
function exposureOnly(a,b){
 let sx=0,sy=0,sxx=0,sxy=0,raw=0,n=0;
 for(let i=0;i<PIXELS;i+=5){
  const x=a[i],y=b[i];sx+=x;sy+=y;sxx+=x*x;sxy+=x*y;raw+=Math.abs(x-y);n++;
 }
 raw/=n;const variance=sxx-sx*sx/n;
 if(raw<2||variance/n<64)return false;
 const gain=Math.max(.4,Math.min(2,(sxy-sx*sy/n)/variance)),offset=(sy-gain*sx)/n;
 let residual=0;
 for(let i=0;i<PIXELS;i+=5)residual+=Math.abs(Math.max(0,Math.min(255,gain*a[i]+offset))-b[i]);
 residual/=n;
 return residual<.9&&residual<raw*.12;
}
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
 // Sample a few evenly distributed frame pairs to bound CPU overhead.
 const cameraPairs=[];
 for(let i=1;i<frames.length;i+=2)
  cameraPairs.push(cameraOnlyLikelihood(frames[i-1],frames[i]));
 const cameraLikePairs=cameraPairs.filter(x=>x.isOnlyCamera).length;
 const cameraOnlyFraction=cameraPairs.length?cameraLikePairs/cameraPairs.length:0;
 const mostlyCameraOnly=cameraPairs.length>=6&&cameraOnlyFraction>=.68;
 const exposurePairs=frames.slice(1).filter((b,i)=>exposureOnly(frames[i],b)).length;
 const exposureOnlyFraction=exposurePairs/changes.length;
 const mostlyExposureOnly=exposurePairs>=6&&exposureOnlyFraction>=.8;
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
 if(mostlyCameraOnly)warnings.push('Большая часть изменений объясняется сдвигом или зумом целого кадра: персонажи и объекты могут оставаться неподвижными');
 const cameraOnlyReject=mostlyCameraOnly&&cameraOnlyFraction>=.9&&
  cameraPairs.filter(x=>x.isOnlyCamera).every(x=>x.compensated<.75);
 if(cameraOnlyReject)warnings.push('Клип похож на простой сдвиг фотографии, а не на нейросетевую анимацию объектов');
 if(mostlyExposureOnly)warnings.push('Изменения почти полностью объясняются общей яркостью кадра; движение объектов не подтверждено');
 const status=frozen||cameraOnlyReject?'REJECT':warnings.length?'REVIEW':'PASS';
 return {
  reviewed:'real-decoded-frames-grayscale',status,
  sampleRate:SAMPLE_FPS,samples:frames.length,
  medianDifference:r(quantile(changes,.5)),p90Difference:r(p90),
  activePixelFractionP90:r(fractionalP90),
  maxDifference:r(max),lastSecondNearlyStatic:tailFrozen,
  brightnessMin:r(quantile(brightness,0)),brightnessMax:r(quantile(brightness,1)),
  flickerEvents:flashes,hardCutEvents:changes.filter(x=>x>60).length,
  cameraOnlyLikelihood:r(cameraOnlyFraction),cameraOnlyPairs:cameraLikePairs,
  exposureOnlyFraction:r(exposureOnlyFraction),exposureOnlyPairs:exposurePairs,
  warnings,
  verifiedHistoricalAccuracy:false,verifiedArtisticQuality:false,
  requiresHumanVisualReview:true,
  actualGenerativeModelExecutionNotProvedByFrameDifferences:true
 };
}
export function inspectWanSamples(frames){return summary(frames);}

export function compareWanReference(reference,firstFrame){
 if(!Buffer.isBuffer(reference)||!Buffer.isBuffer(firstFrame)||
  reference.length!==PIXELS||firstFrame.length!==PIXELS)
  throw Error('Need normalized reference and first-frame image buffers');
 let sum1=0,sum2=0;
 for(let i=0;i<PIXELS;i++){sum1+=reference[i];sum2+=firstFrame[i];}
 const mean1=sum1/PIXELS,mean2=sum2/PIXELS;
 let s1=0,s2=0,cross=0,mad=0;
 for(let i=0;i<PIXELS;i++){
  const a=reference[i]-mean1,b=firstFrame[i]-mean2;
  s1+=a*a;s2+=b*b;cross+=a*b;
  mad+=Math.abs(reference[i]-firstFrame[i]);
 }
 const corr=s1>3000&&s2>3000?cross/Math.sqrt(s1*s2):null;
 return {
  correlation:corr===null?null:r(corr),
  meanAbsoluteDifference:r(mad/PIXELS),
  reliability:corr===null?'uniform-image':'luma-structure',
  warning:corr!==null&&corr<.23?
   'Первый кадр анимации существенно отличается от исходного изображения: проверь лица, геометрию и костюмы':null
 };
}
async function decodeReferenceImage(file,spawnImpl,timeoutMs){
 if(typeof file!=='string'||!file.startsWith('/')||file.length>600||
  !/\.(?:jpe?g|png)$/i.test(file))
  throw Error('Invalid input still image path');
 return await new Promise((resolve,reject)=>{
  let child,done=false,parts=[],len=0,err='';
  const finish=(error,value)=>{
   if(done)return;done=true;clearTimeout(timer);
   error?reject(error):resolve(value);
  };
  const timer=setTimeout(()=>{
   child?.kill('SIGKILL');finish(Error('Исходное изображение декодируется слишком долго'));
  },timeoutMs);
  try{
   child=spawnImpl('ffmpeg',['-hide_banner','-loglevel','error','-nostdin',
    '-i',file,'-map','0:v:0','-vf',
    'scale=96:170:flags=fast_bilinear,format=gray',
    '-frames:v','1','-f','rawvideo','-pix_fmt','gray','pipe:1'],{
     stdio:['ignore','pipe','pipe']
    });
   child.stdout.on('data',chunk=>{
    len+=chunk.length;
    if(len>PIXELS){child.kill('SIGKILL');return finish(Error('Некорректный размер изображения')); }
    parts.push(chunk);
   });
   child.stderr?.on('data',data=>err=(err+String(data)).slice(-180));
   child.once('error',e=>finish(e));
   child.once('close',code=>{
    if(code!==0)return finish(Error('Не удалось декодировать исходный кадр: '+err));
    const bytes=Buffer.concat(parts,len);
    finish(bytes.length===PIXELS?null:Error('Изображение имеет неверные размеры'),bytes);
   });
  }catch(e){finish(e);}
 });
}

export async function inspectWanMotion(file,{spawnImpl=spawn,timeoutMs=18000,referenceImage=null}={}){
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
 const frames=Array.from({length:count},(_,i)=>bytes.subarray(i*PIXELS,(i+1)*PIXELS));
 const result=summary(frames);
 if(referenceImage){
  const reference=await decodeReferenceImage(referenceImage,spawnImpl,timeoutMs);
  result.sourceIdentity=compareWanReference(reference,frames[0]);
  if(result.sourceIdentity.warning){
   result.warnings.push(result.sourceIdentity.warning);
   if(result.status==='PASS')result.status='REVIEW';
  }
 }
 return result;
}
