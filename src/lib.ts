import { useEffect,useState } from 'react';
import type { Language,Sport } from './types';

export const sportLabels:Record<Language,Record<Sport,string>>={zh:{all:'全部运动',run:'跑步',hike:'徒步',trail:'越野跑',ride:'骑行'},en:{all:'All sports',run:'Run',hike:'Hike',trail:'Trail run',ride:'Ride'}};
const dictionary={
  loadingMap:['正在加载地图…','Loading map…'],loadingRoute:['正在加载该活动轨迹…','Loading this activity’s route…'],routeError:['轨迹加载失败，请重试','Unable to load the route. Please retry.'],basemapWaiting:['底图暂未就绪','Basemap is not ready'],basemapMissing:['底图尚未配置','Basemap is not configured'],backRecords:['返回活动记录','Back to activities'],
  home:['总览','Overview'],tracks:['轨迹','Tracks'],summary:['回顾','Review'],tracksTitle:['我的轨迹','My Tracks'],reviewTitle:['运动回顾','Activity Review'],sport:['运动类型','Sport'],calendar:['活动月历','Activity calendar'],map:['路线地图','Route map'],records:['活动记录','Activities'],activity:['次活动','activities'],
  activityCount:['活动次数','Activities'],totalDistance:['总里程','Total distance'],totalDuration:['总时长','Total duration'],monthlyDetails:['月度明细','Monthly details'],chooseSportForAverages:['请选择单一运动类型查看平均配速和平均心率。','Select one sport to view average pace and average heart rate.'],distance:['里程','Distance'],pace:['配速','Pace'],elevation:['爬升','Elevation'],hr:['心率','Heart rate'],elapsed:['时长','Duration'],totalTime:['总活动时长','Total elapsed time'],date:['日期','Date'],name:['活动名称','Activity'],type:['运动','Sport'],
  year:['年份','Year'],allYears:['全部年份','All years'],previous:['上一页','Previous'],next:['下一页','Next'],
  clear:['清除筛选','Clear filters'],empty:['当前筛选条件下暂无活动','No activities match these filters.'],loading:['正在加载','Loading'],retry:['重试','Retry'],error:['加载失败，请重试','Unable to load. Please retry.'],weekdays:['一,二,三,四,五,六,日','Mon,Tue,Wed,Thu,Fri,Sat,Sun'],
  noGps:['此活动无 GPS 轨迹','No GPS route for this activity'],locate:['定位轨迹','Fit routes'],
  fullScreen:['全屏','Fullscreen'],exitFullScreen:['退出全屏','Exit fullscreen'],zoomIn:['放大','Zoom in'],zoomOut:['缩小','Zoom out'],
  fallback:['底图暂不可用，显示轨迹预览','Basemap unavailable. Showing route preview.'],pendingRoute:['精细轨迹尚在补齐，当前显示概览','Detailed route pending. Showing overview.'],averageHr:['平均心率','Average heart rate'],averagePace:['平均配速','Average pace'],hrHelp:['按有效移动时长（缺失时用经过时长）加权的活动平均心率，非逐秒平均','Activity HR weighted by moving time, falling back to elapsed time; not a sample-level average'],export:['导出全部轨迹图','Export all tracks'],exporting:['正在导出','Exporting'],
  group:['个轨迹组','route groups'],
  synced:['上次成功同步','Last successful sync'],dark:['深色','Dark'],light:['浅色','Light'],switchLight:['切换浅色主题','Switch to light theme'],switchDark:['切换深色主题','Switch to dark theme'],
  selected:['已选日期','Selected date'],
  notOnPage:['当前选中活动不在本页','Selected activity is on another page'],
  noRoutes:['当前范围无可用轨迹','No routes in this selection'],page:['页','page'],
} satisfies Record<string,[string,string]>;
export type TextKey=keyof typeof dictionary;
export const translator=(lang:Language)=>(key:TextKey)=>dictionary[key][lang==='zh'?0:1];
export const km=(m:number|null|undefined)=>m==null?'—':(m/1000).toLocaleString(undefined,{minimumFractionDigits:0,maximumFractionDigits:2});
export const wholeKm=(m:number|null|undefined)=>m==null?'—':String(Math.floor(m/1000));
export const pace=(seconds:number|null|undefined)=>{if(seconds==null||!Number.isFinite(seconds)||seconds<=0)return '—';const s=Math.round(seconds);return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;};
export const duration=(seconds:number|null|undefined)=>{if(seconds==null)return '—';const s=Math.round(seconds),m=Math.floor(s/60),h=Math.floor(m/60);return h?`${h}h${String(m%60).padStart(2,'0')}m`:`${m}m${String(s%60).padStart(2,'0')}s`;};
export const monthNow=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()).slice(0,7);
export function apiUrl(path:string,params:Record<string,unknown>={}){
  const q=new URLSearchParams();for(const [key,value] of Object.entries(params))if(value!==null&&value!==undefined&&value!=='')q.set(key,String(value));
  return `/api/${path}${q.size?'?'+q:''}`;
}
export function useApi<T>(url:string){
  const [data,setData]=useState<T|null>(null),[error,setError]=useState(false),[loading,setLoading]=useState(true),[counter,setCounter]=useState(0);
  useEffect(()=>{
    const c=new AbortController();setLoading(true);setError(false);setData(null);
    fetch(url,{signal:c.signal}).then(r=>{if(!r.ok)throw new Error('API');return r.json();}).then(value=>{if(c.signal.aborted)return;setData(value);setLoading(false);}).catch(e=>{if(e.name!=='AbortError'){setError(true);setLoading(false);}});
    return()=>c.abort();
  },[url,counter]);
  return {data,error,loading,retry:()=>setCounter(n=>n+1)};
}
export function useVisible(rootMargin='250px'){
  const [node,setNode]=useState<HTMLElement|null>(null),[visible,setVisible]=useState(false);
  useEffect(()=>{
    if(!node||visible)return;const observer=new IntersectionObserver(([entry])=>{if(entry.isIntersecting){setVisible(true);observer.disconnect();}},{rootMargin});observer.observe(node);return()=>observer.disconnect();
  },[node,visible,rootMargin]);return {ref:setNode,visible};
}
