export function visemeTokens(text){
 const map={а:'aa',я:'aa',о:'O',ё:'O',у:'U',ю:'U',э:'E',е:'E',и:'I',ы:'I',й:'I',п:'PP',б:'PP',м:'PP',ф:'FF',в:'FF',т:'DD',д:'DD',к:'kk',г:'kk',х:'kk',ч:'CH',ш:'CH',щ:'CH',ж:'CH',ц:'SS',с:'SS',з:'SS',н:'nn',л:'nn',р:'RR'};
 const out=[];
 for(const c of String(text||'').toLowerCase().replace(/<[^>]*>/g,'')){
  if(map[c])out.push({v:map[c],w:'аяоёуюэеиы'.includes(c)?1.45:.8});
  else if(/[.!?,;:—–]/.test(c))out.push({v:null,w:.8});
  else if(/\s/.test(c)&&out.at(-1)?.v)out.push({v:null,w:.23});
 }
 return out;
}

export function buildAraVisemeTimeline(captions,duration){
 const cues=[];
 for(const c of Array.isArray(captions)?captions.slice(0,1000):[]){
  const start=Math.max(0,Number(c.start)),end=Math.min(duration,Number(c.end)),tokens=visemeTokens(c.text);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||!tokens.length)continue;
  const total=tokens.reduce((n,x)=>n+x.w,0);let pos=start;
  for(const x of tokens){const next=pos+(end-start)*x.w/total;cues.push({start:pos,end:next,v:x.v});pos=next;}
 }
 return cues.sort((a,b)=>a.start-b.start);
}

export function sampleAraVisemes(cues,t,energy){
 const clamp=x=>Math.max(0,Math.min(1,Number(x)||0)),e=clamp((energy-.035)/.65);
 if(e===0)return {jaw:0,press:0,pucker:0,stretch:0,weights:{},active:false};
 let lo=0,hi=cues.length;
 while(lo<hi){const mid=(lo+hi)>>1;if(cues[mid].start<=t)lo=mid+1;else hi=mid;}
 const i=lo-1,c=cues[i];
 if(!c||t>=c.end)return {jaw:.40*e,press:0,pucker:0,stretch:0,weights:{},active:true};
 const weights={};let primary=0;
 for(let j=Math.max(0,i-1);j<=Math.min(cues.length-1,i+1);j++){
  const x=cues[j];if(!x.v)continue;
  const fade=Math.min(.045,(x.end-x.start)*.35),a=clamp((t-x.start+fade)/Math.max(.001,2*fade)),b=clamp((x.end+fade-t)/Math.max(.001,2*fade));
  const w=Math.min(a,b);weights[x.v]=(weights[x.v]||0)+w;primary+=w;
 }
 const factor=.72*Math.pow(e,.65)/Math.max(1,primary);
 for(const k of Object.keys(weights))weights[k]*=factor;
 const sum=(...keys)=>keys.reduce((s,k)=>s+(weights[k]||0),0);
 const closed=sum('PP'),rounded=sum('O','U'),spread=sum('I','E'),open=sum('aa','O','E');
 const jaw=clamp(e*(c.v?.length?.2:.1)+.35*open+.09*rounded-.65*closed)*.85;
 return {jaw,press:Math.min(.55,closed*.70),pucker:Math.min(.48,rounded*.62),stretch:Math.min(.38,spread*.5),weights,active:true};
}

export function araFaceChannels(base,speech,emotion,index){
 const clamp=x=>Math.max(0,Math.min(1,Number(x)||0)),c={};
 for(const [k,v] of Object.entries(base||{}))c[k]=clamp(v)*.48;
 const p={happy:{mouthSmile:.37,eyeSquintLeft:.15,eyeSquintRight:.15,browOuterUpLeft:.10,browOuterUpRight:.10},sad:{mouthFrown:.32,browInnerUp:.38,browDownLeft:.08,browDownRight:.08},angry:{browDownLeft:.44,browDownRight:.44,noseSneerLeft:.15,noseSneerRight:.15,eyeSquintLeft:.12,eyeSquintRight:.12},surprise:{browInnerUp:.38,browOuterUpLeft:.30,browOuterUpRight:.30,eyeWideLeft:.36,eyeWideRight:.36},fear:{browInnerUp:.40,eyeWideLeft:.30,eyeWideRight:.30,mouthFrown:.18},neutral:{}}[emotion]||{};
 for(const [k,v] of Object.entries(p))c[k]=Math.max(c[k]||0,v*(index===0?1:.45));
 c.eyeBlinkLeft=clamp(base?.eyeBlinkLeft);c.eyeBlinkRight=clamp(base?.eyeBlinkRight);
 for(const side of ['Left','Right'])c['eyeWide'+side]=(c['eyeWide'+side]||0)*(1-c['eyeBlink'+side]);
 c.jawOpen=index===0?speech.jaw:0;c.mouthPress=index===0?speech.press:0;c.mouthPucker=index===0?speech.pucker:0;c.mouthStretch=index===0?speech.stretch:0;c.mouthUpperUp=0;
 for(const k of ['mouthSmile','mouthFrown'])c[k]=(c[k]||0)*(speech.active&&index===0?.55:1);
 return c;
}

export function applyAraActing(root,frame,speech,emotion,index){
 const c=araFaceChannels(frame.channels,speech,emotion,index),clamp=x=>Math.max(0,Math.min(1,Number(x)||0));let count=0;
 root.traverse(o=>{if(!o.morphTargetDictionary||!o.morphTargetInfluences)return;for(const [name,i] of Object.entries(o.morphTargetDictionary)){let v=c[name];if(name.startsWith('viseme_'))v=index===0?speech.weights[name.slice(7)]||0:0;else if(name==='mouthSmile'||name==='mouthFrown')v=Math.max(v||0,((c[name+'Left']||0)+(c[name+'Right']||0))*.5*(speech.active&&index===0?.55:1));o.morphTargetInfluences[i]=clamp(v);count++;}});
 return count;
}
