// Optional, CC0 Poly Haven maps. Download at image build time only.
import {mkdir,writeFile,rename,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const catalog=[{"kind":"wood-floor","id":"wood_floor","meters":1.7},{"kind":"concrete-floor","id":"concrete_floor","meters":2.1},{"kind":"masonry","id":"brick_wall_001","meters":2},{"kind":"plaster","id":"painted_plaster_wall","meters":2}];
const root='studio-assets/materials';await mkdir(root,{recursive:true});
const manifest={source:'https://polyhaven.com',license:'CC0-1.0',resolution:'1k',materials:[],errors:[]};
const curl=(url,limit)=>execFileSync('curl',['--fail','--silent','--show-error','--location','--proto','=https','--proto-redir','=https','--connect-timeout','8','--max-time','25','--max-filesize',String(limit),'-A','GolosovayaStudio/1.0 (build-time CC0 textures)',url],{maxBuffer:limit+65536});
for(const item of catalog){
 const written=[];
 try{
  const data=JSON.parse(curl('https://api.polyhaven.com/files/'+item.id,2*1024*1024).toString('utf8'));
  const maps={};
  for(const channel of ['diff','rough']){
   const entry=data[channel]?.['1k']?.jpg;
   if(!entry?.url||!entry?.md5||!Number.isSafeInteger(entry.size)||entry.size<100||entry.size>2*1024*1024)throw Error('Invalid map '+channel);
   const url=new URL(entry.url);if(url.protocol!=='https:'||!['dl.polyhaven.org','cdn.polyhaven.com'].includes(url.hostname))throw Error('Unexpected download host');
   const b=curl(url.href,2*1024*1024);
   if(b.length!==entry.size||createHash('md5').update(b).digest('hex')!==entry.md5||b[0]!==255||b[1]!==216)throw Error('Map validation failed');
   const filename=item.kind+'-'+channel+'.jpg';await writeFile(root+'/'+filename+'.tmp',b);await rename(root+'/'+filename+'.tmp',root+'/'+filename);written.push(filename);
   maps[channel]={file:filename,md5:entry.md5,bytes:b.length};
  }
  manifest.materials.push({...item,maps,source:'https://polyhaven.com/a/'+item.id});
 }catch(e){for(const f of written)await rm(root+'/'+f,{force:true});manifest.errors.push({id:item.id,error:String(e.message||e).slice(0,180)});}
}
await writeFile(root+'/manifest.json',JSON.stringify(manifest,null,2));
console.log('STUDIO_PHOTO_MATERIALS',JSON.stringify({installed:manifest.materials.length,requested:catalog.length,errors:manifest.errors}));
