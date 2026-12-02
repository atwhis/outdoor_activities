import { existsSync,mkdirSync,readdirSync,unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir } from './config.mjs';
import { db,getMeta,setMeta } from './db.mjs';
import { isoWeek } from './domain.mjs';

export function backupDatabase({scheduled=false}={}){
  const directory=join(dataDir,'backups');mkdirSync(directory,{recursive:true,mode:0o700});
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  if(scheduled&&getMeta('backupDay')===today)return;
  const copy=name=>{const path=join(directory,name);if(!existsSync(path))db.exec(`VACUUM INTO '${path.replaceAll("'","''")}'`);};
  if(scheduled){
    copy(`daily-${today}.sqlite`);copy(`weekly-${isoWeek(today)}.sqlite`);
    for(const [prefix,keep] of [['daily-',7],['weekly-',4]]){
      const files=readdirSync(directory).filter(f=>f.startsWith(prefix)&&f.endsWith('.sqlite')).sort().reverse();
      for(const file of files.slice(keep))unlinkSync(join(directory,file));
    }
    setMeta('backupDay',today);
  }else copy(`manual-${new Date().toISOString().replace(/[:.]/g,'-')}.sqlite`);
}
