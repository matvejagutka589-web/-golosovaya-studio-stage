import {tagMatches,stripSpeechTags} from './speech-effects.js';
import {normalizeRussian} from './russian-text.js';
import {pronunciationRules,normalizedSpeech,speakerText,renderVerticalMp4} from './montage.js';
const get=id=>document.getElementById(id);
export function cleanScript(text){
 const tags=[];
 return text.replace(/[\uE000\uE001]/g,'').replace(/(\[[^\]\n]{1,60}\]|<[^>\n]{1,60}>)/g,tag=>{if(!(tagMatches(tag).some(match=>match[0]===tag)||/^\[[AB]\]$/i.test(tag)))return ' ';tags.push(tag);return '\uE000'+(tags.length-1)+'\uE001';})
 .replace(/https?:\/\/\S+|www\.\S+/gi,' ').replace(/#[\p{L}\p{N}_]+/gu,' ')
 .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u200d\ufe0f\u20e3]/gu,'')
 .replace(/[^\p{L}\p{M}\p{N}\s.,!?…%₽$€№/;:«»"'()—–\-\uE000\uE001]/gu,' ')
 .replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').replace(/\uE000(\d+)\uE001/g,(_,i)=>tags[Number(i)]).trim();
}
export function clickableWords(element,text,onWord){element.replaceChildren();for(const piece of text.split(/([\p{L}\p{M}]+(?:[-’'][\p{L}\p{M}]+)*)/gu)){if(!piece)continue;if(/^[\p{L}\p{M}]/u.test(piece)){const b=document.createElement('button');b.type='button';b.className='word-chip';b.textContent=piece;b.title='Как читать «'+piece+'»';b.addEventListener('click',()=>onWord(piece,b));element.append(b);}else element.append(document.createTextNode(piece));}}
export function initializeCreatorTools(editor){
 let correction;
 const dialog=get('word-dialog'),dictionary=get('pronunciation');
 function word(word,button,part){if(editor.busy())return;correction={word,part};get('word-original').value=word;get('word-reading').value=pronunciationRules(dictionary.value).get(word.toLowerCase())||word;get('word-regenerate').hidden=!part;get('word-status').textContent='';dialog.showModal();get('word-reading').focus();}
 editor.word=word;
 get('word-form').addEventListener('submit',event=>{event.preventDefault();const original=get('word-original').value.trim(),reading=get('word-reading').value.trim();if(!original||!reading||/[=\r\n]/.test(original+reading))return;const rules=pronunciationRules(dictionary.value);rules.set(original.toLowerCase(),reading);const source=[...rules].map(([a,b])=>a+' = '+b).join('\n');if(source.length>dictionary.maxLength){get('word-status').textContent='Словарь заполнен. Удали ненужные правила.';return;}dictionary.value=source;editor.saveDraft();const take=editor.take();if(take){take.dictionary=source;editor.changed();}dialog.close();if(event.submitter?.id==='word-regenerate'&&correction?.part)correction.part.querySelector('[data-regenerate]')?.click();});
 get('pronunciation-preview').addEventListener('click',()=>clickableWords(get('normalization-text'),normalizedSpeech(stripSpeechTags(get('script').value.replace(/^\s*\[[AB]\]\s*/gim,'')),pronunciationRules(dictionary.value)),word));
 get('clean-text').addEventListener('click',()=>{if(editor.busy())return;const script=get('script');script.value=cleanScript(script.value);script.dispatchEvent(new Event('input',{bubbles:true}));get('editor-tool-status').textContent='Текст очищен. Ремарки сохранены.';});
 get('paragraph-mode').addEventListener('change',()=>{editor.refreshParagraphs();editor.saveDraft();});
 let videoTask;
 get('cancel-video').addEventListener('click',()=>videoTask?.abort(new DOMException('Экспорт остановлен.','AbortError')));
 get('video-background').addEventListener('change',()=>{get('vertical-preview').dataset.background=get('video-background').value;});
 get('download-video').addEventListener('click',async()=>{const take=editor.take();if(!take||videoTask)return;const snapshot={...take,parts:take.parts.map(({variants,...part})=>({...part})),subtitleCues:take.subtitleCues?.map(cue=>({...cue}))};const controller=new AbortController();videoTask=controller;get('download-video').disabled=true;get('cancel-video').hidden=false;let lock;try{lock=await navigator.wakeLock?.request('screen').catch(()=>null);const audio=await editor.render(snapshot);const blob=await renderVerticalMp4(snapshot,audio,{background:get('video-background').value,style:get('subtitle-style').value,signal:controller.signal,onProgress:percent=>{get('video-status').textContent='Собираем MP4 · '+percent+'%';}});editor.download(blob,'golosovaya-vertical.mp4');get('video-status').textContent='MP4 готов · 720 × 1280, 24 кадра/с.';}catch(error){get('video-status').textContent=error.name==='AbortError'?'Экспорт остановлен.':error.message;}finally{await lock?.release().catch(()=>{});videoTask=undefined;get('download-video').disabled=false;get('cancel-video').hidden=true;}});
 window.addEventListener('account-change',()=>{videoTask?.abort();dialog.close();});
 return {word};
}
