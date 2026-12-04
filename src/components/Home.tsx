import type { Activity,Dashboard,Language } from '../types';
import { duration,km,wholeKm,pace,sportLabels,translator } from '../lib';
import { ApiState,Panel } from './Common';
import { Icon,SportIcon } from './Icons';
export function Profile({data,lang}:{data:Dashboard;lang:Language}){
 const t=translator(lang),p=data.profile;
 return <section className="profile-panel" data-enter><div className="profile-scene" aria-hidden="true"/><div className="profile-copy"><h1>{lang==='zh'?<>每一步，<br/>都有迹可循。</>:<>Every step<br/>leaves a trace.</>}</h1><p className="profile-count"><strong>{p.count.toLocaleString()}</strong>{lang==='zh'?<>次<span> / 累计</span></>:<span> Total activities</span>}</p></div><div className="profile-numbers"><p>{t('totalTime')} <strong>{duration(p.elapsed)}</strong></p><div className="profile-total"><strong>{wholeKm(p.distance)}</strong><span>km / {t('distance')}</span></div></div></section>;
}
const dateKey=(date:Date)=>date.toISOString().slice(0,10);
export function Calendar({data,lang,month,selected,onMonth,onSelect}:{data:Dashboard;lang:Language;month:string;selected:string;onMonth:(s:string)=>void;onSelect:(s:string)=>void}){
  const t=translator(lang),[y,m]=month.split('-').map(Number),start=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7,count=new Date(Date.UTC(y,m,0)).getUTCDate();
  const label=new Intl.DateTimeFormat(lang==='zh'?'zh-CN':'en',{year:'numeric',month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,1)));
  function change(delta:number){onMonth(dateKey(new Date(Date.UTC(y,m-1+delta,1))).slice(0,7));}
  return <Panel title={t('calendar')} className="calendar-panel"><div className="calendar-title"><button className="icon-button" aria-label={lang==='zh'?'上个月':'Previous month'} onClick={()=>change(-1)}><Icon name="left" size={18}/></button><h3 aria-live="polite">{label}</h3><button className="icon-button" aria-label={lang==='zh'?'下个月':'Next month'} onClick={()=>change(1)}><Icon name="right" size={18}/></button></div>
    <div className="calendar-summary"><strong>{data.monthStats.count}</strong>{lang==='zh'?'次活动':' activities'}<span>·</span><strong>{km(data.monthStats.distance)}</strong> km<span>·</span><strong>{duration(data.monthStats.elapsed)}</strong></div>
    <div className="calendar-grid"><div className="calendar-weekdays">{t('weekdays').split(',').map(day=><span key={day}>{day}</span>)}</div><div className="calendar-days">{Array.from({length:Math.ceil((start+count)/7)*7},(_,i)=>{
      const n=i-start+1,key=`${month}-${String(n).padStart(2,'0')}`,d=data.calendar[key];
      return n<1||n>count?<span key={i} className="calendar-blank"/>:<button key={i} className={`${d?.count?'active':''} ${key===selected?'selected':''}`} disabled={!d?.count} aria-pressed={key===selected} aria-label={`${key}, ${d?.count||0} ${t('activity')}, ${km(d?.distance||0)} km`} onClick={()=>onSelect(key)}><span>{n}</span>{d?.count?<small>{km(d.distance)}</small>:<small aria-hidden="true">&nbsp;</small>}</button>;
    })}</div></div>
    {selected.startsWith(month)&&data.calendar[selected]&&<div className="calendar-selection"><strong>{selected}</strong><span>{data.calendar[selected].count} {t('activity')} · {km(data.calendar[selected].distance)} km</span></div>}
  </Panel>;
}
export function Records({data,lang,selected,onSelect,onPage,date,onClearDate}:{data:Dashboard;lang:Language;selected:string;onSelect:(a:Activity)=>void;onPage:(page:number)=>void;date?:string;onClearDate:()=>void}){
  const t=translator(lang);
  return <Panel id="activity-records" title={t('records')} tools={date?<button className="text-button" onClick={onClearDate}>{date} · {t('clear')}</button>:undefined} className="records-panel">
    <p className="record-count muted tiny">{lang==='zh'?`显示 ${data.total?(data.page-1)*16+1:0}–${Math.min(data.page*16,data.total)} 条 · 共 ${data.total} 条 · 每页16条`:`Showing ${data.total?(data.page-1)*16+1:0}–${Math.min(data.page*16,data.total)} of ${data.total} · 16 per page`}</p>
    {selected&&!data.records.some(a=>a.id===selected)&&<p className="muted tiny">{t('notOnPage')}</p>}
    <div className="activity-table" role="table" aria-label={t('records')}><div className="activity-table-head" role="row">{(['date','type','name','distance','pace','elevation','hr','elapsed'] as const).map(k=><span key={k} role="columnheader">{t(k)}</span>)}</div>
      {data.records.map(a=><div id={'activity-'+a.id} className={`activity-row ${selected===a.id?'selected':''}`} role="row" key={a.id} tabIndex={0} aria-selected={selected===a.id} onClick={()=>onSelect(a)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(a);}}}>
        <span role="cell" className="record-date"><time dateTime={a.localStart||a.date}>{(a.localStart||a.date).replace('T',' ').slice(0,19)}</time></span><span role="cell" className="record-type" aria-label={sportLabels[lang][a.sport]} title={sportLabels[lang][a.sport]}><SportIcon sport={a.sport}/></span><strong role="cell" className="record-name">{a.name}</strong>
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
