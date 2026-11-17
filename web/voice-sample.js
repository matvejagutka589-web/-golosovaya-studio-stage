import {makeWav} from './wav.js';

const targetRate = 24000;
const maxSeconds = 15;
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

async function decodeVideo(file) {
  const {AudioBufferSink, BlobSource, Input, MP4} = await import('./engine/mediabunny.min.mjs');
  const input = new Input({formats:[MP4],source:new BlobSource(file)});
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new MissingAudioError('В этом MP4 нет звуковой дорожки.');
    if (!(await track.canDecode())) throw new Error('Декодер дорожки недоступен.');
    const start = Math.max(0,await track.getFirstTimestamp());
    const end = start + maxSeconds;
    const sink = new AudioBufferSink(track);
    const buffers = [];
    let duration = 0;
    for await (const {buffer,timestamp} of sink.buffers(start,end)) {
      const offset = Math.max(0,start-timestamp);
      const time = Math.max(0,timestamp-start);
      const length = Math.min(buffer.duration-offset,maxSeconds-time);
      if (length <= 0) continue;
      buffers.push({buffer,offset,time,length});
      duration = Math.max(duration,time+length);
    }
    return {buffers,duration};
  } finally {
    input.dispose();
  }
}

async function decodeFile(file) {
  const context = new OfflineAudioContext(1,1,targetRate);
  const buffer = await context.decodeAudioData(await file.arrayBuffer());
  const duration = Math.min(buffer.duration,maxSeconds);
  return {buffers:[{buffer,offset:0,time:0,length:duration}],duration};
}

export async function prepareVoiceSample(file) {
  const video = validateSample(file);
  let decoded;
  try {
    if (video) {
      try {
        decoded = await decodeVideo(file);
      } catch (error) {
        if (error instanceof MissingAudioError || file.size > 40 * mib) throw error;
        decoded = await decodeFile(file);
      }
    } else decoded = await decodeFile(file);
  } catch (error) {
    if (error instanceof MissingAudioError) throw error;
    throw new Error(video
      ? 'Браузер не смог прочитать звуковую дорожку MP4. Попробуй видео с AAC или загрузи звук в MP3.'
      : 'Браузер не смог открыть запись. Попробуй другой MP3 или WAV.');
  }
  const {buffers,duration} = decoded;
  if (duration < 4) throw new Error('Для клона нужна дорожка с речью длиной от 4 секунд.');
  const context = new OfflineAudioContext(1,Math.round(duration*targetRate),targetRate);
  for (const {buffer,offset,time,length} of buffers) {
    const node = context.createBufferSource();
    node.buffer = buffer;
    node.connect(context.destination);
    node.start(time,offset,length);
  }
  const pcm = (await context.startRendering()).getChannelData(0);
  const peak = pcm.reduce((max,sample) => Math.max(max,Math.abs(sample)),0);
  if (peak < .008) throw new Error('Запись слишком тихая. Выбери фрагмент с разборчивой речью.');
  const samples = Int16Array.from(pcm,sample => Math.round(Math.max(-1,Math.min(1,sample))*32767));
  return {pcm,preview:makeWav({samples,rate:targetRate}),video,duration};
}
