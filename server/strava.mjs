import { readFileSync, writeFileSync, renameSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { config, dataDir } from './config.mjs';
import { getMeta, setMeta } from './db.mjs';

const tokenFile=join(dataDir,'tokens.json');
let credentials;
try { credentials=JSON.parse(readFileSync(tokenFile,'utf8')); } catch { credentials={ refresh_token:config.refresh }; }
let refreshing;
export class ApiError extends Error {
  constructor(status, message, retryAt) { super(message);this.status=status;this.retryAt=retryAt; }
}
export function saveTokens(value) {
  credentials={...credentials,...value};
  const tmp=tokenFile+'.tmp';
  writeFileSync(tmp,JSON.stringify(credentials),{ mode:0o600 });chmodSync(tmp,0o600);renameSync(tmp,tokenFile);
  setMeta('authRequired',false);
}
export async function exchange(code) {
  const response=await fetch('https://www.strava.com/oauth/token',{
    method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({client_id:config.client,client_secret:config.secret,grant_type:'authorization_code',code}),signal:AbortSignal.timeout(30000),
  });
  if(!response.ok) throw new ApiError(response.status,`Strava authorization failed (${response.status})`);
  const body=await response.json();saveTokens(body);return body;
}
async function token() {
  if(credentials.access_token && credentials.expires_at>Date.now()/1000+90) return credentials.access_token;
  if(!refreshing) refreshing=(async()=>{
    if(!config.client || !config.secret || !credentials.refresh_token) throw new ApiError(401,'Configure Strava credentials or authorize this account');
    const response=await fetch('https://www.strava.com/oauth/token',{
      method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id:config.client,client_secret:config.secret,grant_type:'refresh_token',refresh_token:credentials.refresh_token}),signal:AbortSignal.timeout(30000),
    });
    if(!response.ok) { if(response.status===400||response.status===401)setMeta('authRequired',true);throw new ApiError(response.status,`Strava token refresh failed (${response.status}); authorization may be required`); }
    saveTokens(await response.json());return credentials.access_token;
  })().finally(()=>{refreshing=null;});
  return refreshing;
}
function quota(headers) {
  const now=Date.now(), old=getMeta('quota',{}), result={...old,updated:now};
  for(const name of ['overall','read']){
    const prefix=name==='read'?'x-readratelimit':'x-ratelimit';
    const limit=headers.get(prefix+'-limit')?.split(',').map(Number),usage=headers.get(prefix+'-usage')?.split(',').map(Number);
    if(limit?.length===2 && usage?.length===2) result[name]={limit,usage,window:Math.floor(now/900000),day:Math.floor(now/86400000)};
  }
  setMeta('quota',result);
}
function checkQuota() {
  const now=Date.now();let until=0;
  for(const q of Object.values(getMeta('quota',{}))){
    if(!q?.limit)continue;
    if(q.day===Math.floor(now/86400000)&&q.usage[1]>=q.limit[1]-3)until=Math.max(until,(Math.floor(now/86400000)+1)*86400000+1000);
    if(q.window===Math.floor(now/900000)&&q.usage[0]>=q.limit[0]-3)until=Math.max(until,(Math.floor(now/900000)+1)*900000+1000);
  }
  if(until>now)throw new ApiError(429,'Strava quota reserved; synchronization will resume in the next window',until);
}
export async function strava(path, retry=true) {
  checkQuota();
  const access=await token();
  const response=await fetch('https://www.strava.com/api/v3'+path,{headers:{Authorization:`Bearer ${access}`},signal:AbortSignal.timeout(30000)});
  quota(response.headers);
  if(response.status===401 && retry){credentials.expires_at=0;await token();return strava(path,false);}
  if(!response.ok){
    if(response.status===401||response.status===403)setMeta('authRequired',true);
    const retryHeader=response.headers.get('retry-after');
    const retryAt=response.status===429?(Number(retryHeader)>0?Date.now()+Number(retryHeader)*1000:(Math.floor(Date.now()/900000)+1)*900000+1000):undefined;
    let fault;
    try { fault=await response.json(); } catch { fault={}; }
    const reason=Array.isArray(fault.errors)?fault.errors.map(e=>[e.resource,e.field,e.code].filter(Boolean).join(':')).join(', '):'';
    if(reason.includes('Application:Status:Inactive')){setMeta('appInactive',true);setMeta('authRequired',false);}
    throw new ApiError(response.status,`Strava ${path.split('?')[0]} failed (${response.status})${reason?': '+reason:''}`,retryAt);
  }
  setMeta('appInactive',false);setMeta('authRequired',false);
  return response.json();
}
