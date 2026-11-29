import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const base=(process.argv[2]||'https://golosovaya.matvejagutka589.workers.dev').replace(/\/$/,'');
const manifest=JSON.parse(await readFile('large-assets/manifest.json','utf8'));
let failed=0;
for(const asset of manifest.assets){
  const response=await fetch(base+'/'+asset.target,{cache:'no-store'});
  if(!response.ok) throw new Error(asset.target+' HTTP '+response.status);
  const bytes=Buffer.from(await response.arrayBuffer());
  const hash=createHash('sha256').update(bytes).digest('hex');
  const ok=bytes.length===asset.size&&hash===asset.sha256;
  console.log(JSON.stringify({target:asset.target,size:bytes.length,sha256:hash,status:ok?'PASS':'FAIL'}));
  if(!ok) failed++;
}
if(failed) process.exitCode=1;
