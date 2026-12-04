import { lazy,Suspense,useCallback,useEffect,useRef,useState } from 'react';
import type { Activity,Dashboard,Language,Sport,SyncStatus,Theme } from './types';
import { apiUrl,monthNow,sportLabels,translator,useApi } from './lib';
import { ApiState,MapLoading } from './components/Common';
import { Icon } from './components/Icons';
import { Calendar,Profile,Records } from './components/Home';
const RouteMap=lazy(()=>import('./components/RouteMap'));
const Tracks=lazy(()=>import('./components/Pages').then(m=>({default:m.Tracks})));
const DownloadTracks=lazy(()=>import('./components/Pages').then(m=>({default:m.DownloadTracks})));
const Summary=lazy(()=>import('./components/Pages').then(m=>({default:m.Summary})));
function locationState(){return {path:location.pathname,q:Object.fromEntries(new URLSearchParams(location.search))};}
function focusAndScroll(element:HTMLElement|null,block:ScrollLogicalPosition='start'){
  if(!element)return;
  element.focus({preventScroll:true});
  element.scrollIntoView({block,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
export default function App(){
  const [locationValue,setLocation]=useState(locationState),[lang,setLang]=useState<Language>('zh');
  const [theme,setTheme]=useState<Theme>('dark'),[returnActivity,setReturnActivity]=useState('');
  const homeMap=useRef<HTMLDivElement>(null);
  const t=translator(lang),{path,q}=locationValue,page=path==='/tracks'?'tracks':path==='/summary'?'summary':'home';
  const sport:Sport=page!=='home'&&['run','hike','trail','ride'].includes(q.sport)?q.sport as Sport:page==='summary'&&q.sport!=='all'?'run':'all';
  const year=q.year||(page==='summary'?monthNow().slice(0,4):'all'),month=/^\d{4}-\d{2}$/.test(q.month||'')?q.month:monthNow();
  const config=useApi<{name:string;nameEn?:string;mapboxToken:string;accessMode:string}>('/api/config'),status=useApi<SyncStatus>('/api/status');
  const brandName=lang==='zh'?(!config.data?.name||config.data.name==='运动足迹'?'户外足迹':config.data.name):config.data?.nameEn||'Outdoor Trails';
  const [trackSelection,setTrackSelection]=useState('');
  const previousPath=useRef(path);
  useEffect(()=>{const fn=()=>{const next=locationState();if(next.path==='/tracks'&&previousPath.current!==next.path){next.q={};history.replaceState({},'',next.path);sessionStorage.removeItem('oa-page:/tracks');}previousPath.current=next.path;setLocation(next);};addEventListener('popstate',fn);return()=>removeEventListener('popstate',fn);},[]);
  useEffect(()=>{document.documentElement.lang=lang==='zh'?'zh-CN':'en';document.title=t(page==='tracks'?'tracksTitle':page==='summary'?'reviewTitle':'home')+' · '+brandName;},[lang,page,brandName]);
  useEffect(()=>{
    document.documentElement.dataset.theme=theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#142127':'#F3F3EC');
    document.querySelectorAll<HTMLLinkElement>('link[data-theme-icon]').forEach(icon=>{icon.href=`/favicon-${theme}.${icon.dataset.themeIcon}`;});
  },[theme]);
  useEffect(()=>{setTrackSelection('');},[page,sport,year,status.data?.version]);
  const navigate=useCallback((params:Record<string,string|null>,target=path,scroll=false)=>{
    const query=new URLSearchParams(target===path?location.search:target==='/tracks'?'':sessionStorage.getItem('oa-page:'+target)||'');
    for(const [key,value]of Object.entries(params)){if(value===null||value==='')query.delete(key);else query.set(key,value);}
    const url=target+(query.size?'?'+query:'');history.pushState({},'',url);if(target!=='/tracks')sessionStorage.setItem('oa-page:'+target,query.toString());dispatchEvent(new PopStateEvent('popstate'));if(scroll)window.scrollTo({top:0});
  },[path]);
  const home=useApi<Dashboard>(apiUrl('dashboard',{month,date:q.date,page:q.page||'1',v:status.data?.version}));
  const selected=home.data?.records.some(a=>a.id===q.activity)?q.activity:home.data?.records[0]?.id||'';
  const selectedActivity=home.data?.records.find(a=>a.id===selected);
  function selectActivity(activity:Activity){
    if(q.activity!==activity.id)navigate({activity:activity.id});
    if(!matchMedia('(max-width:800px), (max-width:1100px) and (orientation:landscape)').matches)return;
    setReturnActivity(activity.id);
    const bounds=homeMap.current?.getBoundingClientRect();
    if(matchMedia('(orientation:portrait)').matches||!bounds||bounds.bottom<=0||bounds.top>=innerHeight){
      requestAnimationFrame(()=>focusAndScroll(homeMap.current));
    }
  }
  function backToRecords(){focusAndScroll(document.getElementById('activity-'+returnActivity)||document.getElementById('activity-records'),'center');}
  const mapProps={lang,theme,token:config.data?.mapboxToken||'',loadingConfig:config.loading,version:status.data?.version};
  const map=<Suspense fallback={<MapLoading lang={lang}/>}><RouteMap {...mapProps} selected={page==='tracks'?trackSelection:selected}/></Suspense>;
  const currentYear=Number(monthNow().slice(0,4)),firstYear=Math.min(currentYear,...(home.data?.years||[])),years=Array.from({length:currentYear-firstYear+1},(_,i)=>currentYear-i);
  return <><a className="skip-link" href="#main">{lang==='zh'?'跳至内容':'Skip to content'}</a><header className="site-header"><div className="header-inner"><a className="brand" href="/" onClick={e=>{e.preventDefault();navigate({},'/',true);}}>{brandName}</a>
    <nav className="main-nav" aria-label={lang==='zh'?'主导航':'Main navigation'}>{(['home','tracks','summary'] as const).map(p=><a key={p} className={page===p?'active':''} aria-current={page===p?'page':undefined} href={p==='home'?'/':'/'+p} onClick={e=>{e.preventDefault();navigate({},p==='home'?'/':'/'+p,true);}}>{t(p)}</a>)}</nav>
    <div className="header-settings"><button className="icon-button" onClick={()=>setTheme(v=>v==='dark'?'light':'dark')} aria-label={theme==='dark'?t('switchLight'):t('switchDark')} title={theme==='dark'?t('switchLight'):t('switchDark')}><Icon name={theme==='dark'?'sun':'moon'}/></button><button className="language-button" onClick={()=>setLang(l=>l==='zh'?'en':'zh')} aria-label={lang==='zh'?'Switch to English':'切换为中文'}>{lang==='zh'?'EN':'中'}</button></div>
  </div></header><main id="main" className="site-main">
    {page!=='home'&&<div className="page-heading"><h1>{t(page==='tracks'?'tracksTitle':'reviewTitle')}</h1><div className="page-filters"><label><span className="sr-only">{t('sport')}</span><select value={sport} onChange={e=>navigate({sport:e.target.value,activity:null})}>{Object.entries(sportLabels[lang]).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label><span className="sr-only">{t('year')}</span><select value={year} onChange={e=>navigate({year:e.target.value,activity:null})}><option value="all">{t('allYears')}</option>{years.map(y=><option key={y} value={y}>{y}</option>)}</select></label>{page==='tracks'&&<Suspense fallback={<span className="icon-button"/>}><DownloadTracks lang={lang} params={{sport,year}}/></Suspense>}</div></div>}
    {page==='home'?(home.data?<div className="home-grid"><Profile data={home.data} lang={lang}/><Calendar data={home.data} lang={lang} month={month} selected={q.date||''} onMonth={value=>navigate({month:value,date:null,activity:null,page:'1'})} onSelect={date=>navigate({date:q.date===date?null:date,page:'1',activity:null})}/><div className="home-map-area" ref={homeMap} tabIndex={-1} aria-label={t('map')}><div className="home-map-heading"><div><h2>{t('map')}</h2>{selectedActivity&&<p title={selectedActivity.name}>{selectedActivity.date} · {selectedActivity.name}</p>}</div>{returnActivity&&home.data.records.some(a=>a.id===returnActivity)&&<button className="text-button map-back-records" onClick={backToRecords}><Icon name="left" size={16}/>{t('backRecords')}</button>}</div>{map}</div><Records data={home.data} lang={lang} selected={selected} onSelect={selectActivity} onClearDate={()=>navigate({date:null,page:'1',activity:null})} date={q.date} onPage={number=>{navigate({page:String(number),activity:null});document.getElementById('activity-records')?.scrollIntoView({block:'start'});}}/></div>:<ApiState loading={home.loading} error={home.error} retry={home.retry} lang={lang}/>):page==='tracks'?<Suspense fallback={<ApiState loading lang={lang}/>}><Tracks key={sport+':'+year+':'+status.data?.version} lang={lang} params={{sport,year,v:status.data?.version}} selected={trackSelection} onSelect={id=>setTrackSelection(v=>v===id?'':id)} mapContent={map}/></Suspense>:<Suspense fallback={<ApiState loading lang={lang}/>}><Summary key={sport+':'+year+':'+status.data?.version} lang={lang} params={{sport,year,v:status.data?.version}} mapProps={mapProps}/></Suspense>}
  </main><footer className="site-footer sync-time"><span>{t('synced')} · {status.data?.lastSuccess?new Date(status.data.lastSuccess).toLocaleString(lang==='zh'?'zh-CN':'en-GB',{timeZone:'Asia/Shanghai'}):'—'}</span></footer></>;

}
