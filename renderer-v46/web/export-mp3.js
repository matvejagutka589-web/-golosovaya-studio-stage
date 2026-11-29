self.onmessage = ({data: {samples, rate}}) => {
  try {
    importScripts('./engine/lame.min.js');
    const encoder = new self.lamejs.Mp3Encoder(1, rate, 96);
    const chunks = [];
    for (let index = 0; index < samples.length; index += 1152) {
      const frame = encoder.encodeBuffer(samples.subarray(index, index + 1152));
      if (frame.length) chunks.push(frame);
    }
    const last = encoder.flush();
    if (last.length) chunks.push(last);
    self.postMessage(new Blob(chunks, {type: 'audio/mpeg'}));
  } catch {
    self.postMessage(null);
  }
};
