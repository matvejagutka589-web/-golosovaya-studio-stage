import {existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const zip='golosovaya-studio-ara-pilot.zip';
const cmd=existsSync(zip)?['python3',['scripts/install-ara-build.py',zip]]:[process.execPath,['scripts/build.mjs']];
const r=spawnSync(cmd[0],cmd[1],{stdio:'inherit'});
if(r.error)throw r.error;
process.exitCode=r.status??1;
