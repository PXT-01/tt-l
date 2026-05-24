#!/usr/bin/env node
/**
 * Phase 43 — Homestead (Điền Viên) smoke test.
 *
 * Verify homestead resource production system:
 *   1. GET /api/homestead — player homestead info.
 *   2. GET /api/homestead/fields — homestead fields.
 *   3. POST /api/homestead/fields/harvest — harvest field (negative: invalid/empty slot).
 *   4. Auth guard: unauthenticated → 401.
 *
 * Chạy:
 *   pnpm smoke:homestead
 *   node scripts/smoke-homestead.mjs
 */

const BASE = (process.env.SMOKE_API_BASE ?? 'http://localhost:3000').replace(/\/+$/, '');
const TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS ?? 10_000);
const VERBOSE = process.env.SMOKE_VERBOSE === '1';

let failures = 0;
let total = 0;

function log(msg) {
  // eslint-disable-next-line no-console
  console.log(msg);
}

function verbose(msg) {
  if (VERBOSE) log(msg);
}

class CookieJar {
  constructor() {
    this.store = new Map();
  }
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
      if (value === '' || value === 'deleted') {
        this.store.delete(name);
      } else {
        this.store.set(name, value);
      }
    }
  }
  header() {
    if (this.store.size === 0) return undefined;
    return Array.from(this.store, ([k, v]) => `${k}=${v}`).join('; ');
  }
  clear() {
    this.store.clear();
  }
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

  if (VERBOSE) {
    console.log(`→ ${method} ${url}${opts.body ? ' body=' + JSON.stringify(opts.body) : ''}`);
  }

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: controller.signal,
    });
    jar.storeFromResponse(res);
    let body;
    const ctype = res.headers.get('content-type') ?? '';
    if (ctype.includes('application/json')) {
      body = await res.json().catch(() => null);
    } else {
      body = await res.text().catch(() => null);
    }
    if (VERBOSE) console.log(`← ${res.status} ${method} ${pathname}`);
    return { status: res.status, body, headers: res.headers };
  } finally {
    clearTimeout(timer);
  }
}

function assertStatus(r, expected, label) {
  total += 1;
  const ok = Array.isArray(expected) ? expected.includes(r.status) : r.status === expected;
  if (!ok) {
    failures += 1;
    log(`[smoke:homestead] FAIL ${label}: expect status ${Array.isArray(expected) ? expected.join('|') : expected}, got ${r.status}. Body: ${JSON.stringify(r.body).slice(0, 300)}`);
  } else {
    verbose(`[smoke:homestead] PASS ${label}`);
  }
}

function assert(cond, msg) {
  total += 1;
  if (!cond) {
    failures += 1;
    log(`[smoke:homestead] FAIL ${msg}`);
  } else {
    verbose(`[smoke:homestead] PASS ${msg}`);
  }
}

function randomEmail() {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `smoke-hm-${ts}-${rand}@smoke.invalid`;
}

function randomPassword() {
  const rand = Math.random().toString(36).slice(2, 8);
  return `Smoke${rand}1!`;
}

function randomCharName() {
  const rand = Math.random().toString(36).slice(2, 8);
  return `hm_${rand}`;
}

async function main() {
  log(`[smoke:homestead] BASE=${BASE} TIMEOUT_MS=${TIMEOUT_MS}`);

  const jar = new CookieJar();
  const SECT_KEY = process.env.SMOKE_SECT_KEY ?? 'thanh_van';

  // 1. Unauthenticated → 401
  {
    const r = await http(new CookieJar(), '/api/homestead');
    assertStatus(r, 401, 'GET /api/homestead unauthenticated → 401');
  }

  // 2. Register + onboard player
  const email = randomEmail();
  const password = randomPassword();
  {
    const r = await http(jar, '/api/_auth/register', {
      method: 'POST',
      body: { email, password },
    });
    assertStatus(r, [200, 201], 'register player');
    assert(r.body?.ok === true, 'register ok');
  }

  {
    const r = await http(jar, '/api/character/onboard', {
      method: 'POST',
      body: { name: randomCharName(), sectKey: SECT_KEY },
    });
    assertStatus(r, 200, 'onboard character');
    assert(r.body?.ok === true, 'onboard ok');
  }

  // 3. GET /api/homestead — player homestead info
  {
    const r = await http(jar, '/api/homestead');
    assertStatus(r, 200, 'GET /api/homestead → 200');
    assert(r.body?.data !== undefined, 'homestead data present');
  }

  // 4. GET /api/homestead/fields
  {
    const r = await http(jar, '/api/homestead/fields');
    assertStatus(r, 200, 'GET /api/homestead/fields → 200');
    assert(r.body?.data !== undefined, 'homestead fields data present');
  }

  // 5. POST /api/homestead/fields/harvest — negative: empty/locked slot
  {
    const r = await http(jar, '/api/homestead/fields/harvest', {
      method: 'POST',
      body: { slotIndex: 0 },
    });
    assertStatus(r, [400, 403, 404, 409], 'POST /api/homestead/fields/harvest → 400/403/404/409');
  }

  log(`[smoke:homestead] DONE total=${total} failures=${failures}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(`[smoke:homestead] FATAL: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(2);
});
