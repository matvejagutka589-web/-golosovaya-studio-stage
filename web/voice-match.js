const legacyBands = [100,145,205,290,410,580,820,1160,1640,2320,3280,4640,6100,7600,9300,11100];
const bands = [85,108,137,174,221,280,356,453,575,730,927,1177,1495,1898,2410,3060,3885,4930,6000,7080,8180,9200,10200,11300];
const clamp = (value,min,max) => Math.max(min,Math.min(max,value));

function pitchFrames(wave,rate) {
  const stride = Math.max(1,Math.round(rate/4800));
  const periodRate = rate/stride;
  const length = Math.round(periodRate*.045);
  const shortest = Math.round(periodRate/380);
  const longest = Math.round(periodRate/70);
  const step = Math.round(rate*.04);
  const frame = new Float32Array(length);
  const output = [];
  for (let center=length*stride/2;center+length*stride/2<wave.length;center+=step) {
    const start = Math.floor(center-length*stride/2);
    let mean = 0;
    for (let i=0;i<length;i++) {
      let average = 0;
      for (let k=0;k<stride;k++) average += wave[start+i*stride+k];
      frame[i] = average/stride;
      mean += frame[i]/length;
    }
    let energy = 0;
    for (let i=0;i<length;i++) { frame[i]-=mean; energy+=frame[i]**2; }
    if (energy/length<.00005) continue;
    const scores = new Float32Array(longest+2);
    let maximum = 0;
    for (let lag=shortest-1;lag<=longest+1;lag++) {
      let cross=0,left=0,right=0;
      for (let i=lag;i<length;i++) { const a=frame[i],b=frame[i-lag]; cross+=a*b;left+=a*a;right+=b*b; }
      scores[lag]=cross/Math.sqrt(left*right+1e-12);
      if (lag>=shortest && lag<=longest) maximum=Math.max(maximum,scores[lag]);
    }
    if (maximum<.64) continue;
    for (let lag=shortest;lag<=longest;lag++) {
      const [before,score,after]=[scores[lag-1],scores[lag],scores[lag+1]];
      if (score<Math.max(.62,maximum*.88) || score<before || score<after) continue;
      const fraction=(before-after)/(2*(before-2*score+after)||1);
      output.push({center,f0:periodRate/(lag+clamp(fraction,-.5,.5))});
      break;
    }
  }
  return output;
}

function biquad(freq,rate,gain) {
  const w = 2*Math.PI*freq/rate;
  const cosine = Math.cos(w);
  const alpha = Math.sin(w)/(2*1.32);
  const amp = 10**(gain/40);
  const a0=1+alpha/amp;
  return [(1+alpha*amp)/a0,-2*cosine/a0,(1-alpha*amp)/a0,-2*cosine/a0,(1-alpha/amp)/a0];
}

function bandShape(wave,rate,centers = bands) {
  const powers = centers.map(freq => {
    if (freq >= rate*.48) return null;
    const omega=2*Math.PI*freq/rate;
    const alpha=Math.sin(omega)/(2*1.45);
    const gain=alpha/(1+alpha);
    const a1=-2*Math.cos(omega)/(1+alpha);
    const a2=(1-alpha)/(1+alpha);
    let x1=0,x2=0,y1=0,y2=0,energy=0;
    for(let i=0;i<wave.length;i++){
      const x=wave[i];
      const y=gain*(x-x2)-a1*y1-a2*y2;
      x2=x1;x1=x;y2=y1;y1=y;energy+=y*y;
    }
    return 10*Math.log10(energy/wave.length+1e-9);
  });
  const mid = powers.filter((value,index)=>centers[index]>=290 && centers[index]<=3300 && Number.isFinite(value));
  const mean = mid.reduce((total,value)=>total+value,0)/(mid.length||1);
  return powers.map(value=>value===null ? null : value-mean);
}

function median(values) {
  const ordered=values.slice().sort((a,b)=>a-b);
  return ordered[Math.floor(ordered.length/2)];
}

export function describeVoice(wave,rate) {
  const pitches=pitchFrames(wave,rate);
  return {bands:bandShape(wave,rate),f0:pitches.length>=4 ? median(pitches.map(frame=>frame.f0)) : null};
}

// Repositions analysis grains around the nearest period on confidently voiced material.
function shiftPitch(wave,rate,frames,ratio) {
  const output=new Float32Array(wave.length);
  const weights=new Float32Array(wave.length);
  const radius=Math.round(rate*.022);
  const step=Math.round(rate*.009);
  let index=0;
  for(let center=0;center<wave.length;center+=step){
    while(index+1<frames.length && Math.abs(frames[index+1].center-center)<Math.abs(frames[index].center-center)) index++;
    const voiced=frames[index] && Math.abs(frames[index].center-center)<rate*.028;
    const scale=voiced ? ratio : 1;
    const period=voiced ? rate/frames[index].f0 : 0;
    // Choose source phase near the previous grain in voiced regions.
    let origin=center;
    if(period && center>radius && center+radius<wave.length){
      let best=-Infinity;
      for(let offset=-Math.round(period/2);offset<=period/2;offset+=3){
        let cross=0,left=0,right=0;
        for(let i=-radius+step;i<-step;i+=5){
          const at=center+i;
          const a=output[at]/Math.max(weights[at],.001);
          const b=wave[Math.round(center+offset+i*scale)]||0;
          cross+=a*b;left+=a*a;right+=b*b;
        }
        const score=cross/Math.sqrt(left*right+1e-9)-.07*Math.abs(offset)/Math.max(1,period);
        if(score>best){best=score;origin=center+offset;}
      }
    }
    for(let i=-radius;i<=radius;i++){
      const at=center+i;
      if(at<0 || at>=wave.length) continue;
      const pos=origin+i*scale;
      const first=Math.floor(pos);
      const a=wave[first]||0,b=wave[first+1]||0;
      const weight=.5+.5*Math.cos(Math.PI*i/radius);
      output[at]+=(a+(b-a)*(pos-first))*weight;
      weights[at]+=weight;
    }
  }
  for(let i=0;i<wave.length;i++) output[i]=weights[i] ? output[i]/weights[i] : wave[i];
  return output;
}

export function matchVoice(wave,rate,reference) {
  if (!reference || wave.length<rate*.18) return wave;
  const found=reference.f0 ? pitchFrames(wave,rate) : [];
  const f0=found.length>=4 ? median(found.map(frame=>frame.f0)) : 0;
  const ratio=f0 ? clamp(reference.f0/f0,.84,1.19) : 1;
  const output=Math.abs(ratio-1)>.025 ? shiftPitch(wave,rate,found,ratio) : wave.slice();
  const centers=reference.bands?.length===bands.length ? bands : reference.bands?.length===legacyBands.length ? legacyBands : null;
  if (!centers) return output;
  const shape=bandShape(output,rate,centers);
  for(const [index,freq] of centers.entries()){
    if (!Number.isFinite(reference.bands[index]) || !Number.isFinite(shape[index]) || freq>=rate*.47) continue;
    const offset=clamp((reference.bands[index]-shape[index])*.32,-4.5,4.5);
    if(Math.abs(offset)<.35) continue;
    const [b0,b1,b2,a1,a2]=biquad(freq,rate,offset);
    let x1=0,x2=0,y1=0,y2=0;
    for(let i=0;i<output.length;i++){
      const x=output[i],y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;
      output[i]=y;x2=x1;x1=x;y2=y1;y1=y;
    }
  }
  let peak=0;
  for(const value of output)peak=Math.max(peak,Math.abs(value));
  if(peak>.96) for(let i=0;i<output.length;i++) output[i]*=.96/peak;
  return output;
}
