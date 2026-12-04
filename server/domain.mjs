import { createHash } from 'node:crypto';
import { simplify, thumbnail, locate, wgs84 } from './geometry.mjs';

export function mapSport(key,parent){
  if(key==='trail_running')return 'trail';
  if(key==='hiking')return 'hike';
  if(['walking','casual_walking','speed_walking'].includes(key))return 'hike';
  if(key==='running'||key?.endsWith('_running'))return 'run';
  if(key==='cycling'||key?.endsWith('_cycling')||['mountain_biking','downhill_biking','bmx','cyclocross','e_bike_fitness','e_bike_mountain'].includes(key))return 'ride';
  if(parent==='cycling')return 'ride';
  if(parent==='running')return 'run';
  if(parent==='hiking'||parent==='walking')return 'hike';
  return null;
}
export function normalize(source, previous = {}, route = null) {
  const list=source.list||{},detail=source.detail||{},summary=detail.summaryDTO||{};
  const value=key=>Object.hasOwn(list,key)?list[key]:summary[key];
  const metadata=detail.metadataDTO||{};
  const coords=route?.coordinates||previous.coords||[];
  const latitude=value('startLatitude'),longitude=value('startLongitude');
  const apiStart=Number.isFinite(latitude)&&Number.isFinite(longitude)&&!(latitude===0&&longitude===0)?[longitude,latitude]:null;
  const start=coords[0]|| (apiStart?(metadata.gcj02?wgs84(apiStart):apiStart):null);
  const geo = locate(start);
  const finite = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
  const localStart=String(value('startTimeLocal')||'').replace(' ','T'),date=localStart.slice(0,10);
  const id=list.activityId||detail.activityId;
  if(!id||!/^\d+$/.test(String(id))||!/^\d{4}-\d{2}-\d{2}$/.test(date)||finite(value('distance'))===null)throw new Error('Invalid Garmin activity identity/date/distance');
  const type=list.activityType?.typeKey||detail.activityTypeDTO?.typeKey||'';
  const privacy=list.privacy||detail.accessControlRuleDTO||{};
  const visibility=privacy.typeKey==='public'||privacy.typeId===1?'everyone':privacy.typeKey==='private'||privacy.typeId===2?'only_me':'unknown';
  const utc=String(value('startTimeGMT')||'').replace(' ','T');
  const body = {
    id:String(id),provider:'garmin',athleteId:String(list.ownerId||detail.userProfileId||previous.athleteId||''),
    name:String(list.activityName??detail.activityName??''),sport:mapSport(type,source.typeParent),sourceType:type,
    date,localStart,start:utc?(utc.endsWith('Z')?utc:utc+'Z'):null,year:Number(date.slice(0,4)),
    distance:finite(value('distance')),moving:finite(value('movingDuration')),timer:finite(value('duration')),elapsed:finite(value('elapsedDuration')),
    elevation:finite(value('elevationGain')),hr:finite(value('averageHR'))>0?value('averageHR'):null,visibility,
    trimmed:metadata.trimmed===true,gcj02:metadata.gcj02===true,routeWarning:route?.warning||previous.routeWarning||null,
    ...geo, coords: simplify(coords, 100), preview: thumbnail(coords),
    first: coords[0] || null, last: coords.at(-1) || null,
  };
  return body;
}
export function routeRevision(source){
  const list=source.list||{};
  return hash(['distance','duration','elapsedDuration','movingDuration','elevationGain','startTimeGMT','endTimeGMT','startLatitude','startLongitude','endLatitude','endLongitude','activityType'].map(k=>list[k]));
}
export function hash(value) { return createHash('sha256').update(JSON.stringify(value)).digest('hex'); }
export function isoWeek(date) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const y = d.getUTCFullYear(), first = new Date(Date.UTC(y,0,1));
  return `${y}-W${String(Math.ceil((((d-first)/86400000)+1)/7)).padStart(2,'0')}`;
}
export function filterActivities(all, q = {}, { ignoreYear = false } = {}) {
  return all.filter(a => (!q.sport || q.sport === 'all' || a.sport === q.sport)
    && (ignoreYear || !q.year || q.year === 'all' || String(a.year) === String(q.year))
    && (!q.date || a.date === q.date)
    && (!q.region || a.province === q.region || a.country === q.region)
    && (!Number(q.distance) || a.distance >= Number(q.distance)*1000));
}
export function stats(list) {
  const sum = k => list.reduce((v,a) => v + (a[k] ?? 0),0);
  const valid = list.filter(a => a.moving > 0 && a.distance > 0);
  const hr = list.filter(a => a.hr > 0);
  return { count:list.length, distance:sum('distance'), moving:sum('moving'), elapsed:sum('elapsed'), elevation:sum('elevation'),
    pace:valid.length ? valid.reduce((v,a)=>v+a.moving,0)/valid.reduce((v,a)=>v+a.distance,0)*1000 : null,
    hr:hr.length ? hr.reduce((v,a)=>v+a.hr,0)/hr.length : null,
    farthest:list.length ? Math.max(...list.map(a=>a.distance)) : null,
    fastest:valid.length ? Math.min(...valid.map(a=>a.moving/a.distance*1000)) : null,
    average:list.length ? sum('distance')/list.length : null,
    elevationMissing:list.some(a=>a.elevation===null), countries:new Set(list.map(a=>a.country).filter(Boolean)).size,
    provinces:new Set(list.map(a=>a.province).filter(Boolean)).size, routes:list.filter(a=>a.coords.length>1).length };
}
export function days(list) {
  const result={};
  for (const a of list) { const row=result[a.date] ||= { count:0, distance:0, moving:0, elapsed:0, sports:[] }; row.count++;row.distance+=a.distance;row.moving+=a.moving||0;row.elapsed+=a.elapsed||0; if (!row.sports.includes(a.sport)) row.sports.push(a.sport); }
  return result;
}
export function groupTracks(list) {
  const groups=[], cells=new Map(), unit=.005;
  for (const a of list) {
    if (!a.first || !a.last || !a.preview) continue;
    const numbers=[...a.first,...a.last].map(v=>Math.floor(v/unit)), bucket=Math.round(a.distance/2000);
    let found;
    // Neighbor cells preserve the original tolerance across cell boundaries without an all-pairs scan.
    for(let x=-1;x<=1&&!found;x++)for(let y=-1;y<=1&&!found;y++)for(let z=-1;z<=1&&!found;z++)for(let w=-1;w<=1&&!found;w++){
      const key=`${a.sport}/${bucket}/${numbers.map((n,i)=>n+[x,y,z,w][i]).join('/')}`;
      found=cells.get(key)?.find(g => [...g.activity.first,...g.activity.last].every((v,i)=>Math.abs(v-[...a.first,...a.last][i])<unit));
    }
    if (found) found.count++;
    else { const g={activity:a,count:1};groups.push(g);const key=`${a.sport}/${bucket}/${numbers.join('/')}`;const slot=cells.get(key)||[];slot.push(g);cells.set(key,slot); }
  }
  return groups;
}
export function summaries(list, period, year) {
  let filtered=list;
  if(year && year!=='all') filtered=list.filter(a=>period==='week'?isoWeek(a.date).startsWith(year+'-'):String(a.year)===year);
  const grouped=new Map();
  for(const a of filtered) {
    const key=period==='life'?'Life':period==='year'?a.date.slice(0,4):period==='week'?isoWeek(a.date):a.date.slice(0,7);
    const slot=grouped.get(key)||[];slot.push(a);grouped.set(key,slot);
  }
  return [...grouped.entries()].sort(([a],[b])=>b.localeCompare(a)).map(([key,items])=>{
    let labels=[];
    if(period==='year') labels=Array.from({length:12},(_,i)=>`${key}-${String(i+1).padStart(2,'0')}`);
    else if(period==='month') labels=Array.from({length:new Date(Number(key.slice(0,4)),Number(key.slice(5,7)),0).getDate()},(_,i)=>`${key}-${String(i+1).padStart(2,'0')}`);
    else if(period==='week') { const d=new Date(items[0].date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));labels=Array.from({length:7},(_,i)=>new Date(d.getTime()+i*86400000).toISOString().slice(0,10)); }
    else labels=[...new Set(items.map(a=>String(a.year)))].sort();
    const bars=labels.map(label=>({ label:period==='year'?label.slice(5):period==='life'?label:label.slice(5), value:items.filter(a=>(period==='year'?a.date.slice(0,7):period==='life'?String(a.year):a.date)===label).reduce((v,a)=>v+a.distance/1000,0) }));
    return { key,...stats(items), bars };
  });
}
