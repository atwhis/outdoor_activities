import { randomUUID } from 'node:crypto';
import { readFileSync,writeFileSync,renameSync,mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { db,getMeta,setMeta,transaction,bumpVersion,acquireLease,renewLease,releaseLease } from './db.mjs';
import { config,dataDir,safeError } from './config.mjs';
import { normalize,hash,routeRevision } from './domain.mjs';
import { garmin,activityDetails,downloadActivity } from './garmin.mjs';
import { parseActivityArchive } from './activity-file.mjs';
import { backupDatabase } from './backup.mjs';

const files=join(dataDir,'activity-files'),details=join(dataDir,'garmin-details');
for(const directory of [files,details])mkdirSync(directory,{recursive:true,mode:0o700});
db.exec(`CREATE TABLE IF NOT EXISTS import_issues(id TEXT PRIMARY KEY,error TEXT NOT NULL,source TEXT NOT NULL,updated_at TEXT NOT NULL);`);
if(!db.prepare('PRAGMA table_info(jobs)').all().some(c=>c.name==='force'))db.exec('ALTER TABLE jobs ADD COLUMN force INTEGER NOT NULL DEFAULT 0');
function writeLocal(path,value){writeFileSync(path+'.tmp',value,{mode:0o600});renameSync(path+'.tmp',path);}
function queue(id,kind='stream',force=false){
  db.prepare(`INSERT INTO jobs(activity_id,kind,force) VALUES(?,?,?) ON CONFLICT(activity_id) DO UPDATE SET
    kind=excluded.kind,next_at=0,attempts=0,error=NULL,force=MAX(jobs.force,excluded.force)`).run(id,kind,force?1:0);
}
function rememberAthlete(row){
  if(!row.ownerId)return;
  const prior=getMeta('athlete');
  if(prior?.id&&prior.id!==String(row.ownerId))throw new Error('This Garmin database belongs to another account. Use a separate data directory.');
  setMeta('athlete',{id:String(row.ownerId),name:row.ownerFullName||row.ownerDisplayName||'Outdoor Activities',avatar:row.ownerProfileImageUrlLarge||row.ownerProfileImageUrlMedium||row.ownerProfileImageUrlSmall||null});
}
export function putActivity(value,kind='list',{suppressQueue=false,refreshList=false}={}){
  const id=String(value.activityId||'');if(!/^\d+$/.test(id))throw new Error('Invalid Garmin activity ID');
  const old=db.prepare('SELECT * FROM activities WHERE id=?').get(id),previous=old?JSON.parse(old.body):{};
  const raw=old?JSON.parse(old.source):{list:{},detail:{}};
  raw[kind]={...raw[kind],...value};
  if(kind==='detail'&&refreshList){
    raw.list={...raw.list,...value.summaryDTO};
    if(value.activityName!=null)raw.list.activityName=value.activityName;
    if(value.activityTypeDTO)raw.list.activityType=value.activityTypeDTO;
    if(value.accessControlRuleDTO)raw.list.privacy=value.accessControlRuleDTO;
  }
  if(kind==='list'){
    const types=getMeta('activityTypes',[]),key=value.activityType?.typeKey;
    raw.typeParent=types.find(t=>t.key===key)?.parent||null;
  }
  const a=normalize(raw,previous),sourceHash=hash(a),now=new Date().toISOString();
  const hidden=config.public&&a.visibility!=='everyone'?1:0;
  const changed=!old||old.source_hash!==sourceHash||old.hidden!==hidden;
  db.prepare(`INSERT INTO activities VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
    athlete_id=excluded.athlete_id,sport=excluded.sport,local_date=excluded.local_date,year=excluded.year,distance=excluded.distance,
    hidden=excluded.hidden,source_hash=excluded.source_hash,source=excluded.source,body=excluded.body,checked_at=excluded.checked_at`)
    .run(a.id,a.athleteId,a.sport,a.date,a.year,a.distance,hidden,sourceHash,JSON.stringify(raw),JSON.stringify(a),now);
  db.prepare('DELETE FROM import_issues WHERE id=?').run(id);
  const flow=db.prepare('SELECT status FROM streams WHERE activity_id=?').get(id);
  const changedRoute=old&&(kind==='list'||refreshList)&&routeRevision(JSON.parse(old.source))!==routeRevision(raw);
  if(!suppressQueue&&a.sport&&(!flow||changedRoute))queue(id,'stream',Boolean(changedRoute));
  return !old?'inserted':changed?'updated':'unchanged';
}
function saveStream(id,parsed){
  const row=db.prepare('SELECT body,source FROM activities WHERE id=?').get(id);if(!row)return;
  const raw=JSON.parse(row.source),body=normalize(raw,JSON.parse(row.body),parsed);
  db.prepare(`INSERT INTO streams VALUES(?,?,?,?) ON CONFLICT(activity_id) DO UPDATE SET status=excluded.status,body=excluded.body,updated_at=excluded.updated_at`)
    .run(id,parsed.status,JSON.stringify(parsed.body),new Date().toISOString());
  db.prepare('UPDATE activities SET body=?,source_hash=? WHERE id=?').run(JSON.stringify(body),hash(body),id);
  db.prepare('DELETE FROM jobs WHERE activity_id=?').run(id);bumpVersion();
}
export async function drainJobs(limit=config.filesPerBatch,owner){
  if(getMeta('authRequired',false))return {completed:0,pending:db.prepare('SELECT COUNT(*) n FROM jobs').get().n};
  let completed=0;
  const jobs=db.prepare('SELECT * FROM jobs WHERE next_at<=? ORDER BY attempts,next_at,activity_id DESC LIMIT ?').all(Date.now(),limit);
  for(const job of jobs){
    if(owner)renewLease(owner);
    try{
      if(job.kind==='verify'){
        const value=await activityDetails(job.activity_id);
        transaction(()=>{db.prepare('DELETE FROM jobs WHERE activity_id=?').run(job.activity_id);putActivity(value,'detail',{refreshList:true});bumpVersion();});
      }else{
        const detailPath=join(details,job.activity_id+'.json'),filePath=join(files,job.activity_id+'.zip');
        let detail;
        if(!job.force){try{detail=JSON.parse(readFileSync(detailPath,'utf8'));}catch{}}
        if(!detail){detail=await activityDetails(job.activity_id);writeLocal(detailPath,JSON.stringify(detail));}
        transaction(()=>{putActivity(detail,'detail',{suppressQueue:true});bumpVersion();});
        if(owner)renewLease(owner);
        let archive;
        if(!job.force){try{archive=readFileSync(filePath);}catch{}}
        if(!archive){archive=await downloadActivity(job.activity_id);writeLocal(filePath,archive);}
        const raw=JSON.parse(db.prepare('SELECT source FROM activities WHERE id=?').get(job.activity_id).source);
        const parsed=parseActivityArchive(archive,raw);
        transaction(()=>saveStream(job.activity_id,parsed));
      }
      completed++;
    }catch(error){
      if(error.status===404||error.permanent){
        transaction(()=>{
          if(job.kind==='verify'){
            db.prepare('UPDATE activities SET hidden=1 WHERE id=?').run(job.activity_id);db.prepare('DELETE FROM jobs WHERE activity_id=?').run(job.activity_id);bumpVersion();
          }else saveStream(job.activity_id,{coordinates:[],status:error.permanent?'unsupported':'missing',body:{latlng:{data:[]},warning:safeError(error)},warning:safeError(error)});
        });
        completed++;
      }else{
        const delay=[60000,300000,1800000][Math.min(job.attempts,2)];
        db.prepare('UPDATE jobs SET attempts=attempts+1,next_at=?,error=? WHERE activity_id=?').run(error.retryAt||Date.now()+delay,safeError(error),job.activity_id);
        setMeta('lastFileError',safeError(error));
        if(error.status===429||error.status===401)break;
      }
    }
  }
  const pending=db.prepare('SELECT COUNT(*) n FROM jobs').get().n;
  setMeta('lastFileBatch',{completed,pending,finishedAt:new Date().toISOString()});
  if(!pending)setMeta('lastFileError',null);
  return {completed,pending};
}
async function referenceTypes(){
  if(Date.now()-getMeta('typesChecked',0)<48*3600000&&getMeta('activityTypes'))return;
  let types;
  if(!getMeta('activityTypes')){try{types=JSON.parse(readFileSync(join(dataDir,'garmin-activity-types.json'),'utf8'));}catch{}}
  if(!types)types=await garmin('/activity-service/activity/activityTypes/simple');
  setMeta('activityTypes',types);setMeta('typesChecked',Date.now());
}
export async function sync({full=false,reconcile=false,id=null,force=false,from=null,to=null,streamLimit=config.filesPerBatch,maxPages=config.pagesPerBatch}={}){
  const owner=acquireLease();if(!owner)return {busy:true};let run;
  try{
    setMeta('provider','garmin');setMeta('lastAttempt',new Date().toISOString());await referenceTypes();
    if(id){
      if(!/^\d+$/.test(String(id)))throw new Error('Invalid activity ID');
      const detail=await activityDetails(id);
      transaction(()=>{putActivity(detail,'detail',{refreshList:true});if(force)queue(String(id),'stream',true);bumpVersion();});
      return await drainJobs(streamLimit,owner);
    }
    full=full||reconcile||(!from&&!to&&!getMeta('initialComplete',false));
    const incomplete=!from&&!to?db.prepare("SELECT * FROM runs WHERE full=? AND status IN ('paused','failed','running') ORDER BY started_at DESC LIMIT 1").get(full?1:0):null;
    if(incomplete){run=incomplete;if(run.status!=='paused')run.page=Math.max(0,run.page-config.pageSize);}
    else{
      const end=to?Math.floor(Date.parse(to+'T00:00:00+08:00')/1000):Math.floor(Date.now()/1000);
      const last=getMeta('lastSuccessEnd',end),localDay=new Date(end*1000).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
      const start=from?Math.floor(Date.parse(from+'T00:00:00+08:00')/1000):full?0:Math.min(Math.floor(Date.parse(localDay+'T00:00:00+08:00')/1000)-7*86400,last);
      if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end)throw new Error('Invalid scan range');
      run={id:randomUUID(),started_at:new Date().toISOString(),scan_start:start,scan_end:end,page:0,full:full?1:0,seen:'[]',inserted:0,updated:0,checked:0};
      db.prepare('INSERT INTO runs(id,started_at,status,scan_start,scan_end,full,page) VALUES(?,?,?,?,?,?,0)').run(run.id,run.started_at,'running',start,end,run.full);
    }
    db.prepare("UPDATE runs SET status='running',error=NULL WHERE id=?").run(run.id);
    const seen=new Set(JSON.parse(run.seen));let offset=run.page,done=false,pages=0;
    const localDate=seconds=>new Date(seconds*1000).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
    while(pages<maxPages){
      renewLease(owner);
      const params=new URLSearchParams({start:String(offset),limit:String(config.pageSize),sortOrder:'asc',sortBy:'startLocal',endDate:localDate(run.scan_end),excludeChildren:'true'});
      if(run.scan_start)params.set('startDate',localDate(run.scan_start));
      const rows=await garmin('/activitylist-service/activities/search/activities?'+params);
      if(!Array.isArray(rows))throw new Error('Unexpected Garmin activity list');
      transaction(()=>{
        for(const value of rows){
          rememberAthlete(value);
          const activityId=String(value.activityId),known=seen.has(activityId);seen.add(activityId);if(!known)run.checked++;
          try{
            const status=putActivity(value);
            if(status==='inserted')run.inserted++;if(status==='updated')run.updated++;
          }catch(error){
            db.prepare('INSERT INTO import_issues VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET error=excluded.error,source=excluded.source,updated_at=excluded.updated_at').run(activityId,safeError(error),JSON.stringify(value),new Date().toISOString());
          }
        }
        offset+=rows.length;
        db.prepare('UPDATE runs SET page=?,seen=?,inserted=?,updated=?,checked=? WHERE id=?').run(offset,JSON.stringify([...seen]),run.inserted,run.updated,run.checked,run.id);
        if(rows.length)bumpVersion();
      });
      pages++;
      console.log(JSON.stringify({stage:'summaries',checked:run.checked,offset,pages}));
      if(rows.length<config.pageSize){done=true;break;}
    }
    transaction(()=>{
      if(done){
        for(const row of db.prepare('SELECT id,body FROM activities WHERE hidden=0').all()){
          const a=JSON.parse(row.body),day=a.date;
          if((!run.scan_start||day>=localDate(run.scan_start))&&day<=localDate(run.scan_end)&&!seen.has(row.id))queue(row.id,'verify');
        }
        const now=new Date().toISOString();db.prepare("UPDATE runs SET status='complete',finished_at=? WHERE id=?").run(now,run.id);
        if(!from&&!to){setMeta('lastSuccess',now);setMeta('lastSuccessEnd',Math.max(getMeta('lastSuccessEnd',0),run.scan_end));}
        if(full){setMeta('lastFull',now);setMeta('initialComplete',true);}
      }else db.prepare("UPDATE runs SET status='paused' WHERE id=?").run(run.id);
      setMeta('lastError',null);setMeta('nextRetry',null);bumpVersion();
    });
    const jobs=await drainJobs(streamLimit,owner);
    const result={status:done?'complete':'paused',checked:run.checked,inserted:run.inserted,updated:run.updated,...jobs};
    console.log(JSON.stringify(result));return result;
  }catch(error){
    const message=safeError(error);setMeta('lastError',message);setMeta('nextRetry',error.retryAt||Date.now()+300000);
    if(run)db.prepare("UPDATE runs SET status='failed',error=? WHERE id=?").run(message,run.id);
    throw error;
  }finally{releaseLease(owner);}
}
export async function workQueue(limit=config.filesPerBatch){
  const owner=acquireLease();if(!owner)return {busy:true};
  try{return await drainJobs(limit,owner);}finally{releaseLease(owner);}
}
export function shanghaiParts(now=new Date()){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now);
  const p=Object.fromEntries(parts.map(v=>[v.type,v.value]));return {date:`${p.year}-${p.month}-${p.day}`,month:`${p.year}-${p.month}`};
}
let ticking=false;
export async function tick(){
  if(ticking||getMeta('authRequired',false))return;
  const retry=Math.max(getMeta('nextRetry',0)||0,getMeta('garminRetryAt',0)||0);if(retry>Date.now())return;
  ticking=true;
  try{
    const p=shanghaiParts(),last=getMeta('scheduledDay');
    const pendingScan=db.prepare("SELECT id FROM runs WHERE status IN ('paused','failed','running') LIMIT 1").get();
    if(last!==p.date||pendingScan){
      const full=!getMeta('initialComplete',false)||getMeta('scheduledMonth')!==p.month;
      const result=await sync({reconcile:full,streamLimit:config.filesPerBatch});
      if(result?.busy||result?.status!=='complete')return;
      setMeta('scheduledDay',p.date);if(full)setMeta('scheduledMonth',p.month);backupDatabase({scheduled:true});
    }else await workQueue(config.filesPerBatch);
  }catch(error){console.error(safeError(error));}
  finally{ticking=false;}
}
