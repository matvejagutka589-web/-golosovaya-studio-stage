// Companion module for the EXISTING original Golosovaya voice app.
// To activate it, the original site's web/studio.js must import and call this.
// It never transfers audio in a normal session: only links issued by Studio
// contain a ten-minute, one-use ticket. No cloud inference or API key.
const RECEIVER='https://studio-ffmpeg-production.up.railway.app/api/video/voice-handoff/complete';
export function setupStudioVoiceHandoff(){
 const parameters=new URLSearchParams(location.hash.slice(1));
 const ticket=parameters.get('studioTicket')||'';
 const script=String(parameters.get('studioScript')||'').slice(0,5000);
 if(!/^[a-f0-9]{64}$/.test(ticket))return {enabled:false,offer:async()=>false};
 // Keep secrets and project text out of browser history, Referrer and screenshots.
 history.replaceState(null,'',location.pathname+location.search);
 let state='ready',cached=null;
 const notice=document.createElement('p');
 notice.setAttribute('role','status');
 notice.style.cssText='margin:12px 0;padding:11px;border-radius:9px;background:#1c3223;color:#dbf4d9;line-height:1.5;font-size:13px';
 notice.textContent='Studio подключена: после озвучки дорожка автоматически отправится в монтаж.';
 const generate=document.getElementById('generate');
 generate?.parentNode?.append(notice);
 const editor=document.getElementById('script');
 if(editor&&script){
  editor.value=script;
  editor.dispatchEvent(new Event('input',{bubbles:true}));
 }
 const retry=document.createElement('button');
 retry.type='button';retry.textContent='↻ Повторить отправку в Studio';
 retry.hidden=true;retry.style.margin='8px';
 generate?.parentNode?.append(retry);
 async function offer(blob,{manual=false}={}){
  if(state==='done'||state==='sending'||!blob)return false;
  if(state==='failed'&&!manual)return false;
  cached=blob;
  if(blob.size<80||blob.size>40*1024*1024){
   state='failed';notice.textContent='Аудиофайл не подходит для передачи (до 40 МБ).';
   retry.hidden=false;return false;
  }
  state='sending';retry.hidden=true;
  notice.textContent='Передаём готовую качественную озвучку в Studio…';
  try{
   const response=await fetch(RECEIVER,{
    method:'POST',headers:{'X-Voice-Handoff':ticket,'Content-Type':'audio/wav'},
    body:blob,credentials:'omit',cache:'no-store',redirect:'error',
    signal:AbortSignal.timeout(45000)
   });
   const result=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(result.error||'HTTP '+response.status);
   state='done';cached=null;
   notice.textContent='✓ Голос отправлен в Studio ('+Number(result.duration).toFixed(1)+' сек.). Вернись в Studio: монтаж продолжится, если ты включил автоматический запуск.';
   return true;
  }catch(error){
   state='failed';retry.hidden=false;
   notice.textContent='Не удалось передать озвучку: '+String(error?.message||error).slice(0,180)+'. Нажми «Повторить».';
   return false;
  }
 }
 retry.addEventListener('click',()=>offer(cached,{manual:true}));
 return {enabled:true,offer,status:()=>state};
}
