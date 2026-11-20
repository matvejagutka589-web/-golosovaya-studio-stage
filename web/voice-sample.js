import {referenceChannelForSegments} from './clone-audio.js';
import {makeWav} from './wav.js';
import {describeVoice} from './voice-match.js';

export const referenceRate = 24000;
export const maxSeconds = 15;
const filterRate = 24000;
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
  const segmentChannels=buffers.map(({buffer})=>Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)));
  const channel=referenceChannelForSegments(segmentChannels);
  for (const [index,{buffer,offset,time,length}] of buffers.entries()) {
    const node = render.createBufferSource();
    // Do not sum stereo: a delayed/phase-reversed copy can sound hollow or like a radio.
    // Keep ONE channel for the entire clip, not a new channel for every AAC packet.
    const mono=render.createBuffer(1,buffer.length,buffer.sampleRate);mono.copyToChannel(segmentChannels[index][channel],0);
    node.buffer = mono;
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
  high.frequency.value = 60;
  high.Q.value = .707;
  input.connect(high).connect(cleanup.destination);
  input.start();
  const filtered = await cleanup.startRendering();
  const activity = cleanSpeech(filtered.getChannelData(0),filterRate);
  const pcm = normalizeReference(activity.wave,referenceRate);
  const samples = Int16Array.from(pcm,sample=>Math.round(sample*32767));
  return {pcm:samples,preview:makeWav({samples,rate:referenceRate}),duration:pcm.length/referenceRate,
    referenceVersion:3,channel,match:describeVoice(pcm,referenceRate),quality:{speech:activity.speech,noise:activity.noise,clipping:clipped/waveform.length}};
}

// Activity is measured for quality and edge detection only. Internal pauses stay intact.
export function cleanSpeech(samples,rate) {
 const size=Math.max(1,Math.round(rate*.02)),levels=[];
 for(let from=0;from<samples.length;from+=size){let energy=0;const to=Math.min(samples.length,from+size);for(let i=from;i<to;i++)energy+=samples[i]**2;levels.push(Math.sqrt(energy/(to-from)));}
 const sorted=levels.slice().sort((a,b)=>a-b),floor=sorted[Math.floor(sorted.length*.2)]||0,top=sorted[Math.floor(sorted.length*.9)]||0;
 if(top<.002)throw new Error('На записи слишком тихо. Выбери более разборчивый образец.');
 const threshold=Math.max(.001,Math.min(top*.07,.004));
 const first=levels.findIndex(level=>level>threshold),last=levels.findLastIndex(level=>level>threshold);
 if(first<0)throw new Error('На записи не обнаружена речь.');
 const pad=Math.round(rate*.08),begin=Math.max(0,first*size-pad),end=Math.min(samples.length,(last+1)*size+pad);
 const speech=levels.filter(level=>level>Math.max(.004,top*.075)).length*size/rate;
 return {wave:samples.slice(begin,end),speech:Math.min(speech,(end-begin)/rate),noise:floor<top*.35?20*Math.log10(Math.max(floor,1e-6)):null};
}
export function normalizeReference(samples,rate) {
 const fade=Math.max(1,Math.round(rate*.02));
 const wave=Float32Array.from(samples,(value,index)=>value*Math.min(1,index/fade,(samples.length-1-index)/fade));
 let peak=0;for(const value of wave)peak=Math.max(peak,Math.abs(value));
 // Avoid lifting a quiet recording and its room noise by tens of dB.
 const gain=peak>1e-6?Math.min(10**(12/20),10**(-1.5/20)/peak):1;
 return Float32Array.from(wave,value=>Math.max(-1,Math.min(1,value*gain)));
}
