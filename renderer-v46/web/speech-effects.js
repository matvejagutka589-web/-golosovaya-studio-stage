const styles = {
  calm: {speed:.93,gain:.87},
  emphasis: {speed:.96,gain:1.17},
  dramatic: {speed:.94,gain:1.06},
  energetic: {speed:1.07,gain:1.09},
  whisper: {speed:.9,gain:1},
  fast: {speed:1.25,gain:1},
  slow: {speed:.78,gain:1}
};

export function styleSpeed(style) {
  return styles[style]?.speed ?? 1;
}

export async function loadBackgroundMusic(file){
 if(!file||file.size>12_000_000||!(/\.(mp3|wav)$/i.test(file.name)||['audio/mpeg','audio/wav','audio/x-wav'].includes(file.type)))throw new Error('Выбери MP3/WAV до 12 МБ и длительностью до 3 минут.');
 const url=URL.createObjectURL(file),media=new Audio();
 try{const duration=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Не удалось прочитать музыку.')),10000);media.onloadedmetadata=()=>{clearTimeout(timer);resolve(media.duration);};media.onerror=()=>{clearTimeout(timer);reject(new Error('Не удалось открыть аудиофайл.'));};media.preload='metadata';media.src=url;});if(!Number.isFinite(duration)||duration>180||duration<.1)throw new Error('Для мобильного монтажа выбери трек от 0,1 с до 3 минут.');
 const rate=24000,context=new OfflineAudioContext(1,1,rate),decoded=await context.decodeAudioData(await file.arrayBuffer());const samples=new Int16Array(decoded.length);for(let i=0;i<samples.length;i++){let value=0;for(let ch=0;ch<decoded.numberOfChannels;ch++)value+=decoded.getChannelData(ch)[i]/decoded.numberOfChannels;samples[i]=Math.round(Math.max(-1,Math.min(1,value))*32767);}return {name:file.name.slice(0,100),rate:decoded.sampleRate,samples};
 }finally{media.removeAttribute('src');media.load();URL.revokeObjectURL(url);}
}
export async function mixBackgroundMusic(audio,music,percent=15){
 if(!music?.samples?.length)throw new Error('Сначала загрузи музыкальный трек.');
 if(!percent)return audio;
 const {samples,rate}=audio,context=new OfflineAudioContext(1,samples.length,rate),voice=context.createBufferSource(),bed=context.createBufferSource(),gain=context.createGain();
 voice.buffer=context.createBuffer(1,samples.length,rate);voice.buffer.copyToChannel(Float32Array.from(samples,x=>x/32768),0);
 bed.buffer=context.createBuffer(1,music.samples.length,music.rate);bed.buffer.copyToChannel(Float32Array.from(music.samples,x=>x/32768),0);bed.loop=true;
 const duration=samples.length/rate,level=Math.min(35,Math.max(0,percent))/100;
 gain.gain.setValueAtTime(0,0);gain.gain.linearRampToValueAtTime(level,.03);
 const block=Math.max(1,Math.round(rate*.025));
 for(let i=0;i<samples.length;i+=block){let energy=0;for(let j=i;j<Math.min(samples.length,i+block);j++)energy+=(samples[j]/32768)**2;const speech=Math.sqrt(energy/Math.min(block,samples.length-i))>.012;gain.gain.setTargetAtTime(level*(speech?.22:1),i/rate,speech?.018:.24);}
 gain.gain.setTargetAtTime(0,Math.max(0,duration-.035),.01);voice.connect(context.destination);bed.connect(gain).connect(context.destination);voice.start();bed.start();bed.stop(duration);
 const rendered=(await context.startRendering()).getChannelData(0);let peak=1;for(const value of rendered)peak=Math.max(peak,Math.abs(value));return {rate,samples:Int16Array.from(rendered,x=>Math.round(x/peak*32767))};
}

export function concatPcm(buffers) {
  const size = buffers.reduce((total, array) => total + array.length, 0);
  const output = new Int16Array(size);
  let index = 0;
  for (const buffer of buffers) {
    output.set(buffer, index);
    index += buffer.length;
  }
  return output;
}

const cueAliases = {
  'пауза':'pause','длинная пауза':'long pause','шёпот':'whisper','шепот':'whisper',
  'быстро':'fast','медленно':'slow','акцент':'emphasis','спокойно':'calm',
  'драматично':'dramatic','энергично':'energetic','обычно':'normal'
};
const cues = [...Object.keys(styles),'pause','long pause','whispering','normal',...Object.keys(cueAliases)];
const effectPattern = /\[звук:\s*(переход|whoosh|удар\/бум|удар|бум|напряжённый бум|напряженный бум|глитч|вдох)\]/giu;
const cuePattern = new RegExp('\\[(/?(?:' + cues.join('|') + '))\\]|<(/?(?:' + cues.join('|') + '))>','giu');

export function tagMatches(text) {
  return [...text.matchAll(cuePattern),...text.matchAll(effectPattern)].sort((a,b)=>a.index-b.index);
}

export function cueName(cue) {
  const raw = cue.toLowerCase();
  if (raw.startsWith('/')) return 'normal';
  return cueAliases[raw] || (raw === 'whispering' ? 'whisper' : raw);
}

export function stripSpeechTags(text) {
  return text.replace(cuePattern,' ').replace(effectPattern,' ');
}

function whisperEffect(wave,rate) {
  const output = new Float32Array(wave.length);
  const release = Math.exp(-1/(rate*.008));
  const lowPass = 1-Math.exp(-2*Math.PI*5200/rate);
  let previous = 0;
  let breath = 0;
  let envelope = 0;
  for (let index=0;index<wave.length;index++) {
    const sample = wave[index];
    const detail = sample-.96*previous;
    previous = sample;
    envelope = Math.max(Math.abs(detail),envelope*release);
    breath += lowPass * (Math.random()*2-1-breath);
    output[index] = detail*.68 + breath*envelope*.46;
  }
  return output;
}

export function convertRate(samples,from,to) {
  if (from === to) return samples;
  const output = new Int16Array(Math.round(samples.length*to/from));
  for (let index=0;index<output.length;index++) {
    const position = index*from/to;
    const first = Math.floor(position);
    const left = samples[first] || 0;
    output[index] = Math.round(left + ((samples[first+1] ?? left)-left)*(position-first));
  }
  return output;
}

export function applyStyle(samples,rate,style,{speed=1,volume=0}={}) {
  if (samples instanceof Int16Array && !style && speed === 1 && volume === 0) return samples;
  let wave = samples instanceof Int16Array ? Float32Array.from(samples,sample=>sample / 32768) : samples;
  if (style === 'whisper') wave = whisperEffect(wave,rate);
  const gain = Math.pow(10,volume / 20) * (styles[style]?.gain ?? 1);
  const pcm=Int16Array.from(wave,value=>Math.round(Math.max(-1,Math.min(1,value*gain))*32767));
  if(Math.abs(speed-1)>.001)return stretchPcm(pcm,rate,speed);
  return pcm;
}


function filter(context,input,type,frequency,gain = 0) {
  const node = context.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.gain.value = gain;
  node.Q.value = .707;
  input.connect(node);
  return node;
}

function compressor(context,input,threshold,ratio) {
  const node = context.createDynamicsCompressor();
  node.threshold.value = threshold;
  node.knee.value = 18;
  node.ratio.value = ratio;
  node.attack.value = .006;
  node.release.value = .16;
  input.connect(node);
  return node;
}

export async function masterAudio(audio,preset,tone='balanced') {
  if (preset === 'none' || !audio.samples.length) return audio;
  const {rate,samples} = audio;
  const context = new OfflineAudioContext(1,samples.length,rate);
  const source = context.createBufferSource();
  source.buffer = context.createBuffer(1,samples.length,rate);
  const input = source.buffer.getChannelData(0);
  for (let index=0;index<samples.length;index++) input[index] = samples[index]/32768;

  let node = source;
  if(preset==='clean'){
    // A restrained clarity curve for cloned audio; no reverb, gate or compressor.
    // This cannot recreate bandwidth that the synthesis model never generated.
    node=filter(context,node,'highpass',65);
    node=filter(context,node,'peaking',280,-1.2);
    node=filter(context,node,'peaking',3200,1.3);
    node=filter(context,node,'highshelf',7200,.7);
  }
  if(preset==='studio'){
    const settings={
      cinema:{bass:4,presence:2,air:1.5,threshold:-23,ratio:3.2},
      podcast:{bass:2.8,presence:2.5,air:1.5,threshold:-21,ratio:2.8},
      energy:{bass:1.5,presence:3,air:2.5,threshold:-23,ratio:3.5},
      silk:{bass:1,presence:1.5,air:2,threshold:-20,ratio:2.2},
      natural:{bass:.8,presence:1.2,air:1,threshold:-19,ratio:2},
      balanced:{bass:2,presence:2,air:1.5,threshold:-21,ratio:2.7}
    }[tone] || {bass:2,presence:2,air:1.5,threshold:-21,ratio:2.7};
    node=filter(context,node,'highpass',70);
    node=filter(context,node,'lowshelf',125,settings.bass);
    node=filter(context,node,'peaking',320,-1.8);
    node=filter(context,node,'peaking',3200,settings.presence);
    node=filter(context,node,'highshelf',8000,settings.air);
    node=compressor(context,node,settings.threshold,settings.ratio);
  }
  if (preset === 'tiktok') {
    node = filter(context,node,'highpass',80);
    node = filter(context,node,'lowshelf',120,4);
    node = filter(context,node,'peaking',3500,3);
    node = filter(context,node,'highshelf',8000,3);
    node = compressor(context,node,-22,3.8);
  }
  if (preset === 'podcast') {
    node = filter(context,node,'highpass',65);
    node = filter(context,node,'highshelf',5600,-3);
    node = compressor(context,node,-19,2.2);
  }
  if (preset === 'horror') {
    node = filter(context,node,'highpass',55);
    node = filter(context,node,'lowshelf',150,5);
    node = filter(context,node,'highshelf',4200,-4);
    const dry = compressor(context,node,-22,3);
    const delay = context.createDelay(.5);
    delay.delayTime.value = .115;
    const feedback = context.createGain();
    feedback.gain.value = .17;
    dry.connect(delay).connect(feedback).connect(context.destination);
    node = dry;
  }
  if (preset === 'radio') {
    node = filter(context,node,'highpass',400);
    node = filter(context,node,'lowpass',3400);
    const drive = context.createWaveShaper();
    drive.curve = Float32Array.from({length:2049},(_,index) => Math.tanh((index/1024-1)*2.25)*.82);
    node.connect(drive);
    node = drive;
  }
  node.connect(context.destination);
  source.start();
  const rendered=(await context.startRendering()).getChannelData(0).slice();
  const processed=await inspectAudio(rendered,rate,['studio','tiktok','podcast'].includes(preset));
  const target=preset==='podcast'?-18:-16;
  const desired=['studio','tiktok','podcast'].includes(preset)?10**((target-processed.metrics.lufs)/20):1;
  const gain=Math.min(desired,10**(-1.5/20)/Math.max(.0001,processed.metrics.peak));
  const output=Int16Array.from(processed.samples,value=>Math.round(Math.max(-1,Math.min(1,value*gain))*32767));
  return {rate,samples:output,metrics:{...processed.metrics,lufs:processed.metrics.lufs+20*Math.log10(Math.max(gain,1e-9)),estimatedTruePeak:processed.metrics.estimatedTruePeak+20*Math.log10(Math.max(gain,1e-9))}};

}

export function effectSeconds(name) {
  if (name==='глитч') return .36;
  if (name==='вдох') return .46;
  return /удар|бум/.test(name) ? .61 : .48;
}

function noiseGenerator(seed) {
  return () => {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/2147483648-1;
  };
}

export function renderEffect(name,rate) {
  const length=effectSeconds(name);
  const output=new Int16Array(Math.round(rate*length));
  const noise=noiseGenerator(725813);
  let low=0,previous=0;
  const strike=/удар|бум/.test(name);
  for(let i=0;i<output.length;i++){
    const t=i/rate;
    const phase=t/length;
    const white=noise();
    low += (.02+.19*phase)*(white-low);
    const high=white-previous;
    previous=white;
    let sample;
    if(strike){
      sample=.62*Math.sin(2*Math.PI*(53*t+3*(1-Math.exp(-34*t))))*Math.exp(-10*t)+.2*white*Math.exp(-48*t);
    }else if(name==='глитч'){
      sample=(Math.sign(Math.sin(2*Math.PI*(135+Math.floor(phase*8)*43)*t))*.27+white*.11)
        *(Math.floor(phase*15)%3===2?.12:1)*(1-phase);
    }else if(name==='вдох'){
      sample=(low*.75+high*.11)*Math.sin(Math.PI*phase)**1.4*.29;
    }else{
      sample=(low*.6+high*.15)*Math.sin(Math.PI*phase)**2*.54;
    }
    const edge=Math.min(1,i/(rate*.007),(output.length-1-i)/(rate*.015));
    output[i]=Math.round(Math.max(-1,Math.min(1,sample*edge))*32767);
  }
  return output;
}

export function trimSentencePauses(samples,rate,maxSeconds = .18) {
  const block=Math.round(rate*.012);
  const minBlocks=Math.ceil(.25*rate/block);
  const retained=Math.round(rate*maxSeconds);
  const copies=[];
  let quietAt=-1,from=0;
  for(let offset=0;offset<samples.length;offset+=block){
    let energy=0;
    const end=Math.min(offset+block,samples.length);
    for(let i=offset;i<end;i++)energy+=samples[i]*samples[i];
    const quiet=Math.sqrt(energy/(end-offset))<185;
    if(quiet && quietAt<0) quietAt=offset;
    if(quiet || quietAt<0)continue;
    if(offset-quietAt>=minBlocks*block){
      const leave=Math.min(retained,offset-quietAt);
      copies.push(samples.subarray(from,quietAt+Math.floor(leave/2)),samples.subarray(offset-Math.ceil(leave/2),offset));
      from=offset;
    }
    quietAt=-1;
  }
  if(!copies.length)return samples;
  copies.push(samples.subarray(from));
  return concatPcm(copies);
}

export async function atmosphere(audio,preset,amount) {
  if(preset==='none' || !amount || !audio.samples.length)return audio;
  const {rate,samples}=audio;
  const context=new OfflineAudioContext(1,samples.length,rate);
  const rain=preset==='rain';
  const pulse=preset==='pulse';
  const source=context.createBufferSource();
  source.buffer=context.createBuffer(1,samples.length,rate);
  const bed=source.buffer.getChannelData(0);
  const random=noiseGenerator(472189);
  let color=0,fast=0,env=0,duck=1;
  const up=1-Math.exp(-1/(rate*.32)),down=1-Math.exp(-1/(rate*.045));
  for(let i=0;i<bed.length;i++){
    const t=i/rate;
    const white=random();
    color+=.026*(white-color);
    fast+=.22*(white-fast);
    env=Math.max(Math.abs(samples[i]/32768),env*.9991);
    const target=env>.024?.23:1;
    duck+=(target-duck)*(target<duck?down:up);
    const pad=Math.sin(2*Math.PI*55*t)*.46+Math.sin(2*Math.PI*82.4*t)*.21+Math.sin(2*Math.PI*110.1*t)*.12;
    const throb=.18+.82*Math.max(0,Math.sin(2*Math.PI*.9*t))**5;
    const sound=rain ? .48*fast+.10*white+.13*pad : pulse ? pad*throb*.52+.12*color : .36*pad*(.7+.3*Math.sin(t*.71))+.14*color;
    bed[i]=sound*duck*(amount/100)*.72*Math.min(1,t/.18,(bed.length-1-i)/(rate*.24));
  }
  source.connect(context.destination);
  source.start();
  const background=(await context.startRendering()).getChannelData(0);
  return {rate,samples:Int16Array.from(samples,(value,index)=>Math.round(Math.max(-32767,Math.min(32767,value*.95+background[index]*32767))))};
}

// WSOLA overlap matching changes duration without resampling the speaker's pitch.
export function stretchPcm(samples,rate,speed){
 if(!Number.isFinite(speed)||speed<.6||speed>1.6)throw new Error('Темп должен быть от 0,6× до 1,6×.');
 const length=Math.max(1,Math.round(samples.length/speed));
 const output=new Float32Array(length),weights=new Float32Array(length);
 const frame=Math.round(rate*.032),hop=Math.round(frame/2),search=Math.round(rate*.006);
 for(let dest=0;dest<length;dest+=hop){
  const expected=Math.round(dest*speed);let source=Math.min(Math.max(0,expected),Math.max(0,samples.length-frame));
  if(dest>0){const expectedSource=source;let best=-Infinity;for(let offset=-search;offset<=search;offset+=4){const candidate=expectedSource+offset;if(candidate<0||candidate+frame>=samples.length)continue;let dot=0,a=0,b=0;for(let i=0;i<hop&&dest+i<length;i+=8){const x=weights[dest+i]?output[dest+i]/weights[dest+i]:0,y=samples[candidate+i];dot+=x*y;a+=x*x;b+=y*y;}const score=dot/Math.sqrt(a*b+1);if(score>best){best=score;source=candidate;}}}
  for(let i=0;i<frame&&dest+i<length&&source+i<samples.length;i++){const weight=.5-.5*Math.cos(2*Math.PI*i/(frame-1));output[dest+i]+=samples[source+i]*weight;weights[dest+i]+=weight;}
 }
 return Int16Array.from(output,(value,index)=>Math.round(Math.max(-32768,Math.min(32767,weights[index]>1e-7?value/weights[index]:0))));
}

function inspectAudio(samples,rate,deEss){return new Promise((resolve,reject)=>{const worker=new Worker(new URL('./dsp-worker.js',import.meta.url),{type:'module'});const timer=setTimeout(()=>finish(new Error('Анализ звука занял слишком долго.')),20000);function finish(error,result){clearTimeout(timer);worker.terminate();if(error)reject(error);else resolve(result);}worker.onmessage=({data})=>finish(data.error?new Error(data.error):null,data);worker.onerror=()=>finish(new Error('Не удалось обработать мастеринг.'));worker.postMessage({samples,rate,deEss},[samples.buffer]);});}
