import { readFileSync,writeFileSync,renameSync,chmodSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { config,dataDir } from './config.mjs';
import { getMeta,setMeta } from './db.mjs';

const base=config.garminBase.replace(/\/$/,'');
if(!['https://personal.connectapi.garmin.com','https://personal.connectapi.garmin.cn'].includes(base))throw new Error('Unsupported Garmin API host');
const tokenFile=join(dataDir,'garmin-token.json');
const fingerprint=createHash('sha256').update(base+'\0'+config.garminKey).digest('hex');
let cached;
try{const value=JSON.parse(readFileSync(tokenFile,'utf8'));if(value.fingerprint===fingerprint)cached=value;}catch{}
let refreshing;
export class ApiError extends Error{
  constructor(status,message,retryAt){super(message);this.status=status;this.retryAt=retryAt;}
}
async function throttle(){
  const now=Date.now(),blocked=getMeta('garminRetryAt',0);
  if(blocked>now)throw new ApiError(429,'Garmin request cooldown; saved progress will resume later',blocked);
  const wait=config.requestInterval-(now-getMeta('garminLastRequest',0));
  if(wait>0)await pause(wait);
  setMeta('garminLastRequest',Date.now());
}
function cooldown(response){
  const value=response.headers.get('retry-after');
  const at=value?(Number(value)>0?Date.now()+Number(value)*1000:Date.parse(value)):0;
  const retryAt=Number.isFinite(at)&&at>Date.now()?at:Date.now()+60000;
  setMeta('garminRetryAt',retryAt);return retryAt;
}
export async function accessToken(force=false){
  if(!force&&cached?.expiresAt>Date.now()/1000+300)return cached.token;
  if(!refreshing)refreshing=(async()=>{
    if(!config.garminKey){setMeta('authRequired',true);throw new ApiError(401,'Set GARMIN_PERSONAL_API_KEY in the local .env file');}
    await throttle();
    const response=await fetch(base+'/personalapitoken-service/personal-api/personal-api-key/token',{
      method:'POST',headers:{Accept:'*/*',Authorization:`ApiKey ${config.garminKey}`},signal:AbortSignal.timeout(45000),redirect:'error',
    });
    if(!response.ok){
      if([400,401,403,404].includes(response.status))setMeta('authRequired',true);
      throw new ApiError(response.status,`Garmin token request failed (${response.status}); check key expiry and account region`,response.status===429?cooldown(response):undefined);
    }
    const token=(await response.text()).trim();let claims;
    try{claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());}catch{throw new Error('Garmin did not return a valid bearer token');}
    if(!Number.isFinite(claims.exp)||claims.exp<Date.now()/1000)throw new Error('Garmin returned an expired token');
    cached={fingerprint,token,expiresAt:claims.exp};
    writeFileSync(tokenFile+'.tmp',JSON.stringify(cached),{mode:0o600});chmodSync(tokenFile+'.tmp',0o600);renameSync(tokenFile+'.tmp',tokenFile);
    setMeta('authRequired',false);setMeta('garminRetryAt',null);
    return token;
  })().finally(()=>{refreshing=null;});
  return refreshing;
}
export async function garmin(path,{binary=false,retry=true}={}){
  if(!path.startsWith('/')||path.startsWith('//'))throw new Error('Invalid Garmin resource path');
  const token=await accessToken();await throttle();
  const response=await fetch(base+path,{headers:{Authorization:`Bearer ${token}`,Accept:'*/*'},signal:AbortSignal.timeout(binary?90000:45000),redirect:'error'});
  if(response.status===401&&retry){await accessToken(true);return garmin(path,{binary,retry:false});}
  if(!response.ok){
    if(response.status===401)setMeta('authRequired',true);
    throw new ApiError(response.status,`Garmin ${binary?'activity file':'activity data'} request failed (${response.status})`,response.status===429?cooldown(response):undefined);
  }
  setMeta('authRequired',false);setMeta('garminRetryAt',null);
  if(binary){
    const cap=64*1024*1024;
    if(Number(response.headers.get('content-length'))>cap){await response.body?.cancel();throw new Error('Activity archive exceeds 64 MiB download limit');}
    const chunks=[];let size=0;
    for await(const chunk of response.body){size+=chunk.length;if(size>cap)throw new Error('Activity archive exceeds 64 MiB download limit');chunks.push(chunk);}
    return Buffer.concat(chunks);
  }
  return response.json();
}
export const activityDetails=id=>garmin(`/activity-service/activity/${id}`);
export const downloadActivity=id=>garmin(`/download-service/files/activity/${id}`,{binary:true});
