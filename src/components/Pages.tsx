import { lazy,Suspense,useEffect,useState,type ReactNode } from 'react';
import type { Language,Stats,SummaryCard,Track } from '../types';
import { apiUrl,duration,km,pace,shortDate,sportLabels,translator,useApi,useVisible,colors } from '../lib';
import { ApiState,Metrics,Panel,SummaryMetrics } from './Common';
import { Icon } from './Icons';
const Chart=lazy(()=>import('./Chart'));

export function Tracks({lang,params,selected,onSelect,mapContent}:{lang:Language;params:Record<string,unknown>;selected:string;onSelect:(id:string)=>void;mapContent:ReactNode}){
  const t=translator(lang),[offset,setOffset]=useState(0),[sort,setSort]=useState('date'),[items,setItems]=useState<Track[]>([]),[exporting,setExporting]=useState(false),[exportError,setExportError]=useState(false);
  const result=useApi<{groups:Track[];stats:Stats;total:number;version:number}>(apiUrl('tracks',{...params,offset,sort}));
  useEffect(()=>{if(result.data)setItems(old=>offset===0?result.data!.groups:[...old.slice(0,offset),...result.data!.groups]);},[result.data]);
  function changeSort(value:string){setSort(value);setOffset(0);}
  async function download(){
    setExporting(true);setExportError(false);
    try{const r=await fetch(apiUrl('export/tracks',{...params,sort,theme:document.documentElement.dataset.theme}));if(!r.ok)throw Error();const url=URL.createObjectURL(await r.blob()),a=document.createElement('a');a.href=url;a.download='outdoor-tracks.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{setExportError(true);}finally{setExporting(false);}
  }
  return <><section className="panel track-overview"><span className="eyebrow">{t('tracks')}</span>{result.data?<><div className="track-stat-grid"><div><span>{t('activity')}</span><strong className="accent">{result.data.stats.count}</strong></div><div><span>{t('distance')}</span><strong>{km(result.data.stats.distance)} <small>km</small></strong></div><div><span>{t('moving')}</span><strong>{duration(result.data.stats.moving)}</strong></div><div><span>{t('averagePace')}</span><strong>{pace(result.data.stats.pace)} <small>/km</small></strong></div></div><p className="muted tiny">{result.data.total} {t('group')} · {t('trackNote')}</p></>:<ApiState loading error={result.error} retry={result.retry} lang={lang}/>}</section>
    {mapContent}<Panel title={t('tracks')} className="track-wall" tools={<div className="wall-tools"><label><span className="sr-only">{t('tracks')}</span><select value={sort} onChange={e=>changeSort(e.target.value)}><option value="date">{t('sortDate')}</option><option value="distance">{t('sortDistance')}</option></select></label><button className="icon-button" title={exporting?t('exporting'):t('export')} aria-label={t('export')} disabled={exporting||!items.length} onClick={()=>void download()}><Icon name="download"/></button></div>}>
      <div className="tracks-grid">{items.map(g=><button key={g.activity.id} className={`track-tile ${selected===g.activity.id?'selected':''}`} aria-pressed={selected===g.activity.id} onClick={()=>onSelect(g.activity.id)} title={`${g.activity.name} · ${shortDate(g.activity.date,lang)} · ${km(g.activity.distance)} km · ×${g.count}`}><svg viewBox="0 0 160 110" aria-label={g.activity.name}><polyline points={g.activity.preview} stroke={colors[g.activity.sport]} fill="none" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg><span className="track-caption"><span>{sportLabels[lang][g.activity.sport]}</span><b>×{g.count}</b></span><span className="track-hover">{km(g.activity.distance)} km · {g.activity.date}</span></button>)}</div>
      {result.error&&<ApiState error retry={result.retry} lang={lang}/>} {!items.length&&!result.loading&&!result.error&&<ApiState lang={lang}/>}
      {result.data&&items.length<result.data.total&&<button className="load-more" disabled={result.loading} onClick={()=>setOffset(items.length)}>{result.loading?t('loading'):t('loadMore')} · {items.length}/{result.data.total}</button>}
      {exportError&&<p role="status">{t('error')}</p>}
    </Panel></>;
}
export function Summary({lang,params,period,onPeriod}:{lang:Language;params:Record<string,unknown>;period:string;onPeriod:(s:string)=>void}){
  const t=translator(lang),[offset,setOffset]=useState(0),[items,setItems]=useState<SummaryCard[]>([]);
  const result=useApi<{cards:SummaryCard[];total:number;years:number[];version:number}>(apiUrl('summary',{...params,period,offset}));
  useEffect(()=>{if(result.data)setItems(old=>offset===0?result.data!.cards:[...old.slice(0,offset),...result.data!.cards]);},[result.data]);
  return <><div className="summary-toolbar"><div className="segmented" role="group" aria-label={t('summary')}>{(['year','month','week','life'] as const).map(p=><button key={p} aria-pressed={p===period} className={p===period?'active':''} onClick={()=>{setOffset(0);onPeriod(p);}}>{t(`${p}Period`)}</button>)}</div><span className="muted">{result.data?.total||0} {t('periods')}</span></div>
    <div className="summary-grid">{items.map(card=><SummaryItem key={card.key} card={card} lang={lang}/>)}</div>
    {result.error&&<ApiState error retry={result.retry} lang={lang}/>} {!items.length&&!result.error&&<ApiState loading={result.loading} lang={lang}/>}
    {result.data&&items.length<result.data.total&&<button className="load-more" disabled={result.loading} onClick={()=>setOffset(items.length)}>{result.loading?t('loading'):t('loadMore')} · {items.length}/{result.data.total}</button>}
  </>;
}
function SummaryItem({card,lang}:{card:SummaryCard;lang:Language}){
  const t=translator(lang),visible=useVisible();return <article className="panel summary-card" ref={visible.ref}><div className="summary-card-title"><h2>{card.key==='Life'?t('lifePeriod'):card.key}</h2><strong>{km(card.distance)} <small>km</small></strong></div><SummaryMetrics stats={card} lang={lang}/>{visible.visible?<Suspense fallback={<div className="chart-placeholder"/>}><Chart bars={card.bars}/></Suspense>:<div className="chart-placeholder"/>}</article>;
}
