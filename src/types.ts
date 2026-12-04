export type Sport = 'all' | 'run' | 'hike' | 'trail' | 'ride';
export type Language = 'zh' | 'en';
export type Theme = 'dark' | 'light';
export interface Activity {
  id:string; name:string; sport:Exclude<Sport,'all'>; date:string; localStart:string; year:number;
  distance:number; moving:number|null; elapsed:number|null; elevation:number|null; hr:number|null;
  province:string|null; provinceName?:string; country:string|null; countryName?:string;
  preview?:string;
}
export interface Stats {
  count:number; distance:number; moving:number; elapsed:number|null; elevation:number|null; pace:number|null; hr:number|null;
  farthest:number|null; fastest:number|null; average:number|null; elevationMissing:boolean;
  countries:number; provinces:number; routes:number;
}
export interface Daily {count:number;distance:number;moving:number;elapsed:number|null;sports:Sport[]}
export interface Dashboard {
  athlete:{name:string;avatar:string}|null;profile:Stats;latest:Activity|null;years:number[];
  heat:Record<string,Daily>;calendar:Record<string,Daily>;month:string;monthStats:Stats;
  regions:Record<string,{name:string;count:number;distance:number}>;
  records:Activity[];total:number;page:number;pages:number;routeCount:number;version:number;
}
export interface Track {activity:Activity & {preview:string};count:number}
export interface ReviewPeriod extends Stats {key:string}
export interface ReviewData {stats:Stats;trend:ReviewPeriod[];months:ReviewPeriod[];records:Record<'distance'|'elapsed'|'elevation',{id:string;value:number}|null>;version:number}
export interface SyncStatus {
  lastSuccess:string|null;lastAttempt:string|null;nextRun:string;error:string|null;authRequired:boolean;provider:string;summaryComplete:boolean;excluded:number;issues:number;
  count:number;pending:number;complete:number;missing:number;version:number;
  latestRun:{status:string;checked:number;page:number}|null;
}
