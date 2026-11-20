// Extract the downloaded TAR to a private directory first. Never restore over a live database.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openBackup,backupTables} from '../worker/backup.js';
const [directory,id,keyFile,destination]=process.argv.slice(2);
if(!directory||!id||!keyFile||!destination)throw new Error('Usage: node scripts/restore-backup.mjs EXTRACTED_DIR BACKUP_ID KEY_FILE NEW_OUTPUT_DIR');
await mkdir(destination); // Must be new: refuse to overwrite an existing restore.
const secret=(await readFile(keyFile,'utf8')).trim();
const snapshot=JSON.parse(new TextDecoder().decode(await openBackup(new Uint8Array(await readFile(path.join(directory,'manifest.enc'))),secret,id+':manifest')));
if(snapshot.format!=='golosovaya-backup-v1'||snapshot.id!==id)throw new Error('Wrong snapshot');
const db=new DatabaseSync(path.join(destination,'restored.sqlite'));
const journal=JSON.parse(await readFile(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
for(const entry of journal.entries)db.exec(await readFile(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));
db.exec('PRAGMA foreign_keys=OFF; BEGIN');
try{for(const name of backupTables)for(const row of snapshot.tables[name]||[]){const columns=Object.keys(row);if(!columns.every(c=>/^[a-z_]+$/.test(c)))throw new Error('Invalid column');db.prepare('INSERT INTO '+name+' ('+columns.join(',')+') VALUES ('+columns.map(()=>'?').join(',')+')').run(...columns.map(c=>row[c]));}if(db.prepare('PRAGMA foreign_key_check').all().length)throw new Error('Broken foreign keys');db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}finally{db.close();}
for(const object of snapshot.objects){if(object.missing)continue;const target=path.resolve(destination,'r2',object.source);if(!target.startsWith(path.resolve(destination,'r2')+path.sep))throw new Error('Invalid object path');const bytes=await openBackup(new Uint8Array(await readFile(path.join(directory,'objects',object.destination.split('/').at(-1)))),secret,id+':'+object.source);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,bytes);}
console.log('Restored into '+destination+'. Inspect before importing into production. Sessions are intentionally excluded.');
