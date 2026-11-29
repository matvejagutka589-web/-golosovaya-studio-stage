import {voicesFor} from './library.js';
import {openCloudVoice} from './cloud-clone.js';
import {applyStyle,masterAudio} from './speech-effects.js';
import {makeWav} from './wav.js';
const get=id=>document.getElementById(id);
export function initializeAudition(){
 const choices=voicesFor('cloud').filter(voice=>!voice.custom);for(const id of ['audition-a','audition-b'])for(const voice of choices)get(id).add(new Option(voice.title,voice.id));get('audition-b').value='studio-premium';
 let urls=[],identities=[],controller,reference;
 const clear=()=>{for(const url of urls)URL.revokeObjectURL(url);urls=[];get('audition-track-a').pause();get('audition-track-b').pause();};
 for(const id of ['audition-track-a','audition-track-b'])get(id).addEventListener('play',()=>get(id==='audition-track-a'?'audition-track-b':'audition-track-a').pause());
 get('audition-reference').addEventListener('change',event=>{reference=event.target.files?.[0];if(reference?.size>15000000){reference=undefined;event.target.value='';get('audition-status').textContent='Для сравнения выбери аудио до 15 МБ.';}});
 get('audition-start').addEventListener('click',async()=>{
  controller?.abort();controller=new AbortController();clear();get('audition-result').hidden=true;get('audition-start').disabled=true;get('audition-status').textContent='Готовим два примера. Токены не расходуются…';
  try{
   const selected=[choices.find(voice=>voice.id===get('audition-a').value),choices.find(voice=>voice.id===get('audition-b').value)];
   if(!reference&&selected[0].id===selected[1].id)throw new Error('Для сравнения выбери два разных голоса.');
   const items=[];
   for(let index=0;index<2;index++){
    if(index===1&&reference){items.push({name:'Загруженный референс',blob:reference});continue;}
    const synthesize=await openCloudVoice(selected[index],controller.signal,{demo:true});const pcm=await synthesize('Когда поезд ушёл, на платформе стало тихо.',()=>{});const audio=await masterAudio({samples:applyStyle(pcm,24000),rate:24000},'studio',selected[index].studioTone);items.push({name:selected[index].title,blob:makeWav(audio)});
   }
   if(crypto.getRandomValues(new Uint8Array(1))[0]%2)items.reverse();identities=items.map(item=>item.name);urls=items.map(item=>URL.createObjectURL(item.blob));get('audition-track-a').src=urls[0];get('audition-track-b').src=urls[1];get('audition-result').hidden=false;get('audition-status').textContent='Сначала послушай. Названия раскроются после выбора.';
  }catch(error){get('audition-status').textContent=error.message;}finally{get('audition-start').disabled=false;}
 });
 document.querySelectorAll('[data-vote]').forEach(button=>button.addEventListener('click',()=>{if(!identities.length)return;const index=Number(button.dataset.vote);get('audition-status').textContent='A — '+identities[0]+'. B — '+identities[1]+'. '+(index<2?'Твой выбор: '+identities[index]+'.':'Оба варианта не подошли. Попробуй другую подачу.');try{const votes=JSON.parse(localStorage.getItem('golosovaya-auditions')||'[]');votes.push({at:Date.now(),voices:identities,choice:index});localStorage.setItem('golosovaya-auditions',JSON.stringify(votes.slice(-50)));}catch{}}));
}
