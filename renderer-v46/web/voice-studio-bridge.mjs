// Install on the original voice app's own origin, not as a remote script.
const VOICE_ORIGIN='https://golosovaya-studio.radiantplover16.chatgpt.site';
const STUDIO_ORIGIN='https://studio-ffmpeg-production.up.railway.app';
const TOKEN=/^[a-f0-9]{64}$/;
export function parseRequest(hash,origin){
 if(origin!==VOICE_ORIGIN)return null;
 const p=new URLSearchParams(String(hash||'').replace(/^#/,''));
 const ticket=p.get('studioTicket')||'';
 if(!TOKEN.test(ticket)||p.getAll('studioTicket').length!==1)return null;
 return {ticket,script:(p.get('studioScript')||'').slice(0,5000),mode:p.get('studioMode')==='motion'?'motion':'project'};
}
export function encodePCM(track){
 const rate=Number(track?.rate),samples=track?.samples;
 if(!Number.isInteger(rate)||rate<8000||rate>96000||!(samples instanceof Int16Array)||samples.length<1||samples.length/rate>300)throw Error('Некорректная PCM-дорожка');
 const size=samples.length*2,header=new Uint8Array(44),v=new DataView(header.buffer);
 const word=(at,value)=>{for(let i=0;i<value.length;i++)header[at+i]=value.charCodeAt(i);};
 word(0,'RIFF');v.setUint32(4,size+36,true);word(8,'WAVE');word(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);word(36,'data');v.setUint32(40,size,true);
 const pcm=new Uint8Array(size),pv=new DataView(pcm.buffer);for(let i=0;i<samples.length;i++)pv.setInt16(i*2,samples[i],true);
 return new Blob([header,pcm],{type:'audio/wav'});
}
export function createBridge({request,send=globalThis.fetch,note=()=>{}}={}){
 let state=request&&TOKEN.test(request.ticket)?'ready':'disabled';
 const mode=request?.mode==='motion'?'motion':'project',max=mode==='motion'?38e6:40*1024*1024;
 async function transfer(track){
  if(state!=='ready')return {ok:false,state};
  let blob;
  try{
   if(track instanceof Blob)blob=track;
   else {const seconds=track?.samples?.length/track?.rate;if(!Number.isFinite(seconds)||seconds<(mode==='motion'?6:.5)||seconds>(mode==='motion'?60:300))throw Error('Длительность озвучки не подходит для Studio');blob=encodePCM(track);}
   if(blob.size<80||blob.size>max)throw Error('Размер файла вне допустимого диапазона');
  }catch(e){note(String(e.message));return {ok:false,state};}
  state='sending';note('Передаём готовую озвучку в Studio…');
  try{
   const response=await send(STUDIO_ORIGIN+'/api/video/voice-handoff/complete',{method:'POST',headers:{'X-Voice-Handoff':request.ticket,'Content-Type':blob.type||'application/octet-stream'},body:blob,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
   const data=await response.json().catch(()=>({}));
   if(!response.ok){state=response.status===401?'expired':'ready';note(data.error||'Передача не удалась: '+response.status);return {ok:false,state};}
   if(data.ok!==true){state='ready';note('Studio не подтвердила сохранение');return {ok:false,state};}
   state='sent';note('Озвучка передана. Вернись в Studio.');return {ok:true,state,duration:data.duration};
  }catch(e){state='ready';note('Не удалось передать звук. Можно повторить.');return {ok:false,state};}
 }
 return {transfer,get state(){return state;},get script(){return request?.script||'';}};
}
export function installVoiceStudioBridge({setScript,note=()=>{},location=globalThis.location,history=globalThis.history,send=globalThis.fetch}={}){
 const request=parseRequest(location?.hash,location?.origin);
 if(request){const params=new URLSearchParams(location.hash.slice(1));for(const k of ['studioTicket','studioScript','studioMode'])params.delete(k);history.replaceState(null,'',location.pathname+location.search+(params.toString()?'#'+params.toString():''));if(request.script)setScript?.(request.script);}
 return createBridge({request,send,note});
}
