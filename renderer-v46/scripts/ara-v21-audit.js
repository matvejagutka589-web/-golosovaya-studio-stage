function createAraAudit(film,count,fps,resume=null){
 if(!film||!Number.isInteger(count)||count<1||!Number.isFinite(fps)||fps<=0)throw Error('Ara audit invalid spec');
 const expected=Array(film.beats.length).fill(0);
 for(let i=0;i<count;i++){const b=film.beats.find(b=>i/fps<b.end)||film.beats.at(-1);expected[b.index]++;}
 const rows=film.beats.map((b,i)=>({episode:i,environment:b.environment,cast:b.cast.slice(),motions:b.motions.slice(),camera:b.camera,expected:expected[i],frames:0,cameraWarnings:0,blockedTravelFrames:0}));
 let checked=0;
 if(resume){
  if(resume.version!==21||resume.count!==count||resume.fps!==fps||!Number.isInteger(resume.checked)||resume.checked<0||resume.checked>count||!Array.isArray(resume.episodes)||resume.episodes.length!==rows.length)throw Error('Ara audit incompatible checkpoint');
  let left=resume.checked;
  for(let i=0;i<rows.length;i++){
   const a=resume.episodes[i],b=rows[i],n=Math.min(left,b.expected);left-=n;
   if(a.episode!==i||a.environment!==b.environment||JSON.stringify(a.cast)!==JSON.stringify(b.cast)||JSON.stringify(a.motions)!==JSON.stringify(b.motions)||a.camera!==b.camera||a.expected!==b.expected||a.frames!==n||![a.cameraWarnings,a.blockedTravelFrames].every(v=>Number.isInteger(v)&&v>=0&&v<=n))throw Error('Ara audit damaged checkpoint');
   b.frames=n;b.cameraWarnings=a.cameraWarnings;b.blockedTravelFrames=a.blockedTravelFrames;
  }
  checked=resume.checked;
 }
 return {record(i,p){
  if(i!==checked||i>=count||!p||p.renderer!=='three-ara-pilot-v1'||!Number.isFinite(p.time)||Math.abs(p.time-i/fps)>.00001)throw Error('Ara audit frame sequence');
  const beat=film.beats.find(b=>i/fps<b.end)||film.beats.at(-1),b=rows[beat.index];
  if(p.episode!==b.episode||p.environmentId!==b.environment||p.cameraMode!==b.camera||JSON.stringify(p.actors)!==JSON.stringify(b.cast)||JSON.stringify(p.motions)!==JSON.stringify(b.motions)||!(p.triangles>0))throw Error('Ara audit scene mismatch');
  b.frames++;checked++;if(p.cameraAccepted!==true)b.cameraWarnings++;
  if(Array.isArray(p.travel)&&p.travel.some(v=>v?.blocked))b.blockedTravelFrames++;
 },snapshot(){return {version:21,count,fps,checked,complete:checked===count,episodes:rows.map(b=>({...b,cast:b.cast.slice(),motions:b.motions.slice()}))};}};
}
