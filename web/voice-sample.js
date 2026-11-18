import {makeWav} from './wav.js';

const targetRate = 24000;
const maxSeconds = 15;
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
  const context = new OfflineAudioContext(1,1,targetRate);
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
    throw new Error('Выбери начало и длину отрезка от 4 до 15 секунд.');
  }
  const duration = Math.min(length,source.duration-start);
  if (duration < minSeconds - .001) throw new Error('После выбранной позиции осталось меньше 4 секунд.');
  const buffers = await source.slice(start,duration);
  const context = new OfflineAudioContext(1,Math.round(duration*targetRate),targetRate);
  for (const {buffer,offset,time,length} of buffers) {
    const node = context.createBufferSource();
    node.buffer = buffer;
    node.connect(context.destination);
    node.start(time,offset,length);
  }
  const pcm = (await context.startRendering()).getChannelData(0);
  const peak = pcm.reduce((max,sample) => Math.max(max,Math.abs(sample)),0);
  if (peak < .008) throw new Error('На выбранном отрезке слишком тихо. Выбери другой участок с речью.');
  const samples = Int16Array.from(pcm,sample => Math.round(Math.max(-1,Math.min(1,sample))*32767));
  return {pcm,preview:makeWav({samples,rate:targetRate}),duration};
}
