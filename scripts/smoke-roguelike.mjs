#!/usr/bin/env node
/**
 * Phase 43 — Roguelike (Bí Cảnh) smoke test.
 *
 * Verify roguelike secret realm system:
 * 1. GET /api/roguelike-realms — player roguelike realm list/state.
 * 2. GET /api/roguelike-runs/current — current run.
 * 3. POST /api/roguelike-realms/:realmKey/start — enter invalid realm (negative).
 * 3. Auth guard: unauthenticated → 401.
 *
 * Chạy: pnpm smoke:roguelike
 */

const BASE = (process.env.SMOKE_API_BASE ?? 'http://localhost:3000').replace(/\/+$/, '');
const TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS ?? 10_000);
const VERBOSE = process.env.SMOKE_VERBOSE === '1';

let failures = 0;
let total = 0;

function log(msg) { console.log(msg); }
function verbose(msg) { if (VERBOSE) log(msg); }

class CookieJar {
  constructor() { this.store = new Map(); }
  storeFromResponse(res) {
    const raw = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : (res.headers.raw?.()['set-cookie'] ?? []);
    for (const line of raw) {
      const eq = line.indexOf('=');
      const semi = line.indexOf(';');
      if (eq < 0) continue;
      const name = line.slice(0, eq).trim();
      const value = line.slice(eq + 1, semi < 0 ? undefined : semi).trim();
      if (value === '' || value === 'deleted') this.store.delete(name);
      else this.store.set(name, value);
    }
  }
  header() {
    if (this.store.size === 0) return undefined;
    return Array.from(this.store, ([k, v]) => `${k}=${v}`).join('; ');
  }
  clear() { this.store.clear(); }
}

async function http(jar, pathname, opts = {}) {
  const url = `${BASE}${pathname}`;
  const method = opts.method ?? 'GET';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const headers = { Accept: 'application/json' };
  const cookieH = jar.header();
  if (cookieH) headers.Cookie = cookieH;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  try {
    const res = await fetch(url, {
      method, headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: controller.signal,
    });
    jar.storeFromResponse(res);
    let body;
    const ctype = res.headers.get('content-type') ?? '';
    body = ctype.includes('application/json')
      ? await res.json().catch(() => null)
      : await res.text().catch(() => null);
    return { status: res.status, body, headers: res.headers };
  } finally { clearTimeout(timer); }
}

function assertStatus(r, expected, label) {
  total += 1;
  const ok = Array.isArray(expected) ? expected.includes(r.status) : r.status === expected;
  if (!ok) {
    failures += 1;
    log(`[smoke:roguelike] FAIL ${label}: expect ${Array.isArray(expected) ? expected.join('|') : expected}, got ${r.status}`);
  } else verbose(`[smoke:roguelike] PASS ${label}`);
}

function assert(cond, msg) {
  total += 1;
  if (!cond) { failures += 1; log(`[smoke:roguelike] FAIL ${msg}`); }
  else verbose(`[smoke:roguelike] PASS ${msg}`);
}

function randomEmail() {
  return `smoke-rl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}@smoke.invalid`;
}
function randomPassword() { return `Smoke${Math.random().toString(36).slice(2, 8)}1!`; }
function randomCharName() { return `rl_${Math.random().toString(36).slice(2, 8)}`; }

async function main() {
  log(`[smoke:roguelike] BASE=${BASE} TIMEOUT_MS=${TIMEOUT_MS}`);
  const jar = new CookieJar();
  const SECT_KEY = process.env.SMOKE_SECT_KEY ?? 'thanh_van';

  // 1. Unauthenticated → 401
  { const r = await http(new CookieJar(), '/api/roguelike-realms'); assertStatus(r, 401, 'unauthenticated → 401'); }

  // 2. Register + onboard
  { const r = await http(jar, '/api/_auth/register', { method: 'POST', body: { email: randomEmail(), password: randomPassword() } }); assertStatus(r, [200, 201], 'register'); assert(r.body?.ok === true, 'register ok'); }
  { const r = await http(jar, '/api/character/onboard', { method: 'POST', body: { name: randomCharName(), sectKey: SECT_KEY } }); assertStatus(r, 200, 'onboard'); assert(r.body?.ok === true, 'onboard ok'); }

  // 3. GET /api/roguelike-realms
  { const r = await http(jar, '/api/roguelike-realms'); assertStatus(r, 200, 'GET /api/roguelike-realms → 200'); assert(r.body?.data !== undefined, 'roguelike realms data present'); }

  // 4. GET /api/roguelike-runs/current
  { const r = await http(jar, '/api/roguelike-runs/current'); assertStatus(r, 200, 'GET /api/roguelike-runs/current → 200'); assert(r.body?.data !== undefined, 'current run data present'); }

  // 5. POST /api/roguelike-realms/:realmKey/start — negative
  { const r = await http(jar, '/api/roguelike-realms/nonexistent/start', { method: 'POST', body: {} }); assertStatus(r, [400, 404, 503], 'POST /api/roguelike-realms/nonexistent/start → 400/404/503'); }

  log(`[smoke:roguelike] DONE total=${total} failures=${failures}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => { console.error(`[smoke:roguelike] FATAL: ${e instanceof Error ? e.message : String(e)}`); process.exit(2); });
