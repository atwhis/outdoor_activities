import { createHash } from 'node:crypto';
import { decodePolyline, simplify, thumbnail, locate } from './geometry.mjs';

export const sports = { Run:'run', Hike:'hike', TrailRun:'trail', Ride:'ride', MountainBikeRide:'ride', GravelRide:'ride', EBikeRide:'ride', VirtualRide:'ride', Walk:'hike' };
export function normalize(source, previous = {}) {
  const coords = decodePolyline(source.map?.summary_polyline || source.map?.polyline || '');
  const start = source.start_latlng?.length === 2 ? [source.start_latlng[1], source.start_latlng[0]] : coords[0];
  const geo = locate(start);
  const finite = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
  const date = source.start_date_local?.slice(0,10);
  if (!source.id || !/^\d{4}-\d{2}-\d{2}$/.test(date || '') || finite(source.distance) === null) throw new Error('Invalid activity identity/date/distance');
  const body = {
    id: String(source.id_str || source.id), athleteId: String(source.athlete?.id || previous.athleteId || ''),
    name: String(source.name || ''), sport: sports[source.sport_type || source.type] || null,
    sourceType: source.sport_type || source.type, date, start: source.start_date, localStart: source.start_date_local,
    year: Number(date.slice(0,4)), distance: finite(source.distance), moving: finite(source.moving_time), elapsed: finite(source.elapsed_time),
    elevation: finite(source.total_elevation_gain), hr: source.has_heartrate && finite(source.average_heartrate) > 0 ? source.average_heartrate : null,
    visibility: source.visibility || (source.private === true ? 'only_me' : previous.visibility || 'unknown'),
    ...geo, coords: simplify(coords, 100), preview: thumbnail(coords),
    first: coords[0] || null, last: coords.at(-1) || null,
  };
  return body;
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
  return { count:list.length, distance:sum('distance'), moving:sum('moving'), elevation:sum('elevation'),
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
  for (const a of list) { const row=result[a.date] ||= { count:0, distance:0, moving:0, sports:[] }; row.count++;row.distance+=a.distance;row.moving+=a.moving||0; if (!row.sports.includes(a.sport)) row.sports.push(a.sport); }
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
