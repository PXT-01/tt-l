#!/usr/bin/env node
/**
 * Phase 43 — Pet (Linh Thú) smoke test.
 *
 * Verify pet system end-to-end:
 *   1. GET /api/pets/collection — list pets (empty for new player).
 *   2. GET /api/pets/boxes — public pet boxes catalog.
 *   3. POST /api/pets/:id/feed — feed pet (negative: no pet).
 *   4. POST /api/pets/:id/evolve — evolve pet (negative: no pet).
 *   5. Auth guard: unauthenticated → 401.
 *
 * Chạy:
 *   pnpm smoke:pet
 *   node scripts/smoke-pet.mjs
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
    log(`[smoke:pet] FAIL ${label}: expect status ${Array.isArray(expected) ? expected.join('|') : expected}, got ${r.status}. Body: ${JSON.stringify(r.body).slice(0, 300)}`);
  } else {
    verbose(`[smoke:pet] PASS ${label}`);
  }
}

function assert(cond, msg) {
  total += 1;
  if (!cond) {
    failures += 1;
    log(`[smoke:pet] FAIL ${msg}`);
  } else {
    verbose(`[smoke:pet] PASS ${msg}`);
  }
}

function randomEmail() {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `smoke-pet-${ts}-${rand}@smoke.invalid`;
}

function randomPassword() {
  const rand = Math.random().toString(36).slice(2, 8);
  return `Smoke${rand}1!`;
}

function randomCharName() {
  const rand = Math.random().toString(36).slice(2, 8);
  return `pet_${rand}`;
}

async function main() {
  log(`[smoke:pet] BASE=${BASE} TIMEOUT_MS=${TIMEOUT_MS}`);

  const jar = new CookieJar();
  const SECT_KEY = process.env.SMOKE_SECT_KEY ?? 'thanh_van';

  // 1. Unauthenticated → 401
  {
    const r = await http(new CookieJar(), '/api/pets/collection');
    assertStatus(r, 401, 'GET /api/pets/collection unauthenticated → 401');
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

  // 3. GET /api/pets/collection — list pets (empty)
  {
    const r = await http(jar, '/api/pets/collection');
    assertStatus(r, 200, 'GET /api/pets/collection → 200');
    const pets = r.body?.data?.pets ?? r.body?.data;
    assert(Array.isArray(pets), 'pets is array');
    // New player should have no pets
    verbose(`[smoke:pet] player has ${pets.length} pet(s)`);
  }

  // 4. GET /api/pets/boxes — public catalog
  {
    const r = await http(jar, '/api/pets/boxes');
    assertStatus(r, 200, 'GET /api/pets/boxes → 200');
    assert(Array.isArray(r.body?.data), 'pet boxes is array');
  }

  // 5. POST /api/pets/:id/feed — negative: no pet
  {
    const r = await http(jar, '/api/pets/nonexistent/feed', {
      method: 'POST',
      body: { itemKey: 'pet_food_basic', qty: 1 },
    });
    assertStatus(r, [400, 404], 'POST /api/pets/nonexistent/feed (no pet) → 400/404');
  }

  // 6. POST /api/pets/:id/evolve — negative: no pet
  {
    const r = await http(jar, '/api/pets/nonexistent/evolve', {
      method: 'POST',
      body: {},
    });
    assertStatus(r, [400, 404], 'POST /api/pets/nonexistent/evolve (no pet) → 400/404');
  }

  log(`[smoke:pet] DONE total=${total} failures=${failures}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(`[smoke:pet] FATAL: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(2);
});
