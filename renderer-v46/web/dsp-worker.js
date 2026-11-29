import {analyzeLoudness,deEss} from './audio-metrics.js';
self.onmessage=({data})=>{try{const samples=data.deEss?deEss(data.samples,data.rate):data.samples;self.postMessage({samples,metrics:analyzeLoudness(samples,data.rate)},[samples.buffer]);}catch(error){self.postMessage({error:error.message});}};
