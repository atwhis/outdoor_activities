import { useEffect,useState } from 'react';
import type { Language,Sport } from './types';

export const sportLabels:Record<Language,Record<Sport,string>>={zh:{all:'全部运动',run:'跑步',hike:'徒步',trail:'越野跑',ride:'骑行'},en:{all:'All sports',run:'Run',hike:'Hike',trail:'Trail run',ride:'Ride'}};
const dictionary={
  home:['总览','Overview'],tracks:['轨迹','Tracks'],summary:['回顾','Review'],tracksTitle:['我的轨迹','My Tracks'],reviewTitle:['运动回顾','Activity Review'],sport:['运动类型','Sport'],
  heat:['活动热力图','Activity heatmap'],calendar:['活动月历','Activity calendar'],footprint:['足迹地图','Visited places'],map:['路线地图','Route map'],records:['活动记录','Activities'],
  fullHistory:['全历史','All time'],countries:['个国家','countries'],provinces:['个省级地区','provinces'],activity:['次活动','activities'],
  activityCount:['活动次数','Activities'],totalDistance:['总里程','Total distance'],totalDuration:['总时长','Total duration'],monthlyDetails:['月度明细','Monthly details'],chooseSportForAverages:['请选择单一运动类型查看平均配速和平均心率。','Select one sport to view average pace and average heart rate.'],distance:['里程','Distance'],pace:['配速','Pace'],elevation:['爬升','Elevation'],hr:['心率','Heart rate'],elapsed:['时长','Duration'],
  latest:['最近活动','Latest activity'],totalTime:['总活动时长','Total elapsed time'],date:['日期','Date'],name:['活动名称','Activity'],type:['运动','Sport'],
  year:['年份','Year'],activeYears:['年','Years'],allYears:['全部年份','All years'],allDistance:['全部距离','Any distance'],previous:['上一页','Previous'],next:['下一页','Next'],
  clear:['清除筛选','Clear filters'],clearSelected:['清除选中','Clear selection'],empty:['当前筛选条件下暂无活动','No activities match these filters.'],
  noData:['尚无运动数据，请先运行历史同步','No activity data. Run the initial sync.'],loading:['正在加载','Loading'],retry:['重试','Retry'],error:['加载失败，请重试','Unable to load. Please retry.'],
  todayMonth:['本月','This month'],latestMonth:['最近活动','Latest month'],day:['日','Sun'],weekdays:['一,二,三,四,五,六,日','Mon,Tue,Wed,Thu,Fri,Sat,Sun'],
  less:['少','Less'],more:['多','More'],slide:['左右滑动查看全年，点击日期筛选','Swipe to explore the year. Tap a day to filter.'],
  noGps:['此活动无 GPS 轨迹','No GPS route for this activity'],route:['条轨迹','routes'],locate:['定位轨迹','Fit routes'],
  fullScreen:['全屏','Fullscreen'],exitFullScreen:['退出全屏','Exit fullscreen'],zoomIn:['放大','Zoom in'],zoomOut:['缩小','Zoom out'],
  fallback:['底图暂不可用，显示轨迹预览','Basemap unavailable. Showing route preview.'],pendingRoute:['精细轨迹尚在补齐，当前显示概览','Detailed route pending. Showing overview.'],
  byStart:['按活动起点统计','Based on activity start points'],china:['中国省级地区','China provinces'],world:['国家概览','Countries'],
  yearPeriod:['年','Year'],monthPeriod:['月','Month'],weekPeriod:['周','Week'],lifePeriod:['全部历程','Life'],
  farthest:['最远距离','Longest activity'],fastest:['最快配速','Fastest activity pace'],average:['平均距离','Average distance'],averageHr:['平均心率','Average heart rate'],averagePace:['平均配速','Average pace'],
  gain:['累计爬升','Total elevation gain'],missingGain:['部分记录缺少爬升','Some elevation data is missing'],hrHelp:['按有效移动时长（缺失时用经过时长）加权的活动平均心率，非逐秒平均','Activity HR weighted by moving time, falling back to elapsed time; not a sample-level average'],
  loadMore:['加载更多','Load more'],export:['导出全部轨迹图','Export all tracks'],exporting:['正在导出','Exporting'],sortDate:['按日期排序','Newest first'],sortDistance:['按距离排序','Longest first'],
  trackNote:['近似路线分组，选中后展示组内最近一次活动','Approximate route groups. Selection shows the latest activity.'],
  group:['个轨迹组','route groups'],periods:['个周期','periods'],recentRepresentative:['当前展示组内最近一次','Showing the latest in this group'],
  synced:['上次成功同步','Last successful sync'],scheduled:['下次计划同步','Next scheduled sync'],syncError:['同步暂未完成，仍显示已保存数据','Sync incomplete. Saved data remains available.'],
  authRequired:['Garmin API Key 无效或已过期，请更新本地配置','Garmin API key invalid or expired. Update the local configuration.'],syncPending:['待补齐详细轨迹','Detailed routes pending'],syncCompleted:['已补齐详细轨迹','Detailed routes ready'],
  imported:['已导入活动概要','Imported activity summaries'],excluded:['其他运动未纳入展示','Other sports excluded'],importIssues:['待处理源数据','Source data issues'],importing:['历史活动正在分批导入','History is being imported in batches'],
  syncMissing:['已处理但无可用轨迹','Processed without a usable route'],
  syncInfo:['每天北京时间 00:00 主动同步最近 7 天','Syncs the latest 7 days at 00:00 Asia/Shanghai daily'],
  private:['私人数据 · 本地存储','Private data · Local storage'],public:['仅公开活动','Public activities only'],built:['运动留下的每一段路，都值得被记住。','Every path becomes part of your story.'],
  theme:['主题','Theme'],dark:['深色','Dark'],light:['浅色','Light'],switchLight:['切换浅色主题','Switch to light theme'],switchDark:['切换深色主题','Switch to dark theme'],selectActivity:['选择活动后显示路线','Select an activity to view its route'],
  selected:['已选日期','Selected date'],selectedRegion:['已选地区','Selected region'],backRecords:['返回记录','Back to activities'],
  notOnPage:['当前选中活动不在本页','Selected activity is on another page'],geographyError:['请先执行 npm run geo 安装行政区边界','Run npm run geo to install geographic boundaries'],
  noRoutes:['当前范围无可用轨迹','No routes in this selection'],page:['页','page'],of:['共','of'],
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
