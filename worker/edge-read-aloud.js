// Protocol and v2 digest reference: https://github.com/rany2/edge-tts/pull/492
const clientToken = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const initial = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
const prefixState = [0xfd9fbea2,0x91243ce7,0xbe499094,0xcd2e1e0a,0x6c006f49,0x04bd35ab,0xfeb0a7e4,0x03effbd2];
const prefixWords = [0xeb24bf9e,0x1558691f,0xa0c09ee2,0x0cfa32ba,0xa622ee8c,0xd1dd9491,0xc0dd25a0,0xf9e70ab6,0xf0c31573,0x7058ce4e,0x7188e606,0x00e5ab33,0xd258b060,0x72766564];
const roundKeys = [
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
];
const coefficients = [
  [0xe82e91b1,0xb32700d0],[0x44de24c6,0x88dff51d],[0x3beb65bc,0x29514038],
  [0xc89c5933,0xb328cbdf],[0x8d1ec211,0xd405b4d5],[0x314ef5d5,0x26e55f3c],
  [0xe92491b1,0x607801c6],[0xf0a5b9d5,0x82b2c1fb],[0x06064cf3,0xfa51a3da],
  [0xda79fa60,0x207cc464],[0xbed20560,0x3c3c74f3],[0x89f9c9f8,0xd2d14b61],
  [0x35fa38c6,0xbb04a2c1],[0xcb49e3c6,0xc5626167]
];
const rotate = (word,amount) => (word >>> amount) | (word << (32-amount));
const sigma0 = word => (rotate(word,7)^rotate(word,18)^(word>>>3))>>>0;
const sigma1 = word => (rotate(word,17)^rotate(word,19)^(word>>>10))>>>0;
const mul = Math.imul;
const hex = bytes => Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('').toUpperCase();

function compress(state,words,start) {
  let [a,b,c,d,e,f,g,h] = state;
  for(let i=start;i<64;i++){
    const constant = start===14 && i===14 ? 0xc9dc06a7 : roundKeys[i];
    const choice = (g^(e&(f^g)))>>>0;
    const majority = ((a&b)|(c&(a|b)))>>>0;
    const first = h+((rotate(e,6)^rotate(e,11)^rotate(e,25))>>>0)+choice+constant+words[i];
    const second = ((rotate(a,2)^rotate(a,13)^rotate(a,22))>>>0)+majority;
    [a,b,c,d,e,f,g,h]=[(first+second)>>>0,a,b,c,(d+first)>>>0,e,f,g];
  }
  return [a,b,c,d,e,f,g,h];
}

function expand(words,start) {
  for(let i=start;i<64;i++) words[i]=sigma1(words[i-2])+words[i-7]+sigma0(words[i-15])+words[i-16];
}

function digest(data) {
  const schedule = new Uint32Array(64);
  const view = new DataView(data.buffer);
  schedule[14] = view.getUint32(0)>>>8;
  schedule[15] = view.getUint32(3);
  for(let i=16;i<30;i++){
    let word = prefixWords[i-16]+((sigma1(schedule[i-2])^(i===16?0x000b92c0:0))>>>0);
    if(i>=21)word+=schedule[i-7];
    if(i>=29)word+=(sigma0(schedule[i-15])^0x059c0b80)>>>0;
    schedule[i]=word;
  }
  schedule[30]=sigma1(schedule[28])+schedule[23]+sigma0(schedule[15])+schedule[14]+0xc9dc06a7-roundKeys[14];
  expand(schedule,31);
  let state=compress(prefixState,schedule,14).map((word,i)=>(word+initial[i])>>>0);
  const total=57+data.length;
  const padded=new Uint8Array(Math.ceil((total+9)/64)*64-64);
  padded.set(data.subarray(7));
  padded[data.length-7]=128;
  const block=new DataView(padded.buffer);
  block.setUint32(padded.length-4,total*8);
  for(let offset=0;offset<padded.length;offset+=64){
    for(let i=0;i<16;i++)schedule[i]=block.getUint32(offset+i*4);
    expand(schedule,16);
    state=compress(state,schedule,0).map((word,i)=>(word+state[i])>>>0);
  }
  const bytes=new Uint8Array(32);
  const output=new DataView(bytes.buffer);
  state.forEach((word,i)=>output.setUint32(i*4,word));
  return bytes;
}

function checksum(data,hash) {
  const words=new Uint8Array(Math.ceil((data.length+1)/8)*8);
  words.set(data,1);
  const input=new DataView(words.buffer);
  const digestView=new DataView(hash.buffer);
  const keys=[digestView.getUint32(0,true)|1,digestView.getUint32(4,true)|1];
  const factors=keys.map(key=>mul(key,0x82893933));
  const entries=coefficients.map(([coefficient,offset],i)=>[mul(coefficient,factors[i%2]),offset]);
  for(let offset=0;offset<words.length;offset+=4){
    const word=input.getUint32(offset,true);
    const odd=Boolean(offset&4);
    const value=mul(word,keys[Number(odd)])+(offset===0?mul(0xf2f90b1a,factors[0]):0);
    const rotation=mul(rotate(word,16),odd?0xc31713db:0xef0569fb)+(offset===0?0x0b1a0000:0);
    entries.push([value,rotation]);
  }
  let sum=0,last=0,state=0,acc=0;
  for(let i=0;i<entries.length;i+=2){
    const [[left,a],[right,b]]=entries.slice(i,i+2);
    const first=mul(rotate(a+left,16),0x76f50f34);
    const second=mul(rotate(b+right,16),0x1881ce3c);
    last=mul(rotate(second,16),0x35bd1ec9)+second;
    sum=(sum+mul(rotate(first,16),0xc3efea97)+first+last)|0;
    state=mul(rotate(mul(state,keys[0])+left,16),0xcf98b111);
    for(const key of [0x87085b9f,0x12ceb96d,0x257e1d83])state=mul(rotate(state,16),key);
    acc=(acc+state)|0;
    state=mul(rotate(mul(state,keys[1])+right,16),0xa27416f5);
    state=mul(rotate(state,16),0xd38396ff);
    state=mul(rotate(mul(rotate(state,16),0x7c932b89),16),0xbfa49f69);
    acc=(acc+state)|0;
  }
  const bytes=new Uint8Array(8);
  const output=new DataView(bytes.buffer);
  output.setUint32(0,last^state,true);
  output.setUint32(4,sum^acc,true);
  return bytes;
}

export function tokenForTime(time = Date.now()) {
  const seconds=BigInt(Math.floor(time/1000))+11644473600n;
  const ticks=(seconds-seconds%300n)*10000000n;
  const data=new TextEncoder().encode(String(ticks)+clientToken);
  const hash=digest(data);
  return hex(checksum(data,hash))+'-'+hex(hash);
}

export async function readAloud(ssml,signal,{alternate=false}={}) {
  const url=new URL(alternate
    ? 'https://api.msedgeservices.com/tts/cognitiveservices/websocket/v1'
    : 'https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1');
  url.search=new URLSearchParams({
    [alternate?'Ocp-Apim-Subscription-Key':'TrustedClientToken']:clientToken,
    'Sec-MS-GEC':tokenForTime(),'Sec-MS-GEC-Version':'2-155.0.4283.45',
    ConnectionId:crypto.randomUUID().replaceAll('-','')
  });
  if(signal.aborted)throw signal.reason;
  const upstream=await fetch(url.href,{headers:{
    Upgrade:'websocket',Origin:'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
    'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0',
    'Accept-Language':'ru-RU,ru;q=0.9,en;q=0.8',Cookie:'muid='+crypto.randomUUID().replaceAll('-','').toUpperCase()+';'
  },signal,redirect:'manual'});
  if(!upstream.webSocket){
    await upstream.body?.cancel();
    throw new Error('Read Aloud HTTP '+upstream.status);
  }
  const socket=upstream.webSocket;
  return new Promise((resolve,reject)=>{
    const chunks=[];
    let size=0;
    let finished=false;
    let receiving=Promise.resolve();
    let lastPath='none';
    const cleanup=error=>{
      if(finished)return;
      finished=true;
      signal.removeEventListener('abort',onAbort);
      try{ socket.close(1000,'Complete'); }catch{}
      if(error || !size)reject(error || new Error('Empty audio'));
      else resolve(new Blob(chunks,{type:'audio/mpeg'}));
    };
    const onAbort=()=>cleanup(signal.reason);
    if('binaryType' in socket)socket.binaryType='arraybuffer';
    socket.addEventListener('message',({data})=>{
      receiving=receiving.then(async ()=>{
        if(finished)return;
        if(typeof data==='string'){
          lastPath=/^Path:\s*([a-z.]+)\s*$/mi.exec(data)?.[1] || 'unknown';
          if(lastPath==='turn.end')cleanup();
          return;
        }
        const bytes=data instanceof Blob ? await data.arrayBuffer() : data;
        if(!(bytes instanceof ArrayBuffer) || bytes.byteLength<2)return;
        const start=2+new DataView(bytes).getUint16(0);
        if(start>=bytes.byteLength)return;
        const header=new TextDecoder().decode(new Uint8Array(bytes,2,start-2));
        if(!/^Path:\s*audio\s*$/mi.test(header))return;
        const frame=new Uint8Array(bytes,start);
        size+=frame.length;
        if(size>2*1024*1024)cleanup(new Error('Audio limit exceeded'));
        else chunks.push(frame);
      }).catch(()=>cleanup(new Error('Audio frame unreadable')));
    });
    socket.addEventListener('error',()=>cleanup(new Error('Read Aloud connection error')));
    socket.addEventListener('close',event=>{
      receiving.then(()=>{
        const error=new Error('Read Aloud closed '+event.code+' after '+lastPath+' ('+size+' bytes)');
        error.retryable=event.code===1006 && !size;
        cleanup(error);
      });
    });
    signal.addEventListener('abort',onAbort,{once:true});
    try{
      if(signal.aborted)throw signal.reason;
      socket.accept();
      const date=new Date();
      const timestamp=date.toUTCString().replace(/^(\w+), (\d{2}) (\w+) (\d{4}) (\S+) GMT$/,'$1 $3 $2 $4 $5 GMT+0000 (Coordinated Universal Time)');
      const requestId=alternate ? url.searchParams.get('ConnectionId') : crypto.randomUUID().replaceAll('-','');
      const config={context:{synthesis:{audio:{metadataoptions:{sentenceBoundaryEnabled:'true',wordBoundaryEnabled:'false'},outputFormat:'audio-24khz-48kbitrate-mono-mp3'}}}};
      socket.send('X-Timestamp:'+timestamp+'\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n'+JSON.stringify(config)+'\r\n');
      socket.send('X-RequestId:'+requestId+'\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:'+timestamp+(alternate?'':'Z')+'\r\nPath:ssml\r\n\r\n'+ssml);
    }catch(error){ cleanup(error); }
  });
}
