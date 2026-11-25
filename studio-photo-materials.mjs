// Optional, CC0 Poly Haven maps. Download at image build time only.
import {mkdir,writeFile,rename,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const catalog=[{"kind":"wood-floor","id":"wood_floor","meters":1.7},{"kind":"concrete-floor","id":"concrete_floor_01","meters":2},{"kind":"masonry","id":"brick_wall_001","meters":2},{"kind":"plaster","id":"painted_plaster_wall","meters":2}];
const root='studio-assets/materials';await mkdir(root,{recursive:true});
const manifest={source:'https://polyhaven.com',license:'CC0-1.0',resolution:'1k',materials:[],errors:[]};
const curl=(url,limit)=>execFileSync('curl',['--fail','--silent','--show-error','--location','--proto','=https','--proto-redir','=https','--connect-timeout','8','--max-time','25','--max-filesize',String(limit),'-A','GolosovayaStudio/1.0 (build-time CC0 textures)',url],{maxBuffer:limit+65536});
function selectMap(data,channel){
 const aliases=channel==='diff'?['diffuse','diff','color','basecolor','albedo']:['rough','roughness'];
 const normalize=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
 for(const alias of aliases){const group=Object.entries(data||{}).find(([k])=>normalize(k)===alias)?.[1];if(!group)continue;
  const res=Object.entries(group).find(([k])=>normalize(k)==='1k')?.[1];if(!res)continue;
  const entry=Object.entries(res).find(([k])=>['jpg','jpeg'].includes(normalize(k)))?.[1];
  if(entry&&typeof entry.url==='string'&&/^[a-f0-9]{32}$/i.test(entry.md5||'')&&Number.isSafeInteger(Number(entry.size))&&Number(entry.size)>=100&&Number(entry.size)<=4*1024*1024)return {...entry,size:Number(entry.size),md5:entry.md5.toLowerCase()};
 }
 return null;
}
for(const item of catalog){
 const written=[];
 try{
  const data=JSON.parse(curl('https://api.polyhaven.com/files/'+item.id,2*1024*1024).toString('utf8'));
  const maps={};
  for(const channel of ['diff','rough']){
   const entry=selectMap(data,channel);
   if(!entry)throw Error('Missing bounded JPEG map '+channel+'; available keys: '+Object.keys(data||{}).slice(0,25).join(', '));
   const url=new URL(entry.url);if(url.protocol!=='https:'||!['dl.polyhaven.org','cdn.polyhaven.com'].includes(url.hostname))throw Error('Unexpected download host');
   const b=curl(url.href,4*1024*1024);
   if(b.length!==entry.size||createHash('md5').update(b).digest('hex')!==entry.md5||b[0]!==255||b[1]!==216)throw Error('Map validation failed');
   const filename=item.kind+'-'+channel+'.jpg';await writeFile(root+'/'+filename+'.tmp',b);await rename(root+'/'+filename+'.tmp',root+'/'+filename);written.push(filename);
   maps[channel]={file:filename,md5:entry.md5,bytes:b.length,url:entry.url};
  }
  manifest.materials.push({...item,maps,source:'https://polyhaven.com/a/'+item.id});
 }catch(e){for(const f of written)await rm(root+'/'+f,{force:true});manifest.errors.push({id:item.id,error:String(e.message||e).slice(0,180)});}
}
await writeFile(root+'/manifest.json',JSON.stringify(manifest,null,2));
console.log('STUDIO_PHOTO_MATERIALS',JSON.stringify({installed:manifest.materials.length,requested:catalog.length,errors:manifest.errors}));
