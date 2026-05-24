#!/usr/bin/env node
/**
 * Phase 43 — Arena smoke test.
 *
 * Verify arena system end-to-end:
 *   1. GET /api/arena/leaderboard — public leaderboard.
 *   2. GET /api/arena/profile — player arena info (auth).
 *   3. POST /api/arena/matches — challenge invalid defender (negative).
 *   4. Auth guard: unauthenticated → 401.
 *
 * Chạy:
 *   pnpm smoke:arena
 *   node scripts/smoke-arena.mjs
 */

const BASE = (process.env.SMOKE_API_BASE ?? 'http://localhost:3000').replace(/\/+$/, '');
const TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS ?? 10_000);
const VERBOSE = process.env.SMOKE_VERBOSE === '1';

let failures = 0;
let total = 0;

function log(msg) {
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
    log(`[smoke:arena] FAIL ${label}: expect status ${Array.isArray(expected) ? expected.join('|') : expected}, got ${r.status}. Body: ${JSON.stringify(r.body).slice(0, 300)}`);
  } else {
    verbose(`[smoke:arena] PASS ${label}`);
  }
}

function assert(cond, msg) {
  total += 1;
  if (!cond) {
    failures += 1;
    log(`[smoke:arena] FAIL ${msg}`);
  } else {
    verbose(`[smoke:arena] PASS ${msg}`);
  }
}

function randomEmail() {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `smoke-arena-${ts}-${rand}@smoke.invalid`;
}

function randomPassword() {
  const rand = Math.random().toString(36).slice(2, 8);
  return `Smoke${rand}1!`;
}

function randomCharName() {
  const rand = Math.random().toString(36).slice(2, 8);
  return `arena_${rand}`;
}

async function main() {
  log(`[smoke:arena] BASE=${BASE} TIMEOUT_MS=${TIMEOUT_MS}`);

  const jar = new CookieJar();
  const SECT_KEY = process.env.SMOKE_SECT_KEY ?? 'thanh_van';

  // 1. Unauthenticated → 401 for /me
  {
    const r = await http(new CookieJar(), '/api/arena/profile');
    assertStatus(r, 401, 'GET /api/arena/profile unauthenticated → 401');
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

  // 3. GET /api/arena/leaderboard — public
  {
    const r = await http(jar, '/api/arena/leaderboard');
    assertStatus(r, 200, 'GET /api/arena/leaderboard → 200');
    assert(Array.isArray(r.body?.data?.leaderboard?.entries), 'leaderboard entries is array');
  }

  // 4. GET /api/arena/profile — player arena info
  {
    const r = await http(jar, '/api/arena/profile');
    assertStatus(r, 200, 'GET /api/arena/profile → 200');
    assert(r.body?.data?.profile !== undefined, 'arena profile present');
  }

  // 5. POST /api/arena/matches — negative: invalid defender
  {
    const r = await http(jar, '/api/arena/matches', {
      method: 'POST',
      body: { defenderCharacterId: 'nonexistent' },
    });
    assertStatus(r, [400, 404, 503], 'POST /api/arena/matches invalid defender → 400/404/503');
  }

  log(`[smoke:arena] DONE total=${total} failures=${failures}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(`[smoke:arena] FATAL: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(2);
});
