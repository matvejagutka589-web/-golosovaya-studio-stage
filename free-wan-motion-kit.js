// Real Wan 2.2 image-to-video preparation (not fake camera zoom).
// The renderer is a separate user-controlled GPU running local ComfyUI.
// This browser module makes a reproducible package with an input frame and
// OFFLINE API graph. It never contacts commercial image/video endpoints.
(function(global){
'use strict';
const MODEL='Wan2.2-TI2V-5B';
const SCHEMA='golosovaya-wan-motion-v1';
const safe=(s,n=350)=>String(s||'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
function actionHint(scene={},topic=''){
 const words=(String(scene.shot||'')+' '+String(scene.prompt||'')+' '+String(topic||'')).toLowerCase();
 if(/rocket|launch|ракет|старт косм|пламя|взлёт/.test(words))
  return 'The rocket rises steadily; bright engine flame pulses and rolling exhaust smoke spreads outward, sparks drift downward. The camera tracks its ascent without abrupt jumps.';
 if(/parachut|парашют|приземл|спуск/.test(words))
  return 'The parachute canopy gently ripples in the wind as the suspended figure descends, fabric and suspension lines move independently. Camera follows the descent smoothly.';
 if(/cockpit|capsule|cosmonaut|astronaut|скафандр|космонавт|кабина|портрет|person|face|лицо/.test(words))
  return 'The person breathes naturally, blinks once, subtly shifts gaze and turns their head a few degrees; clothing creases respond gently, tiny reflections move in the background. Camera remains nearly stationary.';
 if(/crowd|people|parade|толп|похорон|демонстрац|народ/.test(words))
  return 'Individual people naturally walk, turn heads, adjust their clothing and exchange glances. The background crowd moves independently. Slow handheld documentary camera movement.';
 if(/train|railway|station|поезд|вокзал|паровоз/.test(words))
  return 'The train begins moving along the tracks, wheels turn, steam and smoke drift with the wind, fabric and passengers move naturally. Side-follow camera move.';
 if(/street|city|urban|улиц|город|москв/.test(words))
  return 'Several pedestrians walk at distinct speeds while coats flutter in the breeze, traffic moves in the distance, shadows change softly. Smooth lateral dolly.';
 if(/document|newspaper|paper|письм|газет|документ/.test(words))
  return 'A hand carefully turns a paper page, edges flutter subtly and natural light shifts. The focus gently racks between foreground and background.';
 if(/earth|orbit|space|планет|орбит|космос/.test(words))
  return 'Cloud formations slowly move over the Earth, illuminated atmosphere shimmers, and the spacecraft changes orientation with physically coherent inertia.';
 return 'The main subject makes subtle natural physical movements and interacts with the scene; secondary objects move independently with believable inertia. A smooth, restrained cinematic camera move.';
}
function makePrompt(scene,topic){
 // The first frame already gives the AI a face, clothing and set. Describe
 // their APPEARANCE, not the famous person's name or an unrelated time era.
 // Ambiguous generic motion makes a 5B model freeze the scene or morph faces.
 const shot=safe(scene?.shot||'',280),visual=safe(scene?.prompt||'',330);
 const describe=safe([shot,visual&&visual!==shot?visual:''].filter(Boolean).join('. '),490)
  .replace(/\b(?:yuri|yury|yuriy|iosif|joseph|josef)\s+(?:gagarin|stalin)\b/gi,'the person')
  .replace(/\b(?:gagarin|stalin|гагарин(?:а|ым)?|сталин(?:а|ым)?)\b/gi,'the person')
  .replace(/\b(?:18|19|20)\d{2}\b/g,'the depicted historical era');
 return safe([
  'IMAGE-TO-VIDEO: The uploaded picture is frame ONE. Animate the visible contents only.',
  'Use actual physical subject motion, not a still image, digital pan or zoom.',
  'Visible subjects and framing: '+(describe||'Use only the people, objects and environment visible in the first frame')+'.',
  'ACTION OVER FOUR SECONDS: '+actionHint(scene,topic),
  'From the opening moment, animate body, fabric, hair, smoke, props, lights or environment as appropriate. The action should evolve smoothly and have a clear physical cause.',
  'One continuous take: stable camera position or measured cinematic dolly, no cuts, dissolves, surprise angle shifts or artificial zoom as substitute for subject movement.',
  'Identity LOCK: same facial features, same body proportions, same wardrobe, same number of people, unchanged background architecture, accurate object shapes.',
  'Natural momentum and small realistic secondary motions; no morphing, sudden acceleration, hallucinated objects or captions.',
  'Portrait 9:16 framing, realistic optics and temporal consistency. AI historical reconstruction, never original archive film.'
 ].join(' '),1600);
}
const NEGATIVE='frozen subject, static still, zoom-only effect, slideshow, warped faces, face morphing, incorrect anatomy, extra fingers, duplicate people, jitter, flicker, temporal instability, melting objects, unnatural limb motion, new text, subtitle, watermark, logo, oversaturation, heavy blur, cropped face';
function workflow({image='frame.jpg',prompt,seed=12345,width=704,height=1280,frames=97,steps=20}={}){
 if(!/^[\w-]{1,50}\.(?:jpe?g|png)$/i.test(image))throw Error('Bad source image');
 if(![704,480].includes(width)||![1280,864].includes(height)||(
   width===704&&height!==1280)||(width===480&&height!==864))
   throw Error('Wan portrait render must use a supported resolution');
 if(!Number.isSafeInteger(frames)||frames<49||frames>121||(frames-1)%4!==0)throw Error('Wan requires 4n+1 frames');
 if(!Number.isInteger(steps)||steps<12||steps>36)throw Error('Invalid sampling steps');
 if(!Number.isSafeInteger(seed)||seed<1||seed>2147483646)throw Error('Invalid seed');
 if(typeof prompt!=='string'||prompt.length<70||prompt.length>1600)throw Error('Empty or excessively long motion prompt');
 const node=(class_type,inputs)=>({class_type,inputs});
 return {
  '37':node('UNETLoader',{unet_name:'wan2.2_ti2v_5B_fp16.safetensors',weight_dtype:'default'}),
  '38':node('CLIPLoader',{clip_name:'umt5_xxl_fp8_e4m3fn_scaled.safetensors',type:'wan',device:'default'}),
  '39':node('VAELoader',{vae_name:'wan2.2_vae.safetensors'}),
  '56':node('LoadImage',{image}),
  '6':node('CLIPTextEncode',{clip:['38',0],text:prompt}),
  '7':node('CLIPTextEncode',{clip:['38',0],text:NEGATIVE}),
  '48':node('ModelSamplingSD3',{model:['37',0],shift:8}),
  '55':node('Wan22ImageToVideoLatent',{width,height,length:frames,batch_size:1,vae:['39',0],start_image:['56',0]}),
  '3':node('KSampler',{model:['48',0],positive:['6',0],negative:['7',0],latent_image:['55',0],seed,steps,cfg:5,sampler_name:'uni_pc',scheduler:'simple',denoise:1}),
  '8':node('VAEDecode',{samples:['3',0],vae:['39',0]}),
  '57':node('CreateVideo',{images:['8',0],fps:24,codec:'none',color_space:'sRGB',bit_depth:'auto'}),
  '58':node('SaveVideo',{video:['57',0],filename_prefix:'video/golosovaya_wan',format:'auto','format.codec':'auto'})
 };
}
function manifest(model,sceneIndex,format='jpg'){
 const index=Number(sceneIndex),concept=Number(model?.director),scene=model?.concepts?.[concept]?.scenes?.[index];
 if(!model||!/^[\w-]{10,80}$/.test(model.id||'')||!Number.isInteger(concept)||concept<0||concept>2||
    !Number.isInteger(index)||index<0||index>=10||!scene)throw Error('Сначала выбери сцену и проект Studio');
 if(!['jpg','png'].includes(format))throw Error('Unsupported first-frame image');
 const fingerprint=new TextEncoder().encode(model.id+'|'+concept+'|'+index+'|'+(scene.shot||'')+'|'+(scene.prompt||''));
 const hash=global.__studioGpuKit?.crc32?.(fingerprint);
 const seed=typeof hash==='number'?10000+hash%2147472000:100000+index*9511;
 return {schema:SCHEMA,model:MODEL,mode:'actual-image-to-video-diffusion',
  projectId:model.id,conceptIndex:concept,sceneIndex:index,
  inputFile:'scene-first-frame.'+format,outputFile:'animated-scene-'+String(index+1).padStart(2,'0')+'.mp4',
  prompt:makePrompt(scene,model.topic),seed,width:704,height:1280,frames:97,fps:24,steps:20,
  externalAIRequestsFromStudio:0,studioPaysGpu:false,automaticBillingEnabled:false,
  note:'Generative reconstruction. GPU not provided by Studio. Confirm visual accuracy before importing as reconstructed motion.'};
}
async function pack(model,index,frameBytes,format,runner){
 const m=manifest(model,index,format);
 if(!(frameBytes instanceof Uint8Array)||frameBytes.length<1000||frameBytes.length>2_000_000)
  throw Error('Кадр для Wan должен иметь размер от 1 КБ до 2 МБ. Уменьши разрешение локально.');
 if(typeof runner!=='string'||!runner.includes('ComfyUI')||runner.length<2000)
  throw Error('Проверенный локальный ComfyUI runner не загрузился');
 const graph=workflow({image:m.inputFile,prompt:m.prompt,seed:m.seed,width:m.width,height:m.height,frames:m.frames,steps:m.steps});
 const zip=global.__studioGpuKit?.zipFiles;
 if(typeof zip!=='function')throw Error('Встроенный бесплатный ZIP модуль не найден');
 const instructions='ГОЛОСОВАЯ STUDIO · WAN 2.2 IMAGE-TO-VIDEO\n\n'+
  'Это НАСТОЯЩАЯ AI анимация: сеть синтезирует новые кадры, а не двигает фото.\n'+
  'Studio не предоставляет GPU, не оплачивает GPU и не подключает платные API.\n'+
  'Нужны локальный ComfyUI и три открытых файла модели Wan 2.2 5B, VAE, UMT5.\n'+
  'Шаги:\n1. Запусти ComfyUI на собственной или разрешённой бесплатной GPU с локальным API 127.0.0.1:8188.\n'+
  '2. Распакуй ZIP, запусти python gpu-wan-runner.py\n'+
  '   Если явно разрешаешь три полноценных GPU-попытки: python gpu-wan-runner.py --candidates 3\n'+
  '   При трёх вариантах скрипт сохранит отдельные MP4 и отчёт, выберет технически лучший, но НЕ гарантирует красоту.\n'+
  '3. Скрипт загрузит стартовый кадр в ЛОКАЛЬНЫЙ ComfyUI и запустит workflow один раз.\n'+
  '4. Проверь animated-scene-XX.mp4 перед переносом назад в Studio.\n'+
  '5. В Studio загрузи MP4 и подтверди замену статичного кадра.\n'+
  'Для первого запуска ComfyUI должен быть установлен и настроен, видеокарта обязательна.\n'+
  'Оригиналы и лицензии сохраняются в Studio; AI анимация не является подлинной хроникой.\n'+
  'Никакого автоматического обращения в Comfy Cloud или платные сервисы нет.\n';
 const bytes=zip([
  ['motion-manifest.json',JSON.stringify(m,null,2)],
  ['wan22-api-workflow.json',JSON.stringify(graph,null,2)],
  [m.inputFile,frameBytes],
  ['gpu-wan-runner.py',runner],
  ['README.txt',instructions]
 ]);
 return {manifest:m,bytes,filename:'golosovaya-wan-motion-scene-'+String(index+1).padStart(2,'0')+'.zip'};
}
// V26: one bounded project package; each scene retains its own seed and graph.
function packBatch(model,entries,runner){
 if(!Array.isArray(entries)||entries.length<1||entries.length>10)throw Error('Выбери от 1 до 10 сцен');
 if(typeof runner!=='string'||!runner.includes('ComfyUI')||!runner.includes('def run_batch'))throw Error('Batch runner unavailable');
 const files=[],scenes=[],seen=new Set();
 for(const entry of entries){
  const {index,bytes,format}=entry;
  if(seen.has(index))throw Error('Повтор сцены');seen.add(index);
  const m=manifest(model,index,format);
  if(!(bytes instanceof Uint8Array)||bytes.length<1000||bytes.length>2_000_000)throw Error('Размер исходника должен быть 1 КБ–2 МБ');
  const prefix='scene-'+String(index+1).padStart(2,'0');
  const graph=workflow({image:m.inputFile,prompt:m.prompt,seed:m.seed,width:m.width,height:m.height,frames:m.frames,steps:m.steps});
  files.push([prefix+'-manifest.json',JSON.stringify(m)], [prefix+'-graph.json',JSON.stringify(graph)], [prefix+'.'+format,bytes]);
  scenes.push({index,prefix,format,outputFile:m.outputFile,sourceHash:entry.sourceHash||null});
 }
 const batch={schema:'golosovaya-wan-batch-v1',projectId:model.id,conceptIndex:Number(model.director),scenes,studioPaysGpu:false};
 files.push(['wan-batch.json',JSON.stringify(batch,null,2)],['gpu-wan-runner.py',runner]);
 return {bytes:global.__studioGpuKit.zipFiles(files,{batch:true}),manifest:batch,filename:'golosovaya-wan-project.zip'};
}
// V28: read only bounded, stored ZIP entries produced by the Colab notebook.
// No decompression, path extraction, or executable files are permitted.
function readResults(bytes,model){
 if(!(bytes instanceof Uint8Array)||bytes.length<22||bytes.length>128*1024*1024)throw Error('ZIP результатов должен быть до 128 МБ');
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=i=>d.getUint16(i,true),u32=i=>d.getUint32(i,true);
 const end=bytes.length-22;
 if(u32(end)!==0x06054b50||u16(end+4)||u16(end+6)||u16(end+20)||u16(end+8)!==u16(end+10))throw Error('Неверный ZIP');
 const count=u16(end+10),offset=u32(end+16),directorySize=u32(end+12);
 if(count<2||count>12||offset+directorySize!==end)throw Error('Неверный каталог ZIP');
 const files=new Map(),ranges=[];let at=offset;
 for(let j=0;j<count;j++){
  if(at+46>end||u32(at)!==0x02014b50)throw Error('Повреждённый каталог ZIP');
  const flags=u16(at+8),method=u16(at+10),crc=u32(at+16),length=u32(at+24),nameLen=u16(at+28),extra=u16(at+30),comment=u16(at+32),local=u32(at+42);
  if(flags&~0x800||method!==0||length!==u32(at+20)||length>24*1024*1024||at+46+nameLen+extra+comment>end||local+30>offset)throw Error('Недопустимый элемент ZIP');
  const name=new TextDecoder().decode(bytes.subarray(at+46,at+46+nameLen));
  if(!/^(?:animated-scene-(?:0[1-9]|10)\.mp4|wan-batch-report\.json|wan-batch\.json)$/.test(name)||files.has(name))throw Error('Неизвестный или повторный файл: '+name);
  if(u32(local)!==0x04034b50||u16(local+6)!==flags||u16(local+8)!==0||u32(local+14)!==crc||u32(local+18)!==length||u32(local+22)!==length)throw Error('Повреждённый локальный заголовок ZIP');
  const ln=u16(local+26),lx=u16(local+28),start=local+30+ln+lx;
  if(start+length>offset||new TextDecoder().decode(bytes.subarray(local+30,local+30+ln))!==name)throw Error('Некорректные данные ZIP');
  if(ranges.some(([a,b])=>local<b&&start+length>a))throw Error('Перекрытие элементов ZIP');
  ranges.push([local,start+length]);
  const data=bytes.subarray(start,start+length);
  if(global.__studioGpuKit.crc32(data)!==crc)throw Error('Контрольная сумма ZIP не совпала');
  files.set(name,data);at+=46+nameLen+extra+comment;
 }
 if(at!==end||!files.has('wan-batch.json'))throw Error('Отсутствует паспорт проекта. Создай новый пакет Studio.');
 const raw=files.get('wan-batch.json');if(raw.length>64000)throw Error('Слишком большой паспорт проекта');
 const m=JSON.parse(new TextDecoder().decode(raw));
 if(m.schema!=='golosovaya-wan-batch-v1'||m.projectId!==model.id||m.conceptIndex!==Number(model.director)||!Array.isArray(m.scenes)||m.scenes.length<1||m.scenes.length>10)throw Error('Архив относится к другому проекту');
 const seen=new Set(),results=[];
 for(const e of m.scenes){
  const i=e.index,name='animated-scene-'+String(i+1).padStart(2,'0')+'.mp4';
  if(!Number.isInteger(i)||i<0||i>=10||!model.concepts?.[model.director]?.scenes?.[i]||seen.has(i)||e.outputFile!==name||! /^[a-f0-9]{64}$/.test(e.sourceHash||''))throw Error('Некорректный паспорт сцены');
  seen.add(i);const data=files.get(name);
  if(data){if(data.length<5000||new TextDecoder().decode(data.subarray(4,8))!=='ftyp')throw Error('Неверный MP4 '+name);results.push({index:i,name,sourceHash:e.sourceHash,bytes:data});files.delete(name)}
 }
 if([...files.keys()].some(n=>n.endsWith('.mp4'))||!results.length)throw Error('Архив не содержит подходящих MP4');
 return results.sort((a,b)=>a.index-b.index);
}
global.__studioWanMotionKit=Object.freeze({manifest,makePrompt,actionHint,workflow,pack,packBatch,readResults});
})(window);
