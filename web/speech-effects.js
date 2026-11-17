const styles = {
  calm: {speed:.93,gain:.87},
  emphasis: {speed:.96,gain:1.17},
  dramatic: {speed:.94,gain:1.06},
  energetic: {speed:1.07,gain:1.09},
  whisper: {speed:.9,gain:1}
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

function whisperEffect(wave,rate) {
  const frame = Math.round(rate / 80) * 2;
  const hop = frame / 2;
  const order = 18;
  const output = new Float32Array(wave.length);
  const window = Float32Array.from({length:frame},(_,index) => .5-.5*Math.cos(2*Math.PI*index/(frame-1)));
  const segment = new Float32Array(frame);
  const noise = new Float32Array(frame);
  for (let start = -hop; start < wave.length; start += hop) {
    let energy = 0;
    for (let index = 0; index < frame; index++) {
      const position = start+index;
      const sample = wave[position] || 0;
      energy += sample*sample;
      segment[index] = (sample - .94*(wave[position-1] || 0)) * window[index];
    }
    if (energy/frame < 1e-7) continue;
    const correlations = new Float64Array(order+1);
    for (let lag = 0; lag <= order; lag++) {
      for (let index = lag; index < frame; index++) correlations[lag] += segment[index]*segment[index-lag];
    }
    let coefficients = Float64Array.of(1);
    let predictionError = Math.max(correlations[0],1e-7);
    for (let lag = 1; lag <= order; lag++) {
      let residual = correlations[lag];
      for (let index = 1; index < lag; index++) residual += coefficients[index]*correlations[lag-index];
      const reflection = Math.max(-.94,Math.min(.94,-residual/predictionError));
      const next = new Float64Array(lag+1);
      next[0] = 1;
      next[lag] = reflection;
      for (let index = 1; index < lag; index++) next[index] = coefficients[index] + reflection*coefficients[lag-index];
      coefficients = next;
      predictionError *= 1-reflection*reflection;
    }
    let previous = 0;
    let noiseEnergy = 0;
    for (let index = 0; index < frame; index++) {
      let value = Math.random()*2-1;
      for (let lag = 1; lag <= Math.min(order,index); lag++) value -= coefficients[lag]*noise[index-lag];
      noise[index] = value;
      previous = .62*previous + value;
      noiseEnergy += previous*previous;
      segment[index] = previous;
    }
    const gain = .48*Math.sqrt(energy/Math.max(noiseEnergy,1e-7));
    for (let index = 0; index < frame; index++) {
      if (start+index >= 0 && start+index < output.length) output[start+index] += segment[index]*window[index]*gain;
    }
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
