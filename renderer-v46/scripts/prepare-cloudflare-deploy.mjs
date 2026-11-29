// Package a built Sites release for a separate Cloudflare Worker. No deploy.
import {cp, mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';

const [name, databaseName, databaseId, destination] = process.argv.slice(2);
if (!name || !databaseName || !databaseId || !destination) {
  throw new Error('Usage: node scripts/prepare-cloudflare-deploy.mjs WORKER_NAME D1_NAME D1_UUID NEW_OUTPUT_DIR');
}
if (![name, databaseName].every(value => /^[a-z0-9][a-z0-9_-]{1,62}$/.test(value)) ||
    !/^[a-f0-9]{8}-[a-f0-9-]{27,36}$/i.test(databaseId)) {
  throw new Error('Invalid Cloudflare resource name or D1 UUID');
}
const shell = await readFile('dist/client/studio-shell.asset', 'utf8');
if (!/studio-app\.[a-f0-9]{12}\.js/.test(shell)) throw new Error('Run npm run build first');
await mkdir(destination); // No overwriting a previous release.
await cp('dist/client', path.join(destination, 'client'), {recursive: true});
await cp('dist/server/index.js', path.join(destination, 'index.js'));
await cp('drizzle', path.join(destination, 'drizzle'), {recursive: true});
const config = {
  name,
  main: './index.js',
  compatibility_date: '2026-11-26',
  assets: {directory: './client', binding: 'ASSETS', run_worker_first: true},
  d1_databases: [{binding: 'DB', database_name: databaseName, database_id: databaseId, migrations_dir: './drizzle'}],
  kv_namespaces: [{binding: 'FILES_KV'}]
};
await writeFile(path.join(destination, 'wrangler.json'), JSON.stringify(config, null, 2) + '\n');
console.log(`Prepared Cloudflare release in ${destination}. No remote changes.`);
