import {makeWav} from './wav.js';
import {describeVoice} from './voice-match.js';

export const referenceRate = 16000;
export const maxSeconds = 15;
const filterRate = 32000;
const referenceRms = 10**(-18.7/20); // Mean RMS of the Studio and Narrator reference demos.
const minSeconds = 4;
const mib = 1024 * 1024;

export function validateSample(file) {
  if (!file?.size) throw new Error('Выбери файл с образцом речи.');
  const video = /\.mp4$/i.test(file.name) || file.type === 'video/mp4';
  if (file.size > (video ? 100 : 24) * mib) {
    throw new Error(video ? 'Выбери MP4 размером до 100 МБ.' : 'Выбери аудиофайл размером до 24 МБ.');
  }
  return video;
}

class MissingAudioError extends Error {}

async function openVideo(file) {
  const {AudioBufferSink, BlobSource, Input, MP4} = await import('./engine/mediabunny.min.mjs');
  const input = new Input({formats:[MP4],source:new BlobSource(file)});
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new MissingAudioError('В этом MP4 нет звуковой дорожки.');
    if (!(await track.canDecode())) throw new Error('Декодер дорожки недоступен.');
    const first = Math.max(0,await track.getFirstTimestamp());
    const end = await track.getDurationFromMetadata() ?? await track.computeDuration();
    const duration = end - first;
    const sink = new AudioBufferSink(track);
    return {
      duration,first,
      close:() => input.dispose(),
      async slice(offset,length) {
        const start = first + offset;
        const end = start + length;
        const buffers = [];
        for await (const {buffer,timestamp} of sink.buffers(start,end)) {
          const offset = Math.max(0,start-timestamp);
          const time = Math.max(0,timestamp-start);
          const available = Math.min(buffer.duration-offset,length-time);
          if (available > 0) buffers.push({buffer,offset,time,length:available});
        }
        return buffers;
      }
    };
  } catch (error) {
    input.dispose();
    throw error;
  }
}

async function openAudio(file) {
  const context = new OfflineAudioContext(1,1,filterRate);
  const buffer = await context.decodeAudioData(await file.arrayBuffer());
  return {
    duration:buffer.duration,first:0,
    close() {},
    slice:(offset,length) => [{buffer,offset,time:0,length}]
  };
}

export async function openVoiceSample(file) {
  const video = validateSample(file);
  let source;
  try {
    if (video) {
      try {
        source = await openVideo(file);
      } catch (error) {
        if (error instanceof MissingAudioError || file.size > 40 * mib) throw error;
        source = await openAudio(file);
      }
    } else source = await openAudio(file);
  } catch (error) {
    if (error instanceof MissingAudioError) throw error;
    throw new Error(video
      ? 'Браузер не смог прочитать звуковую дорожку MP4. Попробуй видео с AAC или загрузи звук в MP3.'
      : 'Браузер не смог открыть запись. Попробуй другой MP3 или WAV.');
  }
  if (!Number.isFinite(source.duration) || source.duration < minSeconds) {
    source.close();
    throw new Error('Для клона нужна дорожка с речью длиной от 4 секунд.');
  }
  return {...source,video};
}

export async function prepareVoiceSample(source,start,length) {
  if (!Number.isFinite(start) || start < 0 || !Number.isFinite(length) || length < minSeconds || length > maxSeconds) {
    throw new Error('Выбери отрезок от 4 до 15 секунд.');
  }
  const duration = Math.min(length,source.duration-start);
  if (duration < minSeconds-.001) throw new Error('После выбранной позиции осталось меньше 4 секунд.');
  const buffers = await source.slice(start,duration);
  const render = new OfflineAudioContext(1,Math.round(duration*filterRate),filterRate);
  for (const {buffer,offset,time,length} of buffers) {
    const node = render.createBufferSource();
    node.buffer = buffer;
    node.connect(render.destination);
    node.start(time,offset,length);
  }
  const raw = await render.startRendering();
  const waveform = raw.getChannelData(0);
  let clipped=0;
  for (const value of waveform) if (Math.abs(value)>=.985) clipped++;
  const cleanup = new OfflineAudioContext(1,raw.length,filterRate);
  const input = cleanup.createBufferSource();
  input.buffer = raw;
  const high = cleanup.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 85;
  high.Q.value = .707;
  const low = cleanup.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 7400;
  low.Q.value = .707;
  input.connect(high).connect(low).connect(cleanup.destination);
  input.start();
  const filtered = await cleanup.startRendering();
  const activity = cleanSpeech(filtered.getChannelData(0),filterRate);
  const durationSamples=Math.min(referenceRate*maxSeconds,Math.round(activity.wave.length*referenceRate/filterRate));
  const dynamics = new OfflineAudioContext(1,durationSamples,referenceRate);
  const sourceNode = dynamics.createBufferSource();
  sourceNode.buffer = dynamics.createBuffer(1,activity.wave.length,filterRate);
  sourceNode.buffer.copyToChannel(activity.wave,0);
  const comp = dynamics.createDynamicsCompressor();
  comp.threshold.value = -22;
  comp.knee.value = 20;
  comp.ratio.value = 2.25;
  comp.attack.value = .006;
  comp.release.value = .16;
  sourceNode.connect(comp).connect(dynamics.destination);
  sourceNode.start();
  const pcm = normalizeReference((await dynamics.startRendering()).getChannelData(0),referenceRate);
  const samples = Int16Array.from(pcm,sample=>Math.round(sample*32767));
  return {pcm:samples,preview:makeWav({samples,rate:referenceRate}),duration:pcm.length/referenceRate,
    match:describeVoice(pcm,referenceRate),quality:{speech:activity.speech,noise:activity.noise,clipping:clipped/waveform.length}};
}

export function cleanSpeech(samples,rate) {
  const size=Math.round(rate*.02);
  const levels=[];
  for(let from=0;from<samples.length;from+=size){
    const to=Math.min(samples.length,from+size);
    let sum=0;
    for(let i=from;i<to;i++)sum+=samples[i]**2;
    levels.push(Math.sqrt(sum/(to-from)));
  }
  const sorted=levels.slice().sort((a,b)=>a-b);
  const floor=sorted[Math.floor(sorted.length*.2)]||0;
  const top=sorted[Math.floor(sorted.length*.9)]||0;
  const measuredFloor=floor<top*.35;
  const noise=measuredFloor ? 20*Math.log10(Math.max(floor,1e-5)) : null;
  const threshold=Math.min(top*.6,Math.max(10**(-38/20),measuredFloor ? floor*2.5 : 0,top*.075));
  if(top<.006)throw new Error('На записи слишком тихо. Выбери участок с чистой речью.');
  const candidates=[];
  for(let frame=0;frame<levels.length;){
    if(levels[frame]<threshold){frame++;continue;}
    const first=frame;
    while(frame<levels.length && levels[frame]>=threshold)frame++;
    candidates.push([first,frame]);
  }
  const runs=candidates.filter(([first,last],index)=>{
    const preceding=candidates[index-1];
    const following=candidates[index+1];
    if(last-first>16 || (preceding && first-preceding[1]<6) || (following && following[0]-last<6)) return true;
    const from=first*size;
    const to=Math.min(samples.length,last*size);
    let crossings=0;
    let loudest=0;
    for(let i=from+1;i<to;i++) if((samples[i]<0)!==(samples[i-1]<0))crossings++;
    for(let i=first;i<last;i++)loudest=Math.max(loudest,levels[i]);
    const broadNoise=crossings*rate/Math.max(1,to-from)>1800;
    return !broadNoise || loudest>top*.72;
  });
  const speech=runs.reduce((sum,[first,end])=>sum+end-first,0)*size/rate;
  if(speech<2.5)throw new Error('После очистки осталось мало речи. Выбери более длинный отрезок.');
  const chunks=[];
  let begin=runs[0][0],end=begin;
  for(const [first,last] of runs){
    if(first-end>14){
      chunks.push([begin,end]);
      begin=first;
    }
    end=last;
  }
  chunks.push([begin,end]);
  const pad=3*size;
  const ranges=chunks.map(([first,last])=>[Math.max(0,first*size-pad),Math.min(samples.length,last*size+pad)]);
  const gap=Math.round(rate*.1);
  const wave=new Float32Array(ranges.reduce((total,[first,last])=>total+last-first,0)+gap*(ranges.length-1));
  let offset=0;
  const fade=Math.round(rate*.006);
  for(const [first,last] of ranges){
    for(let i=first;i<last;i++)wave[offset++]=samples[i]*Math.min(1,(i-first)/fade,(last-1-i)/fade);
    offset+=gap;
  }
  return {wave,speech,noise};
}

function normalizeReference(samples,rate) {
  let peak=0;
  let energy=0;
  let active=0;
  for(const sample of samples){
    const level=Math.abs(sample);
    peak=Math.max(peak,level);
    if(level>.01){energy+=sample*sample;active++;}
  }
  const rms=Math.sqrt(energy/Math.max(1,active));
  const gain=Math.min(9,referenceRms/Math.max(.001,rms),.89/Math.max(.001,peak));
  const fade=Math.round(rate*.008);
  return Float32Array.from(samples,(sample,index)=>sample*gain*Math.min(1,index/fade,(samples.length-1-index)/fade));
}
