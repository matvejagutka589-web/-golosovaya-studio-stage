// Development-only D1/R2 adapters. No runtime credentials are stored here.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {mkdir,readdir,readFile,writeFile,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve('.golosovaya-dev');await mkdir(root,{recursive:true});
const sqlite=new DatabaseSync(resolve(root,'studio.sqlite'));sqlite.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS _local_migrations (name TEXT PRIMARY KEY)');
for(const name of (await readdir('drizzle')).filter(name=>name.endsWith('.sql')).sort()){if(sqlite.prepare('SELECT name FROM _local_migrations WHERE name=?').get(name))continue;sqlite.exec('BEGIN');try{sqlite.exec(await readFile('drizzle/'+name,'utf8'));sqlite.prepare('INSERT INTO _local_migrations VALUES (?)').run(name);sqlite.exec('COMMIT');}catch(error){sqlite.exec('ROLLBACK');throw error;}}
class Statement{constructor(sql,values=[]){this.sql=sql;this.values=values;}bind(...values){return new Statement(this.sql,values);}execute(type){const statement=sqlite.prepare(this.sql);if(type==='first')return statement.get(...this.values)||null;if(type==='all')return {results:statement.all(...this.values)};const result=statement.run(...this.values);return {success:true,meta:{changes:Number(result.changes)}};}async first(){return this.execute('first');}async all(){return this.execute('all');}async run(){return this.execute('run');}}
export const DB={prepare:sql=>new Statement(sql),async batch(statements){sqlite.exec('BEGIN IMMEDIATE');try{const result=statements.map(statement=>statement.execute('run'));sqlite.exec('COMMIT');return result;}catch(error){sqlite.exec('ROLLBACK');throw error;}}};
const keyPath=key=>resolve(root,'objects',createHash('sha256').update(key).digest('hex'));
export const BUCKET={async put(key,value){await mkdir(resolve(root,'objects'),{recursive:true});await writeFile(keyPath(key),typeof value==='string'?new TextEncoder().encode(value):new Uint8Array(value));},async get(key){try{return {body:new Response(await readFile(keyPath(key))).body};}catch{return null;}},async delete(key){for(const value of Array.isArray(key)?key:[key])await unlink(keyPath(value)).catch(()=>{});}};
