export function validateAraFilm(film,duration){
 if(!film||film.version!==14||!Number.isFinite(duration)||duration<6||duration>60||Math.abs(film.duration-duration)>.001||!Array.isArray(film.beats)||film.beats.length<1||film.beats.length>20)throw Error('Ara film: invalid timeline');
 let end=0;
 for(const [i,b] of film.beats.entries()){
  if(b.index!==i||!Number.isFinite(b.start)||!Number.isFinite(b.end)||Math.abs(b.start-end)>.0001||b.end<=b.start||!Array.isArray(b.cast)||b.cast.length!==2||!Array.isArray(b.motions)||b.motions.length!==2||![...b.cast,...b.motions,b.environment].every(x=>typeof x==='string'&&/^[a-z0-9_-]{1,100}$/.test(x))||!['auto','wide','medium','portrait'].includes(b.camera))throw Error('Ara film: invalid episode '+(i+1));
  end=b.end;
 }
 if(Math.abs(end-duration)>.001)throw Error('Ara film: incomplete timeline');
 return film;
}

export function araFilmBeat(film,t){
 if(!Number.isFinite(t)||t<0||t>film.duration+.001)throw Error('Ara film: invalid frame time');
 return film.beats.find(b=>t<b.end)||film.beats.at(-1);
}

export function araSelectionKey(b){return JSON.stringify([b.cast,b.motions,b.environment,b.camera]);}

export function araProofMatches(p,b,t){
 return !!p&&p.renderer==='three-ara-pilot-v1'&&p.actors?.join(',')===b.cast.join(',')&&p.motions?.join(',')===b.motions.join(',')&&p.environmentId===b.environment&&p.cameraMode===b.camera&&p.episode===b.index&&Number.isFinite(p.time)&&Math.abs(p.time-t)<.00001&&p.triangles>0;
}
