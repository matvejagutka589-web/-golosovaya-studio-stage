import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat,readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { extname, resolve, sep } from 'node:path';
import worker from '../worker/index.js';
import {DB,BUCKET} from './local-store.mjs';

const portArg = process.argv.indexOf('--port');
const port = Number(process.env.PORT || (portArg > 0 && process.argv[portArg + 1]) || 4173);
const web = resolve('web');
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript',
  '.mjs': 'application/javascript', '.png': 'image/png', '.mp3': 'audio/mpeg',
  '.json': 'application/json', '.wasm': 'application/wasm', '.data': 'application/octet-stream', '.txt': 'text/plain'
};
const assets = {
  async fetch(request) {
    const { pathname } = new URL(request.url);
    const aliases = {
      '/studio-shell.asset':'/index.html',
      '/video-editor/motion-shell.asset':'/video-editor/index.html',
      '/expressive-thread.asset':'/expressive-worker.js',
      '/fast-thread.asset':'/synth.js',
      '/encoder-thread.asset':'/export-mp3.js',
      '/dsp-thread.asset':'/dsp-worker.js',
      '/pwa-thread.asset':'/sw.js'
    };
    const source = aliases[pathname] || pathname;
    if(source==='/sw.js')return new Response((await readFile(resolve(web,'sw.js'),'utf8')).replaceAll('__APP_VERSION__','local').replaceAll('__APP_ASSET__','studio.js'),{headers:{'content-type':'application/javascript'}});
    const filename = resolve(web, '.' + decodeURIComponent(source));
    if (!filename.startsWith(web + sep)) return new Response('Not found', { status: 404 });
    const info = await stat(filename).catch(() => null);
    if (!info?.isFile()) return new Response('Not found', { status: 404 });
    const headers = { 'content-type': mime[extname(filename)] || 'application/octet-stream', 'content-length': info.size };
    return new Response(request.method === 'HEAD' ? null : Readable.toWeb(createReadStream(filename)), { headers });
  }
};
createServer(async (incoming, outgoing) => {
  try {
    const request = new Request('http://' + incoming.headers.host + incoming.url, {
      method: incoming.method,
      headers: incoming.headers,
      ...(!['GET','HEAD'].includes(incoming.method) && {body: incoming, duplex:'half'})
    });
    const response = await worker.fetch(request, { ASSETS: assets,DB,BUCKET });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch {
    outgoing.writeHead(500).end();
  }
}).listen(port, '0.0.0.0');
