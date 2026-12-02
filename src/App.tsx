import { lazy,Suspense,useCallback,useEffect,useState } from 'react';
import type { Activity,Dashboard,Language,Sport,SyncStatus,Theme } from './types';
import { apiUrl,monthNow,sportLabels,translator,useApi } from './lib';
import { ApiState } from './components/Common';
import { Icon } from './components/Icons';
import { Calendar,Footprint,Heatmap,Profile,Records } from './components/Home';
const RouteMap=lazy(()=>import('./components/RouteMap'));
const Tracks=lazy(()=>import('./components/Pages').then(m=>({default:m.Tracks})));
const Summary=lazy(()=>import('./components/Pages').then(m=>({default:m.Summary})));

function locationState(){return {path:location.pathname,q:Object.fromEntries(new URLSearchParams(location.search))};}
export default function App(){
  const [locationValue,setLocation]=useState(locationState),[lang,setLang]=useState<Language>(()=>localStorage.getItem('oa-language')==='en'?'en':'zh');
  const [theme,setTheme]=useState<Theme>(()=>localStorage.getItem('oa-theme')==='light'?'light':'dark');
  const t=translator(lang),{path,q}=locationValue,page=path==='/tracks'?'tracks':path==='/summary'?'summary':'home';
  const sport:Sport=page!=='home'&&['run','hike','trail','ride'].includes(q.sport)?q.sport as Sport:'all';
  const recordYear=q.recordYear||monthNow().slice(0,4);
  const year=page==='home'?recordYear:q.year||'all',heatYear=/^\d{4}$/.test(q.heatYear||'')?Number(q.heatYear):Number(monthNow().slice(0,4)),month=q.month||monthNow(),selected=q.activity||'';
  const config=useApi<{name:string;mapboxToken:string;accessMode:string}>('/api/config'),status=useApi<SyncStatus>('/api/status');
  useEffect(()=>{
    const fn=()=>{const next=locationState();
      if(next.path!==path&&next.q.activity){delete next.q.activity;const query=new URLSearchParams(next.q);history.replaceState({},'',next.path+(query.size?'?'+query:''));sessionStorage.setItem('oa-page:'+next.path,query.toString());}
      setLocation(next);
    };
    addEventListener('popstate',fn);return()=>removeEventListener('popstate',fn);
  },[path]);
  useEffect(()=>{document.documentElement.lang=lang==='zh'?'zh-CN':'en';localStorage.setItem('oa-language',lang);document.title=`${t(page)} · ${config.data?.name||'运动足迹'}`;},[lang,page,config.data]);
  useEffect(()=>{
    localStorage.setItem('oa-theme',theme);document.documentElement.dataset.theme=theme;document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#171717':'#f5f5f5');
  },[theme]);
  useEffect(()=>{const timer=setInterval(status.retry,60000);return()=>clearInterval(timer);},[]);
  useEffect(()=>{if(status.data)window.dispatchEvent(new Event('oa-refresh-data'));},[status.data?.version]);
  const navigate=useCallback((params:Record<string,string|null>,target=path,scroll=false)=>{
    const query=new URLSearchParams(target===path?location.search:sessionStorage.getItem('oa-page:'+target)||'');
    if(target!==path)query.delete('activity');
    for(const [key,value]of Object.entries(params)){if(value===null||value==='')query.delete(key);else query.set(key,value);}
    const url=target+(query.size?'?'+query:'');history.pushState({},'',url);sessionStorage.setItem('oa-page:'+target,query.toString());dispatchEvent(new PopStateEvent('popstate'));if(scroll)window.scrollTo({top:0});
  },[path]);
  const filters={sport,year,heatYear,date:q.date,region:q.region,distance:q.distance||'0',page:q.page||'1',month};
  const home=useApi<Dashboard>(apiUrl('dashboard',{...filters,v:status.data?.version}));
  const choose=(id:string)=>{navigate({activity:selected===id?null:id});if(selected!==id)setTimeout(()=>document.getElementById('route-map')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'}),0);};
  const chooseActivity=(a:Activity)=>{if(selected===a.id){navigate({activity:null});return;}choose(a.id);};
  const chooseLatest=(a:Activity)=>{navigate({activity:a.id,recordYear:String(a.year),heatYear:String(a.year),date:null,region:null,distance:'0',page:'1',month:a.date.slice(0,7)});setTimeout(()=>document.getElementById('route-map')?.scrollIntoView({behavior:'smooth',block:'start'}),0);};
  const selectDate=(date:string)=>navigate({date:q.date===date?null:date,recordYear:date.slice(0,4),month:date.slice(0,7),page:'1',activity:null});
  const map=<Suspense fallback={<div className="panel map-loading">{t('loading')}</div>}><RouteMap lang={lang} theme={theme} token={config.data?.mapboxToken||''} version={status.data?.version} region={page==='home'?q.region:undefined} regionName={page==='home'?home.data?.regions[q.region]?.name:undefined} date={page==='home'?q.date:undefined} distance={page==='home'?q.distance:undefined} onClearRegion={()=>navigate({region:null,activity:null,page:'1'})} selected={selected} onClear={()=>navigate({activity:null})}/></Suspense>;
  const currentYear=Number(monthNow().slice(0,4)),firstYear=Math.min(currentYear,...(home.data?.years||[])),years=Array.from({length:currentYear-firstYear+1},(_,i)=>currentYear-i);
  return <><header className="site-header"><div className="header-inner"><a className="brand" href="/" onClick={e=>{e.preventDefault();navigate({sport},'/',true);}}><span className="brand-mark"><Icon name="map" size={25}/></span><span>{config.data?.name||'运动足迹'}<small>OUTDOOR ACTIVITIES</small></span></a>
    <nav className="main-nav" aria-label={lang==='zh'?'主导航':'Main navigation'}>{(['home','tracks','summary'] as const).map(p=><a key={p} className={page===p?'active':''} aria-current={page===p?'page':undefined} href={p==='home'?'/':'/'+p} onClick={e=>{e.preventDefault();navigate({sport},p==='home'?'/':'/'+p,true);}}>{t(p)}</a>)}</nav>
    <div className="header-settings"><button className="theme-toggle icon-button" onClick={()=>setTheme(value=>value==='dark'?'light':'dark')} aria-label={theme==='dark'?t('switchLight'):t('switchDark')} title={theme==='dark'?t('switchLight'):t('switchDark')}><Icon name={theme==='dark'?'sun':'moon'} size={16} strokeWidth={2}/></button><button className="language-button" onClick={()=>setLang(l=>l==='zh'?'en':'zh')} aria-label={lang==='zh'?'Switch to English':'切换为中文'}>{lang==='zh'?'EN':'中'}</button><a className="github-link" href="https://github.com/atwhis/outdoor_activities" target="_blank" rel="noreferrer" aria-label="GitHub"><svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.87c-2.78.6-3.37-1.18-3.37-1.18-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.1.64-1.35-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.94.36.31.68.92.68 1.85v2.77c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/></svg></a></div>
  </div></header>
  <main className="site-main"><div className="page-heading"><div><span className="eyebrow">{page==='home'?'YOUR PERSONAL MOVEMENT JOURNAL':'OUTDOOR ACTIVITIES'}</span><h2>{t(page)}</h2></div>{page!=='home'&&<div className="page-filters"><label><span>{t('sport')}</span><select value={sport} onChange={e=>navigate({sport:e.target.value,page:'1',activity:null,date:null,region:null})}>{Object.entries(sportLabels[lang]).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label><span>{t('year')}</span><select value={year} onChange={e=>navigate({year:e.target.value,activity:null})}><option value="all">{t('allYears')}</option>{years.map(y=><option key={y} value={y}>{y}</option>)}</select></label></div>}</div>
    {page==='home'&&q.date&&<div className="active-filters"><span>{q.date&&`${t('selected')}: ${q.date}`}</span><button className="text-button" onClick={()=>navigate({date:null,activity:null,page:'1'})}>{t('clear')} <Icon name="close" size={14}/></button></div>}
    {home.error&&<ApiState error retry={home.retry} lang={lang}/>}
    {page==='home'?(home.data?<div className="home-grid"><Profile data={home.data} lang={lang} onSelect={chooseLatest}/><Heatmap data={home.data.heat} year={heatYear} years={years} onYear={value=>navigate({heatYear:String(value),date:null,page:'1',activity:null})} lang={lang} selected={q.date||''} onSelect={selectDate}/><Calendar data={home.data} lang={lang} month={month} selected={q.date||''} onMonth={value=>navigate({month:value})} onSelect={selectDate}/><Footprint data={home.data} lang={lang} region={q.region||''} onSelect={region=>navigate({region:q.region===region?null:region,page:'1',activity:null})}/>{map}<Records data={home.data} years={years} year={recordYear} onYear={value=>navigate({recordYear:value,page:'1',activity:null,date:null})} lang={lang} selected={selected} onSelect={chooseActivity} distance={q.distance||'0'} onDistance={distance=>navigate({distance,page:'1',activity:null})} onPage={number=>{navigate({page:String(number)});setTimeout(()=>document.getElementById('activity-records')?.scrollIntoView({block:'start'}),0);}}/></div>:<ApiState loading lang={lang}/>):page==='tracks'?<div className="tracks-layout"><Suspense fallback={<ApiState loading lang={lang}/>}><Tracks key={`${sport}:${year}`} lang={lang} params={{sport,year,v:status.data?.version}} selected={selected} onSelect={choose} mapContent={map}/></Suspense></div>:<Suspense fallback={<ApiState loading lang={lang}/>}><Summary key={`${sport}:${year}:${q.period||'month'}`} lang={lang} params={{sport,year,v:status.data?.version}} period={q.period||'month'} onPeriod={period=>navigate({period,activity:null})}/></Suspense>}
    {status.data&&<details className="sync-status"><summary><span className={`status-indicator ${status.data.error?'warning':''}`}/><span>{status.data.authRequired?t('authRequired'):status.data.error?t('syncError'):!status.data.summaryComplete&&status.data.count?t('importing'):status.data.lastSuccess?`${t('synced')} · ${new Date(status.data.lastSuccess).toLocaleString(lang==='zh'?'zh-CN':'en-GB')}`:t('noData')}</span></summary><div><p>{t('syncInfo')}</p><dl><div><dt>{t('imported')}</dt><dd>{status.data.count}</dd></div><div><dt>{t('excluded')}</dt><dd>{status.data.excluded}</dd></div>{status.data.issues>0&&<div><dt>{t('importIssues')}</dt><dd>{status.data.issues}</dd></div>}<div><dt>{t('scheduled')}</dt><dd>{new Date(status.data.nextRun).toLocaleString(lang==='zh'?'zh-CN':'en-GB',{timeZone:'Asia/Shanghai'})} UTC+8</dd></div><div><dt>{t('syncCompleted')}</dt><dd>{status.data.complete}</dd></div><div><dt>{t('syncPending')}</dt><dd>{status.data.pending}</dd></div>{status.data.missing>0&&<div><dt>{t('syncMissing')}</dt><dd>{status.data.missing}</dd></div>}</dl>{status.data.error&&<p className="sync-error">{status.data.error}</p>}{status.data.authRequired&&<p><a href="https://developer.garmin.com/gc-developer-program/personal/personal-api/" target="_blank" rel="noreferrer">{lang==='zh'?'Garmin Personal API Key 配置说明':'Garmin Personal API key setup'}</a></p>}</div></details>}
  </main><footer className="site-footer"><span>{config.data?.name||'运动足迹'} · {t('built')}</span><span>{config.data?.accessMode==='public'?t('public'):t('private')} · Garmin Connect</span></footer></>;
}
