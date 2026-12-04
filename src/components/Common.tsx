import type { ReactNode } from 'react';
import type { Language } from '../types';
import { translator } from '../lib';

export function Panel({title,tools,children,className='',id}:{title:string;tools?:ReactNode;children:ReactNode;className?:string;id?:string}){
  return <section id={id} className={`panel ${className}`}><div className="panel-heading"><h2>{title}</h2>{tools}</div>{children}</section>;
}
export function ApiState({loading,error,retry,lang}:{loading?:boolean;error?:boolean;retry?:()=>void;lang:Language}){
  const t=translator(lang);return <div className="empty-state" role="status">{error?t('error'):loading?t('loading'):t('empty')}{error&&retry&&<button onClick={retry}>{t('retry')}</button>}</div>;
}
