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
const cuePattern = new RegExp('\\[(/?(?:' + cues.join('|') + '))\\]|<(/?(?:' + cues.join('|') + '))>','giu');

export function tagMatches(text) { return text.matchAll(cuePattern); }

export function cueName(cue) {
  const raw = cue.toLowerCase();
  if (raw.startsWith('/')) return 'normal';
  return cueAliases[raw] || (raw === 'whispering' ? 'whisper' : raw);
}

export function stripSpeechTags(text) {
  return text.replace(cuePattern,' ');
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
  const pcm = new Int16Array(Math.floor(wave.length / speed));
  for (let index = 0; index < pcm.length; index++) {
    const position = index * speed;
    const first = Math.floor(position);
    const mix = position - first;
    const value = wave[first] * (1-mix) + (wave[first+1] ?? wave[first]) * mix;
    pcm[index] = Math.round(Math.max(-1,Math.min(1,value * gain)) * 32767);
  }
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

export async function masterAudio(audio,preset) {
  if (preset === 'none' || !audio.samples.length) return audio;
  const {rate,samples} = audio;
  const context = new OfflineAudioContext(1,samples.length,rate);
  const source = context.createBufferSource();
  source.buffer = context.createBuffer(1,samples.length,rate);
  const input = source.buffer.getChannelData(0);
  for (let index=0;index<samples.length;index++) input[index] = samples[index]/32768;

  let node = source;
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
  const processed = (await context.startRendering()).getChannelData(0);
  let peak = 0;
  for (const sample of processed) peak = Math.max(peak,Math.abs(sample));
  const gain = peak > .0001 && preset === 'tiktok' ? 10**(-1/20)/peak : 1;
  const output = Int16Array.from(processed,sample => Math.round(Math.max(-1,Math.min(1,sample*gain))*32767));
  return {rate,samples:output};
}
