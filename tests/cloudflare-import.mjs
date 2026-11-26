import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';

const root = await mkdtemp(path.join(tmpdir(), 'golosovaya-cloudflare-import-'));
try {
  const restored = path.join(root, 'restored');
  await mkdir(path.join(restored, 'r2'), {recursive: true});
  const db = new DatabaseSync(path.join(restored, 'restored.sqlite'));
  const migrations = (await readdir('drizzle')).filter(name => name.endsWith('.sql')).sort();
  for (const name of migrations) db.exec(await readFile(path.join('drizzle', name), 'utf8'));
  db.prepare('INSERT INTO studio_waitlist (email,plan,currency,created) VALUES (?,?,?,?)')
    .run("o'connor@example.test", 'creator', 'BYN', 123);
  db.close();
  const output = path.join(root, 'import');
  const cmd = ['scripts/prepare-cloudflare-import.mjs', restored, output];
  const run = spawnSync(process.execPath, cmd, {encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
  const plan = JSON.parse(await readFile(path.join(output, 'objects.json'), 'utf8'));
  assert.equal(plan.tables.studio_waitlist, 1);
  assert.equal(plan.r2Objects.length, 0);
  const target = new DatabaseSync(':memory:');
  for (const name of migrations) target.exec(await readFile(path.join('drizzle', name), 'utf8'));
  target.exec(await readFile(path.join(output, 'data.sql'), 'utf8'));
  assert.equal(target.prepare('SELECT email FROM studio_waitlist').get().email, "o'connor@example.test");
  assert.deepEqual(target.prepare('PRAGMA foreign_key_check').all(), []);
  target.close();
  assert.notEqual(spawnSync(process.execPath, cmd, {encoding: 'utf8'}).status, 0,
    'The script must not overwrite an existing import');
  console.log('PASS Cloudflare import: SQL escaping, table counts, fresh-database replay, FK check, no overwrite.');
} finally {
  await rm(root, {recursive: true, force: true});
}
