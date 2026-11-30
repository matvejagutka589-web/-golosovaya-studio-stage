// Generate reviewed preview bindings and separate migration config; never provision or deploy.
import {readFile,writeFile} from 'node:fs/promises';
const [dbId,kvId]=process.argv.slice(2);
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i,hex=/^[a-f0-9]{32}$/i;
if(!uuid.test(dbId||'')||!hex.test(kvId||''))throw Error('Usage: node scripts/configure-v46-qa.mjs <NEW_QA_D1_ID> <NEW_QA_KV_ID>');
const config=JSON.parse(await readFile('wrangler.jsonc','utf8'));
if(config.name!=='golosovaya'||config.previews?.vars?.STUDIO_RENDER_PREVIEW!=='true')throw Error('Not the V46 preview configuration');
if((config.d1_databases||[]).some(x=>x.database_id.toLowerCase()===dbId.toLowerCase())||(config.kv_namespaces||[]).some(x=>x.id?.toLowerCase()===kvId.toLowerCase()))throw Error('Production resource forbidden');
if(process.env.CONFIRM_NEW_QA_RESOURCES!=='yes')throw Error('Confirm both IDs belong to newly created, empty QA resources, not production: CONFIRM_NEW_QA_RESOURCES=yes');
const db={binding:'QA_DB',database_name:'golosovaya-v46-qa',database_id:dbId,migrations_dir:'./drizzle'};
config.previews.vars={...config.previews.vars,STUDIO_QA_BACKEND:'true',STUDIO_QA_ORIGIN:'https://release-v46-public-beta-integration-golosovaya.matvejagutka589.workers.dev'};
config.previews.d1_databases=[db];config.previews.kv_namespaces=[{binding:'QA_FILES_KV',id:kvId}];
await writeFile('wrangler.preview-migrations.jsonc',JSON.stringify({name:'golosovaya-v46-qa-migrations',compatibility_date:config.compatibility_date,d1_databases:[db]},null,2)+'\n');
await writeFile('wrangler.jsonc',JSON.stringify(config,null,2)+'\n');
console.log('QA configuration generated. Review IDs, apply migrations to QA_DB only, then commit preview settings. No deployment performed.');
