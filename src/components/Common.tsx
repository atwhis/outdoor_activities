import type { ReactNode } from 'react';
import type { Activity,Language,Stats } from '../types';
import { duration,km,pace,translator,type TextKey } from '../lib';

export function Panel({title,tools,children,className='',id}:{title:string;tools?:ReactNode;children:ReactNode;className?:string;id?:string}){
  return <section id={id} className={`panel ${className}`}><div className="panel-heading"><h2>{title}</h2>{tools}</div>{children}</section>;
}
export function ApiState({loading,error,retry,lang}:{loading?:boolean;error?:boolean;retry?:()=>void;lang:Language}){
  const t=translator(lang);return <div className="empty-state" role="status">{error?t('error'):loading?t('loading'):t('empty')}{error&&retry&&<button onClick={retry}>{t('retry')}</button>}</div>;
}
export function Metrics({activity,stats,lang,compact=false}:{activity?:Activity;stats?:Stats;lang:Language;compact?:boolean}){
  const t=translator(lang),a=activity;
  const items:[TextKey,string,string][]=[['distance',km(a?a.distance:stats?.distance),'km'],['pace',pace(a?(a.distance>0&&a.moving?a.moving/a.distance*1000:null):stats?.pace),'/km'],['elevation',a?.elevation==null&&a?'—':Math.round(a?a.elevation!:stats?.elevation||0).toLocaleString(),'m'],['hr',a?.hr==null&&a?'—':stats?.hr==null&&!a?'—':Math.round(a?a.hr!:stats!.hr!).toString(),'bpm'],['elapsed',duration(a?a.elapsed:stats?.elapsed),'']];
  return <div className={`metrics ${compact?'compact':''}`}>{items.map(([key,value,unit])=><div key={key}><span>{t(key)}</span><strong>{value}<small>{unit}</small></strong></div>)}</div>;
}
export function SummaryMetrics({stats:s,lang}:{stats:Stats;lang:Language}){
  const t=translator(lang);const items:[TextKey,string,string][]=[['activity',String(s.count),''],['elapsed',duration(s.elapsed),''],['averagePace',pace(s.pace),'/km'],['averageHr',s.hr==null?'—':String(Math.round(s.hr)),'bpm'],['farthest',km(s.farthest),'km'],['fastest',pace(s.fastest),'/km'],['average',km(s.average),'km'],['gain',String(Math.round(s.elevation)),'m']];
  return <><dl className="summary-metrics">{items.map(([key,value,unit])=><div key={key} title={key==='averageHr'?t('hrHelp'):undefined}><dt>{t(key)}</dt><dd>{value} <small>{unit}</small></dd></div>)}</dl>{s.elevationMissing&&<p className="muted tiny">{t('missingGain')}</p>}</>;
}
