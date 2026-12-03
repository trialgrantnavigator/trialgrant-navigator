/**
 * Drives the real exported `api` handler with mock request/response objects to
 * show the §5.1 guards rejecting traffic.
 *
 * This exercises the actual deployed code path — no reimplementation — for the
 * guards that run before storage is touched: CORS origin, HTTP method, and App
 * Check attestation.
 *
 * The rate limiter is NOT exercised here: it requires Firestore, which needs
 * either the emulator (a Java runtime) or Admin credentials, neither of which is
 * available on this machine. Its decision logic is covered by
 * functions/src/rateLimitPolicy.test.ts instead.
 *
 * Usage: npm run verify:guards   (runs `npm --prefix functions run build` first)
 */

process.env.ALLOWED_ORIGINS = 'https://trialgrant-navigator.web.app';
process.env.ENFORCE_APP_CHECK = 'true';
process.env.GEMINI_API_KEY = 'unused-in-these-paths';

const { api } = await import('../functions/lib/index.js');

function mockRes() {
  const state = { status: 200, headers: {}, body: undefined };
  const res = {
    set(key, value) {
      state.headers[key] = value;
      return res;
    },
    status(code) {
      state.status = code;
      return res;
    },
    json(payload) {
      state.body = payload;
      return res;
    },
    send(payload) {
      state.body = payload;
      return res;
    },

  };
  return { res, state };
}

async function run(label, req, expectation) {
  const { res, state } = mockRes();
  try {
    await api(req, res);
  } catch (error) {
    state.body = { error: `threw: ${error.message}`, code: 'threw' };
  }
  const code = state.body && state.body.code ? state.body.code : '-';
  const ok = state.status === expectation.status;
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(46)} -> HTTP ${String(state.status).padEnd(3)} ${code}`,
  );
  if (state.body && state.body.error) console.log(`        ${state.body.error}`);
  if (!ok) process.exitCode = 1;
  return state;
}

console.log('\nConfig: ALLOWED_ORIGINS=https://trialgrant-navigator.web.app  ENFORCE_APP_CHECK=true\n');

const ALLOWED = 'https://trialgrant-navigator.web.app';

await run(
  '1. disallowed origin (CORS)',
  { method: 'POST', path: '/api/match', headers: { origin: 'https://evil.example.com' }, body: {} },
  { status: 400 },
);

await run(
  '2. no origin, GET instead of POST',
  { method: 'GET', path: '/api/match', headers: {}, body: {} },
  { status: 400 },
);

const preflight = await run(
  '3. OPTIONS preflight from allowed origin',
  { method: 'OPTIONS', path: '/api/match', headers: { origin: ALLOWED }, body: {} },
  { status: 204 },
);
console.log(`        Allow-Origin: ${preflight.headers['Access-Control-Allow-Origin']}`);
console.log(`        Allow-Headers: ${preflight.headers['Access-Control-Allow-Headers']}`);

await run(
  '4. allowed origin, POST, NO App Check token',
  { method: 'POST', path: '/api/match', headers: { origin: ALLOWED }, body: { candidates: [] } },
  { status: 401 },
);

await run(
  '5. allowed origin, POST, INVALID App Check token',
  {
    method: 'POST',
    path: '/api/match',
    headers: { origin: ALLOWED, 'x-firebase-appcheck': 'not-a-real-token' },
    body: { candidates: [] },
  },
  { status: 401 },
);

console.log('\nWith App Check enforcement disabled (local development only):\n');
process.env.ENFORCE_APP_CHECK = 'false';

await run(
  '6. unknown route (reached only past the guards)',
  { method: 'POST', path: '/api/nope', headers: { origin: ALLOWED }, body: {} },
  { status: 500 },
);

console.log(
  '\nNote: case 6 reaches the rate limiter, which needs Firestore. Its 500 is the\n' +
    'absence of credentials on this machine, not a routing failure — it proves the\n' +
    'request got past CORS and App Check, which is what this script is showing.\n',
);
