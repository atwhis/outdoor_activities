import { writeFileSync,mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { db,getMeta,readActivities,setMeta,bumpVersion,transaction } from './db.mjs';
import { sync,shanghaiParts } from './sync.mjs';
import { config,dataDir,safeError } from './config.mjs';
import { normalize,hash } from './domain.mjs';
import { backupDatabase } from './backup.mjs';

const args=process.argv.slice(2), option=name=>args.find(a=>a.startsWith(name+'='))?.slice(name.length+1);
try{
  if(args.includes('--backup')){
    backupDatabase();console.log('Consistent backup saved in data/backups');
  }else if(args.includes('--rebuild')){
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
    const result=await sync({full:args.includes('--full'),reconcile:args.includes('--reconcile'),id:option('--id'),force:args.includes('--force'),from:option('--from'),to:option('--to'),streamLimit:Number(option('--streams')??30)});
    if(result?.busy)throw new Error('Another synchronization is running. Try again after it finishes.');
    if(!option('--id')&&!option('--from')&&!option('--to')){
      const p=shanghaiParts();setMeta('scheduledDay',p.date);
      if(args.includes('--full')||args.includes('--reconcile'))setMeta('scheduledMonth',p.month);
    }
  }
  // Personal export is deliberately in ignored data/, never public/ or the Git tree.
  writeFileSync(join(dataDir,'activities-export.json'),JSON.stringify({exportedAt:new Date().toISOString(),athlete:getMeta('athlete'),version:getMeta('version',0),activities:readActivities()},null,2),{mode:0o600});
  console.log('Local activity export written; excluded from Git');
}catch(error){console.error(safeError(error));process.exitCode=1;}
finally{db.close();}
