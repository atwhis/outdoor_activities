import type { CSSProperties } from 'react';
import type { Sport } from '../types';

export function SportIcon({sport,size=20}:{sport:Sport;size?:number}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {sport==='ride'?<><circle cx="5" cy="17" r="4"/><circle cx="19" cy="17" r="4"/><path d="m5 17 5-10 5 10H5m5-10h5m-1-3h3l2 13M8 5h4"/></>:sport==='hike'?<><circle cx="13" cy="3.5" r="2"/><path d="m10 10 3-3 3 4 3 1M13 7l-1 7 4 7m-4-7-4 7M7 8l-2 4 4 2 2-6M20 10l-2 12"/></>:<><circle cx="14" cy="4" r="2"/><path d="m5 10 5-2 4 3 4-2m-8-1 1 6-5 5m5-5 4 2-1 5"/>{sport==='trail'?<path d="m15 23 4-6 4 6"/>:<path d="M3 6h4M2 14h3"/>}</>}
  </svg>;
}
export function Icon({name,size=20,style,strokeWidth=1.7}:{name:string;size?:number;style?:CSSProperties;strokeWidth?:number}){
  const paths:Record<string,React.ReactNode>={
    pace:<><path d="M3 17a9 9 0 1 1 18 0M12 13l5-5"/><circle cx="12" cy="14" r="1"/></>,
    heart:<path d="M12 21 3 12C-3 4 6-1 12 6c6-7 15-2 9 6Z"/>,
    mountain:<path d="m2 20 7-13 4 6 3-10 6 17H2Z"/>,
    moon:<path d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"/>,
    sun:<path d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"/>,
    bolt:<path d="M13 10V3L4 14h7v7l9-11h-7z"/>,
    distance:<path d="M3 5v14M21 5v14M3 12h18m-14-4-4 4 4 4m10-8 4 4-4 4"/>,
    calendar:<path d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>,
    plus:<path d="M12 5v14M5 12h14"/>,minus:<path d="M5 12h14"/>,
    fullscreen:<path d="M9 3H3v6m0-6 6 6m6-6h6v6m0-6-6 6M3 15v6h6m-6 0 6-6m12 0v6h-6m6 0-6-6"/>,
    close:<path d="m6 6 12 12M6 18 18 6"/>,left:<path d="m14 5-7 7 7 7"/>,right:<path d="m10 5 7 7-7 7"/>,
    clock:<path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>,
    download:<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>,
    refresh:<><path d="M20 8a8 8 0 1 0 0 8M20 3v6h-6"/></>,
    map:<><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16"/></>,
    location:<><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/></>,
    globe:<><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></>,
  };
  return <svg style={style} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]||paths.map}</svg>;
}
