import {mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {renderOriginalIllustration} from '../free-illustration.mjs';
const dir=path.resolve('art-preview');await mkdir(dir,{recursive:true});
const hints=[
 'Empty Vostok spacecraft capsule','Cosmonaut portrait',
 'Vostok rocket launch','Earth orbit',
 'Spacecraft fiery reentry','Cockpit interior inside Vostok spacecraft',
 'Cosmonaut parachute descent','Earth seen from outer space'
];
const metrics=[];
for(let i=0;i<8;i++){
 const file=path.join(dir,'scene-'+String(i).padStart(2,'0')+'.png');
 const info=await renderOriginalIllustration({topic:'Юрий Гагарин космос',hint:hints[i],
  index:i,outputPath:file});
 metrics.push({scene:i+1,kind:info.kind,bytes:info.bytes});
}
const args=['-hide_banner','-y','-loglevel','error','-framerate','1','-i',path.join(dir,'scene-%02d.png'),
 '-vf','scale=360:640,tile=4x2','-frames:v','1','-update','1',path.join(dir,'contact-sheet.png')];
const r=spawnSync('ffmpeg',args,{timeout:30000});
if(r.status!==0)throw Error('Contact sheet failed: '+r.stderr.toString().slice(-300));
console.log(JSON.stringify({result:'success',scenes:metrics,contactSheet:'contact-sheet.png'}));
