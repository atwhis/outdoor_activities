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
  name: process.env.SITE_NAME || '运动足迹', public: process.env.ACCESS_MODE === 'public',
  mapbox: process.env.MAPBOX_TOKEN || '', client: process.env.STRAVA_CLIENT_ID || '',
  secret: process.env.STRAVA_CLIENT_SECRET || '', refresh: process.env.STRAVA_REFRESH_TOKEN || '',
  redirect: process.env.STRAVA_REDIRECT_URI || 'http://localhost:3001/auth/strava/callback',
};
export function safeError(error) {
  let message = String(error?.message || error || 'Unknown error');
  for (const value of [config.secret, config.refresh, config.mapbox]) {
    if (value) message = message.replaceAll(value, '[redacted]');
  }
  return message.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 300);
}
