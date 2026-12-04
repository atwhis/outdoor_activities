import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { mkdirSync,chmodSync } from 'node:fs';
import { EnvHttpProxyAgent, setGlobalDispatcher } from 'undici';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const dataDir = resolve(root, 'data');
mkdirSync(dataDir, { recursive: true, mode: 0o700 });
chmodSync(dataDir,0o700);
if (process.env.HTTPS_PROXY || process.env.HTTP_PROXY || process.env.https_proxy) {
  setGlobalDispatcher(new EnvHttpProxyAgent());
}
export const config = {
  port: Number(process.env.PORT || 3001), host: process.env.HOST || '127.0.0.1',
  name: !process.env.SITE_NAME||process.env.SITE_NAME==='运动足迹'?'户外足迹':process.env.SITE_NAME, nameEn:process.env.SITE_NAME_EN||'Outdoor Trails', public: process.env.ACCESS_MODE === 'public',
  mapbox: process.env.MAPBOX_TOKEN || '', garminKey: process.env.GARMIN_PERSONAL_API_KEY || '',
  garminBase: process.env.GARMIN_API_BASE_URL || 'https://personal.connectapi.garmin.com',
  requestInterval: Math.max(500,Number(process.env.GARMIN_REQUEST_INTERVAL_MS)||1000),
  pageSize: Math.min(99,Math.max(1,Number(process.env.GARMIN_PAGE_SIZE)||50)),
  pagesPerBatch: Math.max(1,Number(process.env.GARMIN_PAGES_PER_BATCH)||4),
  filesPerBatch: Math.max(1,Number(process.env.GARMIN_FILES_PER_BATCH)||20),
  scheduleEnabled: process.env.SYNC_ENABLED !== 'false',
};
export function safeError(error) {
  let message = String(error?.message || error || 'Unknown error');
  for (const value of [config.garminKey, config.mapbox]) {
    if (value) message = message.replaceAll(value, '[redacted]');
  }
  return message.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').replace(/GCDC_[^\s"']+/g,'[redacted]').slice(0, 300);
}
