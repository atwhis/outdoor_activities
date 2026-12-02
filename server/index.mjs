import express from 'express';
import compression from 'compression';
import { randomBytes,timingSafeEqual,createHash } from 'node:crypto';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { config,root,safeError } from './config.mjs';
import { db,getMeta,readActivities } from './db.mjs';
import { stats,days,filterActivities,groupTracks,summaries } from './domain.mjs';
import { geoData } from './geometry.mjs';
import { exchange } from './strava.mjs';
import { tick,shanghaiParts } from './sync.mjs';

const app=express();app.disable('x-powered-by');app.use(compression());
const equal=(a,b)=>timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
app.use((req,res,next)=>{
  res.set('X-Content-Type-Options','nosniff');res.set('Referrer-Policy','same-origin');
  if(process.env.SITE_USER && process.env.SITE_PASSWORD){
    const expected=Buffer.from(`${process.env.SITE_USER}:${process.env.SITE_PASSWORD}`).toString('base64');
    if(!equal(req.headers.authorization||'',`Basic ${expected}`))return res.status(401).set('WWW-Authenticate','Basic realm="Outdoor Activities", charset="UTF-8"').end();
  }
  next();
});
app.use('/api',(_req,res,next)=>{res.set('Cache-Control','private, no-cache');next();});
let cachedVersion=-1,activities=[],cache=new Map();
function snapshot(){
  const v=getMeta('version',0);
  if(v!==cachedVersion){activities=readActivities();cachedVersion=v;cache.clear();}
  return activities;
}
function query(req){
  const q=Object.fromEntries(Object.entries(req.query).filter(([,v])=>typeof v==='string'));
  if(q.sport && !['all','run','hike','trail','ride'].includes(q.sport))throw new Error('Invalid sport');
  if(q.year && q.year!=='all'&&!/^\d{4}$/.test(q.year))throw new Error('Invalid year');
  if(q.date&&!/^\d{4}-\d{2}-\d{2}$/.test(q.date))throw new Error('Invalid date');
  if(q.month&&!/^\d{4}-\d{2}$/.test(q.month))throw new Error('Invalid month');
  return q;
}
const clean=a=>{const {coords,preview,first,last,athleteId,...rest}=a;return rest;};
const send=(res,data)=>res.json({...data,version:cachedVersion});
function cached(key,fn){if(!cache.has(key)){if(cache.size>100)cache.clear();cache.set(key,fn());}return cache.get(key);}
app.get('/api/config',(_req,res)=>res.json({name:config.name,mapboxToken:config.mapbox,accessMode:config.public?'public':'private'}));
app.get('/api/status',(_req,res)=>{
  const p=shanghaiParts(),next=new Date(p.date+'T00:00:00+08:00');next.setTime(next.getTime()+86400000);
  res.json({lastSuccess:getMeta('lastSuccess'),lastFull:getMeta('lastFull'),lastAttempt:getMeta('lastAttempt'),nextRun:next.toISOString(),error:getMeta('lastError'),authRequired:getMeta('authRequired',false),appInactive:getMeta('appInactive',false),
    count:db.prepare('SELECT COUNT(*) n FROM activities').get().n,pending:db.prepare('SELECT COUNT(*) n FROM jobs').get().n,
    complete:db.prepare("SELECT COUNT(*) n FROM streams WHERE status='complete'").get().n,
    missing:db.prepare("SELECT COUNT(*) n FROM streams WHERE status='missing'").get().n,
    latestRun:db.prepare('SELECT status,scan_start,scan_end,page,checked,inserted,updated FROM runs ORDER BY started_at DESC LIMIT 1').get()||null,
    version:getMeta('version',0)});
});
app.get('/api/dashboard',(req,res)=>{
  const q=query(req),all=snapshot(),bySport=filterActivities(all,{sport:q.sport});
  const key='dashboard:'+JSON.stringify(q);if(cache.has(key))return send(res,cache.get(key));
  const year=q.year||String(new Date().getFullYear()),month=q.month||new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}).slice(0,7);
  const annual=filterActivities(bySport,{year});
  const monthly=bySport.filter(a=>a.date.startsWith(month));
  const filtered=filterActivities(all,{...q,year});
  const pages=Math.ceil(filtered.length/16),page=Math.max(1,Math.min(Number(q.page)||1,pages||1));
  const regions={};
  for(const a of bySport){for(const [key,name] of [[a.province,a.provinceName],[a.country,a.countryName]]){if(key){const row=regions[key]||={name,count:0,distance:0};row.count++;row.distance+=a.distance;}}}
  const result={athlete:getMeta('athlete'),profile:stats(bySport),latest:bySport[0]?clean(bySport[0]):null,
    years:[...new Set(bySport.map(a=>a.year))].sort((a,b)=>b-a),heat:days(annual),month,calendar:days(monthly),monthStats:stats(monthly),regions,
    records:filtered.slice((page-1)*16,page*16).map(clean),total:filtered.length,page,pages,routeCount:stats(filtered).routes};
  if(cache.size>100)cache.clear();cache.set(key,result);send(res,result);
});
app.get('/api/routes',(req,res)=>{
  const q=query(req),list=filterActivities(snapshot(),q);
  send(res,{type:'FeatureCollection',features:list.filter(a=>a.coords.length>1).map(a=>({type:'Feature',properties:{id:a.id,sport:a.sport,name:a.name},geometry:{type:'LineString',coordinates:a.coords}})),count:list.filter(a=>a.coords.length>1).length,noGps:list.filter(a=>a.coords.length<2).length});
});
app.get('/api/activities/:id',(req,res)=>{
  if(!/^\d+$/.test(req.params.id))return res.status(400).json({error:'Invalid ID'});
  const a=snapshot().find(a=>a.id===req.params.id);if(!a)return res.status(404).json({error:'Activity unavailable'});
  const flow=db.prepare('SELECT * FROM streams WHERE activity_id=?').get(a.id),body=flow?.body?JSON.parse(flow.body):null;
  const coords=body?.latlng?.data?.map(([lat,lng])=>[lng,lat]) || a.coords;
  send(res,{activity:clean(a),coordinates:coords,streams:body?{time:body.time?.data,altitude:body.altitude?.data,heartrate:body.heartrate?.data}:null,status:flow?.status||'pending'});
});
function trackResult(q){
  const list=filterActivities(snapshot(),q);
  const key=`tracks:${q.sport||'all'}:${q.year||'all'}:${q.sort||'date'}`;
  return cached(key,()=>{
    const groups=groupTracks(list);if(q.sort==='distance')groups.sort((a,b)=>b.activity.distance-a.activity.distance);
    return {groups,stats:stats(list)};
  });
}
app.get('/api/tracks',(req,res)=>{
  const q=query(req),r=trackResult(q),offset=Math.max(0,Number(q.offset)||0);
  send(res,{stats:r.stats,total:r.groups.length,groups:r.groups.slice(offset,offset+60).map(g=>({count:g.count,activity:{...clean(g.activity),preview:g.activity.preview}}))});
});
app.get('/api/summary',(req,res)=>{
  const q=query(req),period=['year','month','week','life'].includes(q.period)?q.period:'month';
  const list=filterActivities(snapshot(),{sport:q.sport});
  const cards=cached(`summary:${q.sport||'all'}:${q.year||'all'}:${period}`,()=>summaries(list,period,q.year));
  const offset=Math.max(0,Number(q.offset)||0);
  send(res,{total:cards.length,cards:cards.slice(offset,offset+12),years:[...new Set(list.map(a=>a.year))].sort((a,b)=>b-a)});
});
app.get('/api/geo',(req,res)=>{
  const value=geoData(req.query.scope==='world'?'world':'china');
  if(!value)return res.status(503).json({error:'Run npm run geo to install geographic boundaries'});
  res.set('Cache-Control','private, max-age=86400');res.json(value);
});
app.get('/api/export/tracks',(req,res)=>{
  const q=query(req),{groups}=trackResult(q),dark=q.theme!=='light';
  const width=960,columns=6,height=Math.max(200,Math.ceil(groups.length/columns)*134+80);
  const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const lines=groups.map((g,i)=>`<g transform="translate(${i%columns*160},${Math.floor(i/columns)*134+64})"><title>${esc(g.activity.name)}</title><polyline points="${g.activity.preview}" fill="none" stroke="${({run:'#f97316',hike:'#22c55e',trail:'#eab308',ride:'#38bdf8'})[g.activity.sport]}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><text x="80" y="125" text-anchor="middle" fill="${dark?'#ededed':'#1f2328'}" font-size="12">×${g.count}</text></g>`).join('');
  res.set('Content-Type','image/svg+xml');res.set('Content-Disposition','attachment; filename="outdoor-tracks.svg"');
  res.send(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${dark?'#171717':'#ffffff'}"/><text x="24" y="36" fill="${dark?'#ededed':'#1f2328'}" font-size="20">Outdoor Activities · ${esc(q.sport||'all')} · ${esc(q.year||'all')} · ${groups.length} groups</text>${lines}</svg>`);
});
const oauthStates=new Map();
const loopback=req=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
app.get('/auth/strava',(req,res)=>{
  if(!loopback(req))return res.status(403).send('Open authorization on the server computer via localhost');
  if(!config.client)return res.status(503).send('Set STRAVA_CLIENT_ID in .env');
  const state=randomBytes(24).toString('hex');oauthStates.set(state,Date.now()+600000);
  for(const [key,expires] of oauthStates)if(expires<Date.now())oauthStates.delete(key);
  const params=new URLSearchParams({client_id:config.client,redirect_uri:config.redirect,response_type:'code',approval_prompt:'force',scope:'read,activity:read_all',state});
  res.redirect('https://www.strava.com/oauth/authorize?'+params);
});
app.get('/auth/strava/callback',async(req,res)=>{
  if(!loopback(req))return res.sendStatus(403);
  const state=String(req.query.state||''),expires=oauthStates.get(state);oauthStates.delete(state);
  if(!expires||expires<Date.now()||typeof req.query.code!=='string')return res.status(400).send('Invalid or expired authorization state');
  try{await exchange(req.query.code);res.send('授权成功。现在可以关闭此页，执行 npm run sync -- --full。Authorization complete.');}
  catch(error){res.status(400).send(safeError(error));}
});
app.use('/api',(_req,res)=>res.status(404).json({error:'Not found'}));
const dist=join(root,'dist');
if(existsSync(dist)){
  app.use(express.static(dist,{maxAge:'1h',setHeaders:(res,path)=>{if(path.includes('/assets/'))res.set('Cache-Control','public,max-age=31536000,immutable');}}));
  app.get('/{*path}',(_req,res)=>res.set('Cache-Control','no-cache').sendFile(join(dist,'index.html')));
}else app.get('/',(_req,res)=>res.send('Development: open http://localhost:5173 or run npm run build first.'));
app.use((error,_req,res,_next)=>{console.error(safeError(error));res.status(400).json({error:'Request failed. Please retry.'});});
app.listen(config.port,config.host,error=>{
  if(error){console.error('Unable to start server: '+safeError(error));process.exitCode=1;return;}
  console.log(`Outdoor Activities: http://${config.host}:${config.port}`);
  if(config.client && config.secret){void tick();setInterval(()=>void tick(),30000).unref();}
});
