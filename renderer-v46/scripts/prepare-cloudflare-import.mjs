// Produce a reviewable, offline import from a verified restore. This script never
// connects to Cloudflare and refuses to write into an existing directory.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {backupTables} from '../worker/backup.js';

const [restored, destination] = process.argv.slice(2);
if (!restored || !destination) {
  throw new Error('Usage: node scripts/prepare-cloudflare-import.mjs RESTORED_DIR NEW_OUTPUT_DIR');
}
const databasePath = path.join(restored, 'restored.sqlite');
const db = new DatabaseSync(databasePath, {readOnly: true});

function identifier(name) {
  if (!/^[a-z_][a-z_0-9]*$/i.test(name)) throw new Error('Invalid SQL identifier');
  return '"' + name + '"';
}
function literal(value) {
  if (value === null) return 'NULL';
  if (typeof value === 'string') return "'" + value.replaceAll("'", "''") + "'";
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'bigint') return String(value);
  if (value instanceof Uint8Array) return "X'" + Buffer.from(value).toString('hex') + "'";
  throw new Error('Unsupported SQLite value');
}
async function objectsUnder(root, current = root, output = []) {
  for (const item of await readdir(current, {withFileTypes: true})) {
    const full = path.join(current, item.name);
    if (item.isSymbolicLink()) throw new Error('Symlink in restored R2 files');
    if (item.isDirectory()) await objectsUnder(root, full, output);
    else if (item.isFile()) {
      const key = path.relative(root, full).split(path.sep).join('/');
      if (key.includes('..') || key.startsWith('/')) throw new Error('Invalid R2 key');
      const bytes = await readFile(full);
      output.push({key, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex')});
    } else throw new Error('Unexpected R2 entry');
  }
  return output;
}
try {
  const invalid = db.prepare('PRAGMA foreign_key_check').all();
  if (invalid.length) throw new Error('Restore contains invalid foreign keys');
  const names = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x => x.name));
  for (const name of backupTables) if (!names.has(name)) throw new Error('Missing table: ' + name);
  const r2Root = path.join(restored, 'r2');
  const objects = await objectsUnder(r2Root).catch(error => {
    if (error.code === 'ENOENT') throw new Error('Restored R2 directory is missing');
    throw error;
  });
  const keys = new Set(objects.map(x => x.key));
  const referenced = new Set();
  for (const name of ['cloud_files', 'file_versions', 'public_voices']) {
    for (const row of db.prepare(`SELECT object_key FROM ${identifier(name)}`).all()) referenced.add(row.object_key);
  }
  for (const row of db.prepare("SELECT user_id,id FROM cloud_assets WHERE state='ready'").all()) referenced.add(`assets/${row.user_id}/${row.id}`);
  for (const row of db.prepare('SELECT audio_key FROM generation_usage WHERE audio_key IS NOT NULL').all()) referenced.add(row.audio_key);
  for (const key of referenced) if (!keys.has(key)) throw new Error('Missing R2 object referenced by D1: ' + key);

  // The destination database must be fresh. D1 enforces foreign keys; deferring
  // them within one import allows child rows to precede their parents safely.
  const lines = ['-- Import only into a new, empty D1 database.', 'PRAGMA defer_foreign_keys = ON;'];
  const counts = {};
  for (const name of backupTables) {
    const rows = db.prepare(`SELECT * FROM ${identifier(name)}`).all();
    counts[name] = rows.length;
    for (const row of rows) {
      const columns = Object.keys(row);
      lines.push(`INSERT INTO ${identifier(name)} (${columns.map(identifier).join(',')}) VALUES (${columns.map(c => literal(row[c])).join(',')});`);
    }
  }
  const sql = lines.join('\n') + '\n';
  const output = {tables: counts, r2Objects: objects, referencedObjects: referenced.size,
    sqlBytes: Buffer.byteLength(sql), sqlSha256: createHash('sha256').update(sql).digest('hex')};
  await mkdir(destination); // A new directory is mandatory; never overwrite an import plan.
  await writeFile(path.join(destination, 'data.sql'), sql, {mode: 0o600});
  await writeFile(path.join(destination, 'objects.json'), JSON.stringify(output, null, 2) + '\n', {mode: 0o600});
  console.log(`Prepared ${backupTables.length} tables and ${objects.length} R2 objects in ${destination}. No remote changes.`);
} finally {
  db.close();
}
