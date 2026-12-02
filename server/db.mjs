import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { chmodSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { config,dataDir } from './config.mjs';

// A separate file prevents Garmin IDs and old Strava IDs from being mixed.
export const db = new DatabaseSync(join(dataDir, 'garmin.sqlite'));
chmodSync(join(dataDir, 'garmin.sqlite'), 0o600);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS activities(
 id TEXT PRIMARY KEY, athlete_id TEXT NOT NULL, sport TEXT, local_date TEXT NOT NULL,
 year INTEGER NOT NULL, distance REAL NOT NULL, hidden INTEGER NOT NULL DEFAULT 0,
 source_hash TEXT NOT NULL, source TEXT NOT NULL, body TEXT NOT NULL, checked_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS activities_sport_date ON activities(sport, local_date DESC);
CREATE INDEX IF NOT EXISTS activities_year ON activities(year, local_date DESC);
CREATE INDEX IF NOT EXISTS activities_local_start ON activities(json_extract(body,'$.localStart') DESC,id DESC);
CREATE TABLE IF NOT EXISTS streams(activity_id TEXT PRIMARY KEY, status TEXT NOT NULL, body TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS jobs(activity_id TEXT PRIMARY KEY, attempts INTEGER NOT NULL DEFAULT 0,
 next_at INTEGER NOT NULL DEFAULT 0, error TEXT, kind TEXT NOT NULL DEFAULT 'stream');
CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, started_at TEXT NOT NULL, finished_at TEXT,
 status TEXT NOT NULL, scan_start INTEGER, scan_end INTEGER, page INTEGER NOT NULL DEFAULT 1,
 full INTEGER NOT NULL DEFAULT 0, seen TEXT NOT NULL DEFAULT '[]', error TEXT,
 inserted INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL DEFAULT 0, checked INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS lease(key TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL);`);

export function getMeta(key, fallback = null) {
  const row = db.prepare('SELECT value FROM meta WHERE key=?').get(key);
  return row ? JSON.parse(row.value) : fallback;
}
export function setMeta(key, value) {
  db.prepare('INSERT INTO meta VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, JSON.stringify(value));
}
export function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
export function bumpVersion() { setMeta('version', getMeta('version', 0) + 1); }
export function readActivities() {
  return db.prepare("SELECT body FROM activities WHERE hidden=0 AND sport IS NOT NULL ORDER BY json_extract(body,'$.localStart') DESC,id DESC").all().map(r => JSON.parse(r.body)).filter(a=>!config.public || a.visibility==='everyone');
}
export function acquireLease() {
  const owner = randomUUID();
  return transaction(() => {
    const now = Date.now();
    db.prepare('DELETE FROM lease WHERE expires < ?').run(now);
    if (db.prepare('SELECT key FROM lease WHERE key=?').get('sync')) return null;
    db.prepare('INSERT INTO lease VALUES(?,?,?)').run('sync', owner, now + 180000);
    return owner;
  });
}
export function renewLease(owner) { db.prepare('UPDATE lease SET expires=? WHERE owner=?').run(Date.now() + 180000, owner); }
export function releaseLease(owner) { db.prepare('DELETE FROM lease WHERE owner=?').run(owner); }
