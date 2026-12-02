import { randomUUID } from 'node:crypto';
import { db,getMeta,setMeta,transaction,bumpVersion,acquireLease,renewLease,releaseLease } from './db.mjs';
import { config,safeError } from './config.mjs';
import { normalize,hash } from './domain.mjs';
import { strava } from './strava.mjs';
import { backupDatabase } from './backup.mjs';

const visible=a=>!config.public || a.visibility==='everyone';
export function putActivity(source) {
  const id=String(source.id_str || source.id), old=db.prepare('SELECT * FROM activities WHERE id=?').get(id);
  const prior=old?JSON.parse(old.source):{};
  const merged={...prior,...source,map:{...prior.map,...source.map}};
  const a=normalize(merged,old?JSON.parse(old.body):{}), sourceHash=hash(a),now=new Date().toISOString();
  const hidden=visible(a)?0:1;
  const changed=!old || old.source_hash!==sourceHash || old.hidden!==hidden;
  if(changed){
    db.prepare(`INSERT INTO activities VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      athlete_id=excluded.athlete_id,sport=excluded.sport,local_date=excluded.local_date,year=excluded.year,
      distance=excluded.distance,hidden=excluded.hidden,source_hash=excluded.source_hash,source=excluded.source,body=excluded.body,checked_at=excluded.checked_at`)
      .run(a.id,a.athleteId,a.sport,a.date,a.year,a.distance,hidden,sourceHash,JSON.stringify(merged),JSON.stringify(a),now);
  } else db.prepare('UPDATE activities SET checked_at=? WHERE id=?').run(now,id);
  const flow=db.prepare('SELECT status FROM streams WHERE activity_id=?').get(id);
  const trackChanged=old && JSON.parse(old.source).map?.summary_polyline!==merged.map?.summary_polyline;
  if(a.coords.length>1 && (!flow || trackChanged || flow.status==='failed')){
    db.prepare('INSERT INTO jobs(activity_id) VALUES(?) ON CONFLICT(activity_id) DO UPDATE SET next_at=MIN(next_at,excluded.next_at)').run(id);
  } else if(!a.coords.length && !flow) db.prepare('INSERT OR IGNORE INTO streams VALUES(?,?,?,?)').run(id,'missing',null,now);
  return !old?'inserted':changed?'updated':'unchanged';
}
export async function drainJobs(limit=25,owner) {
  if(getMeta('authRequired',false))return {completed:0,pending:db.prepare('SELECT COUNT(*) n FROM jobs').get().n};
  let completed=0;
  const jobs=db.prepare('SELECT * FROM jobs WHERE next_at<=? ORDER BY attempts,next_at LIMIT ?').all(Date.now(),limit);
  for(const job of jobs){
    if(owner)renewLease(owner);
    try{
      if(job.kind==='verify'){
        const value=await strava(`/activities/${job.activity_id}`);
        transaction(()=>{db.prepare('DELETE FROM jobs WHERE activity_id=?').run(job.activity_id);putActivity(value);bumpVersion();});
      } else {
        const value=await strava(`/activities/${job.activity_id}/streams?keys=latlng,time,altitude,heartrate,distance,moving&key_by_type=true`);
        transaction(()=>{
          db.prepare('INSERT INTO streams VALUES(?,?,?,?) ON CONFLICT(activity_id) DO UPDATE SET status=excluded.status,body=excluded.body,updated_at=excluded.updated_at')
            .run(job.activity_id,value.latlng?.data?.length>1?'complete':'missing',JSON.stringify(value),new Date().toISOString());
          db.prepare('DELETE FROM jobs WHERE activity_id=?').run(job.activity_id);bumpVersion();
        });
      }
      completed++;
    }catch(error){
      if(error.status===404){
        transaction(()=>{
          if(job.kind==='verify')db.prepare('UPDATE activities SET hidden=1 WHERE id=?').run(job.activity_id);
          else db.prepare('INSERT INTO streams VALUES(?,?,?,?) ON CONFLICT(activity_id) DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at').run(job.activity_id,'missing',null,new Date().toISOString());
          db.prepare('DELETE FROM jobs WHERE activity_id=?').run(job.activity_id);bumpVersion();
        });
      }else{
        const delay=[60000,300000,1800000][Math.min(job.attempts,2)];
        db.prepare('UPDATE jobs SET attempts=attempts+1,next_at=?,error=? WHERE activity_id=?').run(error.retryAt||Date.now()+delay,safeError(error),job.activity_id);
        if(error.status===429){setMeta('nextRetry',error.retryAt);break;}
        if(error.status===401||error.status===403)break;
      }
    }
  }
  return {completed,pending:db.prepare('SELECT COUNT(*) n FROM jobs').get().n};
}
export async function sync({full=false,reconcile=false,id=null,force=false,from=null,to=null,streamLimit=30}={}) {
  const owner=acquireLease();if(!owner)return {busy:true};
  let run;
  try{
    setMeta('lastAttempt',new Date().toISOString());
    const athlete=await strava('/athlete');
    const storedAthlete=getMeta('athlete');
    if(storedAthlete?.id && String(storedAthlete.id)!==String(athlete.id)) throw new Error('This database belongs to another Strava athlete; use a separate data directory');
    setMeta('athlete',{id:String(athlete.id),name:[athlete.firstname,athlete.lastname].filter(Boolean).join(' '),avatar:athlete.profile});
    if(id){
      if(!/^\d+$/.test(String(id)))throw new Error('Invalid activity ID');
      const source=await strava(`/activities/${id}`);transaction(()=>{putActivity(source);if(force)db.prepare("INSERT INTO jobs(activity_id,kind) VALUES(?,'stream') ON CONFLICT(activity_id) DO UPDATE SET kind='stream',next_at=0,attempts=0").run(id);bumpVersion();});
      return await drainJobs(streamLimit,owner);
    }
    const initial=!getMeta('lastSuccess');full=full||reconcile||initial;
    const incomplete=db.prepare("SELECT * FROM runs WHERE full=? AND status IN ('failed','running') ORDER BY started_at DESC LIMIT 1").get(full?1:0);
    if(incomplete && !from && !to)run=incomplete;
    else{
      const end=to?Math.floor(Date.parse(to+'T00:00:00+08:00')/1000):Math.floor(Date.now()/1000);
      const last=getMeta('lastSuccessEnd',end);
      const start=from?Math.floor(Date.parse(from+'T00:00:00+08:00')/1000):full?0:Math.min(end-7*86400,last);
      if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end)throw new Error('Invalid scan range');
      run={id:randomUUID(),started_at:new Date().toISOString(),scan_start:Math.max(0,start-1),scan_end:end,page:1,full:full?1:0,seen:'[]',inserted:0,updated:0,checked:0};
      db.prepare('INSERT INTO runs(id,started_at,status,scan_start,scan_end,full) VALUES(?,?,?,?,?,?)').run(run.id,run.started_at,'running',run.scan_start,run.scan_end,run.full);
    }
    db.prepare("UPDATE runs SET status='running',error=NULL WHERE id=?").run(run.id);
    const seen=new Set(JSON.parse(run.seen));let page=run.page;
    while(true){
      renewLease(owner);
      const rows=await strava(`/athlete/activities?per_page=100&page=${page}&before=${run.scan_end}${run.scan_start?'&after='+run.scan_start:''}`);
      if(!Array.isArray(rows))throw new Error('Unexpected Strava activity list');
      transaction(()=>{
        for(const value of rows){
          const status=putActivity(value);seen.add(String(value.id_str || value.id));run.checked++;
          if(status==='inserted')run.inserted++;if(status==='updated')run.updated++;
        }
        db.prepare('UPDATE runs SET page=?,seen=?,inserted=?,updated=?,checked=? WHERE id=?').run(page+1,JSON.stringify([...seen]),run.inserted,run.updated,run.checked,run.id);
        if(rows.length)bumpVersion();
      });
      if(rows.length<100)break;
      page++;
    }
    transaction(()=>{
      for(const row of db.prepare('SELECT id,body FROM activities WHERE hidden=0').all()){
        const a=JSON.parse(row.body),time=Date.parse(a.start)/1000;
        if(time>run.scan_start && time<run.scan_end && !seen.has(row.id)){
          db.prepare("INSERT INTO jobs(activity_id,kind) VALUES(?,'verify') ON CONFLICT(activity_id) DO UPDATE SET kind='verify',next_at=0").run(row.id);
        }
      }
      const now=new Date().toISOString();
      db.prepare("UPDATE runs SET status='complete',finished_at=? WHERE id=?").run(now,run.id);
      // A manual date-range repair must not move the regular discovery checkpoint forward.
      if(!from&&!to){setMeta('lastSuccess',now);setMeta('lastSuccessEnd',Math.max(getMeta('lastSuccessEnd',0),run.scan_end));}
      if(full)setMeta('lastFull',now);
      setMeta('lastError',null);setMeta('nextRetry',null);bumpVersion();
    });
    const jobs=await drainJobs(streamLimit,owner);
    console.log(JSON.stringify({status:'complete',checked:run.checked,inserted:run.inserted,updated:run.updated,...jobs}));
    return {...jobs,checked:run.checked};
  }catch(error){
    const message=safeError(error);setMeta('lastError',message);setMeta('nextRetry',error.retryAt||Date.now()+300000);
    if(run)db.prepare("UPDATE runs SET status='failed',error=? WHERE id=?").run(message,run.id);
    throw error;
  }finally{releaseLease(owner);}
}
export async function workQueue(limit=15){
  const owner=acquireLease();if(!owner)return;
  try{return await drainJobs(limit,owner);}finally{releaseLease(owner);}
}
export function shanghaiParts(now=new Date()){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now);
  const p=Object.fromEntries(parts.map(v=>[v.type,v.value]));return {date:`${p.year}-${p.month}-${p.day}`,day:p.day,hour:p.hour,month:`${p.year}-${p.month}`};
}
let ticking=false;
export async function tick(){
  if(ticking || getMeta('authRequired',false) || getMeta('appInactive',false))return;
  const retry=getMeta('nextRetry',0);if(retry>Date.now())return;
  ticking=true;
  try{
    const p=shanghaiParts(),last=getMeta('scheduledDay');
    if(last!==p.date){
      const full=getMeta('scheduledMonth')!==p.month;
      const result=await sync({reconcile:full,streamLimit:15});
      if(result?.busy)return;
      setMeta('scheduledDay',p.date);if(full)setMeta('scheduledMonth',p.month);
      backupDatabase({scheduled:true});
    }else{
      if(getMeta('lastError'))await sync({streamLimit:15});
      else await workQueue(15);
    }
  }catch(error){console.error(safeError(error));}
  finally{ticking=false;}
}
