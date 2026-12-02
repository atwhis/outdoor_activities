import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { db,getMeta,readActivities,setMeta,bumpVersion,transaction } from './db.mjs';
import { sync,workQueue,shanghaiParts } from './sync.mjs';
import { config,dataDir,safeError } from './config.mjs';
import { normalize,hash } from './domain.mjs';
import { backupDatabase } from './backup.mjs';

const args=process.argv.slice(2),option=name=>args.find(a=>a.startsWith(name+'='))?.slice(name.length+1);
const streamLimit=Number(option('--streams')??config.filesPerBatch),maxPages=Number(option('--pages')??config.pagesPerBatch);
function exportLocal(){
  writeFileSync(join(dataDir,'activities-export.json'),JSON.stringify({provider:'garmin',exportedAt:new Date().toISOString(),athlete:getMeta('athlete'),version:getMeta('version',0),activities:readActivities()},null,2),{mode:0o600});
}
try{
  if(!Number.isInteger(streamLimit)||streamLimit<0||streamLimit>100||!Number.isInteger(maxPages)||maxPages<1||maxPages>100)throw new Error('Use --streams=0..100 and --pages=1..100');
  if(args.includes('--backup')){backupDatabase();console.log('Consistent backup saved in data/backups');}
  else if(args.includes('--rebuild')){
    transaction(()=>{
      for(const row of db.prepare('SELECT id,source,body FROM activities').all()){
        const a=normalize(JSON.parse(row.source),JSON.parse(row.body));
        db.prepare('UPDATE activities SET body=?,source_hash=? WHERE id=?').run(JSON.stringify(a),hash(a),row.id);
      }
      bumpVersion();
    });
    console.log('Derived geography and thumbnails rebuilt');
  }else{
    if(args.includes('--force')&&!option('--id'))throw new Error('--force requires a specific --id');
    let result;
    if(!args.includes('--files-only')){
      do{
        result=await sync({full:args.includes('--full'),reconcile:args.includes('--reconcile'),id:option('--id'),force:args.includes('--force'),from:option('--from'),to:option('--to'),streamLimit,maxPages});
        if(result?.busy)throw new Error('Another synchronization is running. Try again later.');
        exportLocal();
        if(result?.status!=='paused'||!args.includes('--all'))break;
        await pause(2000);
      }while(true);
      if(result?.status==='complete'&&!option('--from')&&!option('--to')){
        const p=shanghaiParts();setMeta('scheduledDay',p.date);
        if(args.includes('--full')||args.includes('--reconcile'))setMeta('scheduledMonth',p.month);
      }
    }
    if(streamLimit>0&&(args.includes('--files-only')||args.includes('--all'))){
      do{
        result=await workQueue(streamLimit);if(result?.busy)throw new Error('Another synchronization is running.');
        exportLocal();console.log(JSON.stringify({stage:'files',...result}));
        if(!args.includes('--all')||!result?.pending)break;
        if(!result.completed){console.log(JSON.stringify({stage:'deferred',resumeAt:getMeta('garminRetryAt')||db.prepare('SELECT MIN(next_at) at FROM jobs').get().at}));break;}
        await pause(2000);
      }while(true);
    }
  }
  exportLocal();console.log('Local Garmin activity export written; excluded from Git');
}catch(error){console.error(safeError(error));process.exitCode=1;}
finally{db.close();}
