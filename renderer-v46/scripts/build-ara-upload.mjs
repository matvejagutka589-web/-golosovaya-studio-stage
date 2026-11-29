import {existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const zip='golosovaya-studio-ara-pilot.zip';
// Never silently package the legacy renderer if the pinned preview kit is missing.
const ciBranch=process.env.WORKERS_CI_BRANCH||process.env.CF_PAGES_BRANCH||'';
const localBranch=ciBranch?'':spawnSync('git',['branch','--show-current'],{encoding:'utf8'}).stdout?.trim();
if((ciBranch||localBranch)==='fix/human-v2-android-pilot'&&!existsSync(zip))throw Error('Ara preview ZIP missing; refusing legacy fallback');
const cmd=existsSync(zip)?['python3',['scripts/install-ara-build.py',zip]]:[process.execPath,['scripts/build.mjs']];
const r=spawnSync(cmd[0],cmd[1],{stdio:'inherit'});
if(r.error)throw r.error;
process.exitCode=r.status??1;
