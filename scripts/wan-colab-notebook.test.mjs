import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

const nb=JSON.parse(await readFile(new URL('../wan-free-colab.ipynb',import.meta.url),'utf8'));
test('Colab notebook is a standalone modern Python3 notebook, not a fake online video API',()=>{
 assert.equal(nb.nbformat,4);
 assert.equal(nb.metadata.kernelspec.name,'python3');
 assert.ok(nb.cells.length>=7&&nb.cells.every(c=>['markdown','code'].includes(c.cell_type)));
 const src=nb.cells.filter(c=>c.cell_type==='code').map(c=>c.source.join('')).join('\n');
 assert.match(src,/torch\.cuda\.is_available\(\)/);
 assert.match(src,/Wan_2\.2_ComfyUI_Repackaged/);
 assert.match(src,/wan2\.2_ti2v_5B_fp16\.safetensors/);
 assert.match(src,/wan2\.2_vae\.safetensors/);
 assert.match(src,/umt5_xxl_fp8_e4m3fn_scaled\.safetensors/);
 assert.match(src,/127\.0\.0\.1/);
 assert.match(src,/gpu-wan-runner\.py/);
 assert.match(src,/--candidates/);
 assert.doesNotMatch(src,/api\.openai\.com|api_key=|hf_token|https:\/\/cloud\.comfy\.org|stripe|replicate\.com/);
 assert.match(nb.cells[0].source.join(''),/бесплатная GPU не гарантирована/i);
});
test('all notebook code cells pass Python syntax compile without Colab account',async()=>{
 const d=await mkdtemp(join(tmpdir(),'wan-colab-syntax-'));
 try{
  for(const [i,c] of nb.cells.entries()){
   if(c.cell_type!=='code')continue;
   const f=join(d,'cell-'+i+'.py');
   await writeFile(f,c.source.join(''),'utf8');
   const v=spawnSync('python3',['-m','py_compile',f],{encoding:'utf8'});
   assert.equal(v.status,0,'Cell '+i+' Python syntax: '+v.stderr?.slice(-700));
  }
 }finally{await rm(d,{force:true,recursive:true});}
});
test('Studio serves free Colab notebook as a static standalone download',async()=>{
 const server=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
 const docker=await readFile(new URL('../Dockerfile',import.meta.url),'utf8');
 const html=await readFile(new URL('../video.html',import.meta.url),'utf8');
 assert.match(server,/wan-free-colab\.ipynb/);
 assert.match(server,/application\/x-ipynb\+json/);
 assert.match(docker,/wan-free-colab\.ipynb/);
 assert.match(html,/href="\/wan-free-colab\.ipynb"/);
});

test('V27 notebook accepts bounded batch ZIPs and preserves partial outputs',()=>{
 const unpack=nb.cells[5].source.join('');
 const render=nb.cells[6].source.join('');
 const output=nb.cells[7].source.join('');
 assert.match(unpack,/wan-batch\.json/);
 assert.match(unpack,/len\(entries\)<=10/);
 assert.match(unpack,/set\(names\)!=allowed/);
 assert.match(unpack,/tempfile\.mkdtemp/);
 assert.match(render,/\(49,12\) if PROFILE=="proof" else \(73,16\)/);
 assert.match(render,/width=480,height=864,frames=frame_count,steps=steps/);
 assert.match(render,/"--dry-run"/);
 assert.match(render,/CANDIDATES=1/);
 assert.match(output,/golosovaya-wan-results\.zip/);
 assert.match(output,/p\.is_file\(\)/);
 assert.doesNotMatch(render,/cloudflared|ngrok|--share/);
});

test('V31 proof mode records real GPU metadata and limits batch to one scene',()=>{
 const render=nb.cells[6].source.join('');
 assert.match(render,/PROFILE="proof"/);
 assert.match(render,/e=entries\[0\]/);
 assert.match(render,/wan-gpu-proof\.json/);
 assert.match(render,/torch\.cuda\.get_device_name\(0\)/);
 assert.match(render,/hashlib\.sha256/);
 assert.match(render,/result\.check_returncode\(\)/);
 assert.match(render,/"artisticallyReviewed":False/);
});
