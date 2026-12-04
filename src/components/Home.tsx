import { useEffect,useRef,useState } from 'react';
import type { Activity,Dashboard,Language } from '../types';
import { duration,km,monthNow,pace,shortDate,sportLabels,translator,useApi,useVisible } from '../lib';
import { ApiState,Panel } from './Common';
import { Icon,SportIcon } from './Icons';

export function Profile({data,lang,onSelect}:{data:Dashboard;lang:Language;onSelect:(a:Activity)=>void}){
  const t=translator(lang),[imageError,setImageError]=useState(false),p=data.profile,years=data.years.length?Math.max(...data.years)-Math.min(...data.years)+1:0;
  return <section className="panel profile-panel"><div className="profile-person">
    {!imageError?<img className="avatar" src="/api/avatar" alt="" width="72" height="72" onError={()=>setImageError(true)}/>:<div className="avatar placeholder"><SportIcon sport="run" size={36}/></div>}
    <div><span className="eyebrow">OUTDOOR ACTIVITIES · {t('fullHistory')}</span><h1>{data.athlete?.name||'运动足迹'}</h1><div className="profile-places"><Icon name="globe" size={16}/>{p.countries} {t('countries')}<span>·</span><Icon name="location" size={16}/>{p.provinces} {t('provinces')}</div></div>
  </div><div className="profile-total"><strong>{Math.floor(p.distance/1000)}</strong><span>km</span></div>
    <div className="profile-bottom"><div className="profile-stats"><div><span><Icon name="bolt" size={12} strokeWidth={2}/>{t('activity')}</span><strong>{p.count.toLocaleString()}</strong></div><div><span><Icon name="calendar" size={12} strokeWidth={2}/>{t('activeYears')}</span><strong>{years}</strong></div><div><span><Icon name="clock" size={12} strokeWidth={2}/>{t('totalTime')}</span><strong>{(p.elapsed/3600).toFixed(1)}h</strong></div></div>
      <div className="latest-activity"><span className="muted tiny">{t('latest')}</span>{data.latest?<button onClick={()=>onSelect(data.latest!)}><SportIcon sport={data.latest.sport}/><span><strong>{data.latest.name}</strong><small>{km(data.latest.distance)} km · {shortDate(data.latest.date,lang)}</small></span><Icon name="right" size={17}/></button>:<p className="muted">{t('noData')}</p>}</div>
    </div>
  </section>;
}
const dateKey=(date:Date)=>date.toISOString().slice(0,10);
export function Heatmap({data,year,years,onYear,lang,selected,onSelect}:{data:Dashboard['heat'];year:number;years:number[];onYear:(year:number)=>void;lang:Language;selected:string;onSelect:(date:string)=>void}){
  const t=translator(lang),scroll=useRef<HTMLDivElement>(null),jan=new Date(Date.UTC(year,0,1)),offset=(jan.getUTCDay()+6)%7;
  const last=new Date(Date.UTC(year+1,0,0)),total=(last.getTime()-jan.getTime())/86400000+1,weeks=Math.ceil((offset+total)/7);
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  useEffect(()=>{if(scroll.current)scroll.current.scrollLeft=year===new Date().getFullYear()?Math.max(0,new Date().getMonth()*72-100):scroll.current.scrollWidth;},[year]);
  const annual=Object.values(data).reduce((sum,day)=>({count:sum.count+day.count,elapsed:sum.elapsed+day.elapsed,distance:sum.distance+day.distance}),{count:0,elapsed:0,distance:0});
  const level=(m:number)=>m<=0?0:m<5000?1:m<10000?2:m<20000?3:4;
  return <Panel title={t('heat')} tools={<div className="heat-years" role="group" aria-label={t('year')}>{years.map(value=><button key={value} className={year===value?'active':''} aria-pressed={year===value} onClick={()=>onYear(value)}>{value}</button>)}</div>} className="heat-panel">
    <p className="muted tiny heat-hint">{t('slide')}</p><div className="heat-scroll" ref={scroll}><div className="heat-chart" style={{width:weeks*17+25}}>
      <div className="heat-months">{Array.from({length:12},(_,i)=>{const day=new Date(Date.UTC(year,i,1));const column=Math.floor((offset+(day.getTime()-jan.getTime())/86400000)/7);return <span key={i} style={{left:25+column*17}}>{new Intl.DateTimeFormat(lang==='zh'?'zh-CN':'en',{month:'short',timeZone:'UTC'}).format(day)}</span>;})}</div>
      <div className="heat-week-labels">{t('weekdays').split(',').map((day,i)=><span key={i}>{i%2===0?day:''}</span>)}</div>
      <div className="heat-grid" style={{gridTemplateColumns:`repeat(${weeks}, 13px)`}}>{Array.from({length:weeks*7},(_,i)=>{const day=i-offset,date=new Date(jan.getTime()+day*86400000),key=dateKey(date),valid=day>=0&&day<total,d=data[key];return valid?<button key={i} className={`heat-cell level-${level(d?.distance||0)} ${key===selected?'selected':''} ${key>today?'future':''}`} aria-label={`${key}: ${d?.count||0} ${t('activity')}, ${km(d?.distance||0)} km`} aria-pressed={key===selected} title={`${key} · ${km(d?.distance||0)} km · ${d?.count||0} ${t('activity')}`} disabled={!d?.count} onClick={()=>onSelect(key)}/>:<span key={i}/>;})}</div>
    </div></div><div className="heat-footer"><div className="heat-legend"><span>{t('less')}</span>{[0,1,2,3,4].map(n=><i key={n} className={`heat-cell level-${n}`}/>)}<span>{t('more')}</span></div><div className="heat-stats"><span title={t('activity')}><Icon name="bolt" size={14} strokeWidth={2}/>{annual.count} {t('activity')}</span><span title={t('totalTime')}><Icon name="clock" size={14} strokeWidth={2}/>{duration(annual.elapsed)}</span><span title={t('distance')}><Icon name="distance" size={14} strokeWidth={2}/>{km(annual.distance)} km</span></div></div>
  </Panel>;
}
export function Calendar({data,lang,month,selected,onMonth,onSelect}:{data:Dashboard;lang:Language;month:string;selected:string;onMonth:(s:string)=>void;onSelect:(s:string)=>void}){
  const t=translator(lang),[y,m]=month.split('-').map(Number),start=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7,count=new Date(Date.UTC(y,m,0)).getUTCDate();
  const label=new Intl.DateTimeFormat(lang==='zh'?'zh-CN':'en',{year:'numeric',month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,1)));
  function change(delta:number){onMonth(dateKey(new Date(Date.UTC(y,m-1+delta,1))).slice(0,7));}
  return <Panel title={t('calendar')} className="calendar-panel"><div className="calendar-title"><button className="icon-button" aria-label={lang==='zh'?'上个月':'Previous month'} onClick={()=>change(-1)}><Icon name="left" size={18}/></button><h3 aria-live="polite">{label}</h3><button className="icon-button" aria-label={lang==='zh'?'下个月':'Next month'} onClick={()=>change(1)}><Icon name="right" size={18}/></button></div>
    <div className="calendar-summary"><strong>{data.monthStats.count}</strong> {t('activity')}<span>·</span><strong>{km(data.monthStats.distance)}</strong> km<span>·</span><strong>{duration(data.monthStats.elapsed)}</strong></div>
    <div className="calendar-shortcuts"><button className="text-button" onClick={()=>onMonth(monthNow())}>{t('todayMonth')}</button>{data.latest&&<button className="text-button" onClick={()=>onMonth(data.latest!.date.slice(0,7))}>{t('latestMonth')}</button>}</div>
    <div className="calendar-grid"><div className="calendar-weekdays">{t('weekdays').split(',').map(day=><span key={day}>{day}</span>)}</div><div className="calendar-days">{Array.from({length:Math.ceil((start+count)/7)*7},(_,i)=>{
      const n=i-start+1,key=`${month}-${String(n).padStart(2,'0')}`,d=data.calendar[key];
      return n<1||n>count?<span key={i} className="calendar-blank"/>:<button key={i} className={`${d?.count?'active':''} ${key===selected?'selected':''}`} disabled={!d?.count} aria-pressed={key===selected} aria-label={`${key}, ${d?.count||0} ${t('activity')}, ${km(d?.distance||0)} km`} onClick={()=>onSelect(key)}><span>{n}</span>{d?.count?<small>{km(d.distance)}k</small>:<small aria-hidden="true">&nbsp;</small>}</button>;
    })}</div></div>
    {selected.startsWith(month)&&data.calendar[selected]&&<div className="calendar-selection"><strong>{selected}</strong><span>{data.calendar[selected].count} {t('activity')} · {km(data.calendar[selected].distance)} km</span></div>}
  </Panel>;
}
type Feature={properties:Record<string,any>;geometry:{type:string;coordinates:any[]}};
export function Footprint({data,lang,region,onSelect}:{data:Dashboard;lang:Language;region:string;onSelect:(key:string)=>void}){
  const t=translator(lang),visible=useVisible(),[geo,setGeo]=useState<{features:Feature[]}|null>(null),[error,setError]=useState(false);
  useEffect(()=>{if(!visible.visible)return;const c=new AbortController();setError(false);setGeo(null);fetch('/api/geo?scope=china',{signal:c.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(setGeo).catch(e=>{if(e.name!=='AbortError')setError(true);});return()=>c.abort();},[visible.visible]);
  const merc=([x,y]:number[])=>[x,-Math.log(Math.tan(Math.PI/4+Math.max(-80,Math.min(80,y))*Math.PI/360))*180/Math.PI];
  const bounds=[73,3,135,54],a=merc([bounds[0],bounds[3]]),b=merc([bounds[2],bounds[1]]),scale=Math.min(590/(b[0]-a[0]),330/(b[1]-a[1]));
  function path(f:Feature){const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.type==='MultiPolygon'?f.geometry.coordinates:[];return polygons.map((rings:any[])=>rings.map((ring:number[][])=>ring.map((c,i)=>{const [x,y]=merc(c);return `${i?'L':'M'}${(20+(590-(b[0]-a[0])*scale)/2+(x-a[0])*scale).toFixed(2)},${(15+(330-(b[1]-a[1])*scale)/2+(y-a[1])*scale).toFixed(2)}`;}).join('')+'Z').join('')).join('');}
  return <section className="panel footprint-panel" ref={visible.ref}><div className="panel-heading"><h2>{t('footprint')}</h2><span className="muted tiny"><strong className="accent">{data.profile.provinces}</strong> / {geo?.features.length||34} {t('provinces')}</span></div>
    <p className="muted tiny">{t('byStart')}</p>
    {error?<p className="empty-state">{t('geographyError')}</p>:<svg className={`footprint-svg ${region?'has-selection':''}`} viewBox="0 0 630 360" role="img" aria-label={t('footprint')}>{geo?.features.map((f,i)=>{const key=String(f.properties.adcode),entry=data.regions[key],name=entry?.name||f.properties.name||f.properties.NAME;return <path key={key||i} d={path(f)} fillRule="evenodd" className={`${entry?'visited':''} ${region===key?'selected':''}`} tabIndex={entry?0:undefined} role={entry?'button':undefined} aria-label={`${name}: ${entry?.count||0} ${t('activity')}`} aria-pressed={region===key} onClick={()=>entry&&onSelect(key)} onKeyDown={e=>{if(entry&&(e.key==='Enter'||e.key===' ')){e.preventDefault();onSelect(key);}}}><title>{name} · {entry?.count||0} · {km(entry?.distance||0)} km</title></path>;})}</svg>}
    <div className="footprint-bottom">{region&&data.regions[region]?<><strong>{data.regions[region].name}</strong><span>{data.regions[region].count} {t('activity')} · {km(data.regions[region].distance)} km</span><button className="text-button" onClick={()=>onSelect('')}>{t('clear')}</button></>:<span className="muted tiny">{lang==='zh'?'点击已点亮地区筛选活动':'Select a visited region to filter activities'}</span>}</div>
  </section>;
}
export function Records({data,years,year,onYear,lang,selected,onSelect,onPage,distance,onDistance}:{data:Dashboard;years:number[];year:string;onYear:(year:string)=>void;lang:Language;selected:string;onSelect:(a:Activity)=>void;onPage:(page:number)=>void;distance:string;onDistance:(s:string)=>void}){
  const t=translator(lang);
  return <Panel id="activity-records" title={t('records')} tools={<label className="select-label"><span className="sr-only">{t('distance')}</span><select value={distance} onChange={e=>onDistance(e.target.value)}><option value="0">{t('allDistance')}</option>{[10,20,40].map(n=><option key={n} value={n}>{n} km+</option>)}</select></label>} className="records-panel">
    <div className="record-years" role="group" aria-label={t('year')}><button className={year==='all'?'active':''} aria-pressed={year==='all'} onClick={()=>onYear('all')}>{lang==='zh'?'全部':'ALL'}</button>{years.map(value=><button key={value} className={year===String(value)?'active':''} aria-pressed={year===String(value)} onClick={()=>onYear(String(value))}>{value}</button>)}</div>
    <p className="record-count muted tiny">{lang==='zh'?`显示 ${data.total?(data.page-1)*16+1:0}–${Math.min(data.page*16,data.total)} 条 · 共 ${data.total} 条 · 每页16条`:`Showing ${data.total?(data.page-1)*16+1:0}–${Math.min(data.page*16,data.total)} of ${data.total} · 16 per page`}</p>
    {selected&&!data.records.some(a=>a.id===selected)&&<p className="muted tiny">{t('notOnPage')}</p>}
    <div className="activity-table" role="table" aria-label={t('records')}><div className="activity-table-head" role="row">{(['date','type','name','distance','pace','elevation','hr','elapsed'] as const).map(k=><span key={k} role="columnheader">{t(k)}</span>)}</div>
      {data.records.map(a=><div className={`activity-row ${selected===a.id?'selected':''}`} role="row" key={a.id} tabIndex={0} aria-selected={selected===a.id} onClick={()=>onSelect(a)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(a);}}}>
        <span role="cell" className="record-date">{a.date}<small>{a.localStart?.slice(11,16)}</small></span><span role="cell" className="record-type"><SportIcon sport={a.sport}/><span>{sportLabels[lang][a.sport]}</span></span><strong role="cell" className="record-name">{a.name}</strong>
        <span role="cell" className="record-value"><small className="mobile-label">{t('distance')}</small><strong>{km(a.distance)}</strong> <small>km</small></span>
        <span role="cell" className="record-value"><small className="mobile-label">{t('pace')}</small>{pace(a.distance>0&&a.moving?a.moving/a.distance*1000:null)}<small>/km</small></span>
        <span role="cell" className="record-value"><small className="mobile-label">{t('elevation')}</small>{a.elevation==null?'—':Math.round(a.elevation)} <small>m</small></span>
        <span role="cell" className="record-value"><small className="mobile-label">{t('hr')}</small>{a.hr==null?'—':Math.round(a.hr)} <small>bpm</small></span>
        <span role="cell" className="record-value"><small className="mobile-label">{t('elapsed')}</small>{duration(a.elapsed)}</span>
      </div>)}
    </div>{!data.total&&<ApiState lang={lang}/>}
    {data.pages>0&&<nav className="pagination" aria-label={lang==='zh'?'活动分页':'Activity pages'}><button disabled={data.page<=1} onClick={()=>onPage(data.page-1)}><Icon name="left" size={17}/>{t('previous')}</button><span>{lang==='zh'?`第 ${data.page} 页 / 共 ${data.pages} 页`:`${data.page} / ${data.pages}`}</span><button disabled={data.page>=data.pages} onClick={()=>onPage(data.page+1)}>{t('next')}<Icon name="right" size={17}/></button></nav>}
  </Panel>;
}
