// k6: GET /v1/screens/:id at a fixed arrival rate, as many users. Run it with `node load/run.mjs`.
import { check } from 'k6';
import { hmac } from 'k6/crypto';
import { SharedArray } from 'k6/data';
import { b64encode } from 'k6/encoding';
import exec from 'k6/execution';
import http from 'k6/http';

const TARGET = __ENV.TARGET || 'http://localhost:4080';
const SCREEN = __ENV.SCREEN || 'home';
const RATE = Number(__ENV.RATE || 1000);
const WARMUP_SEC = Number(__ENV.WARMUP_SEC || 30);
const DURATION_SEC = Number(__ENV.DURATION_SEC || 120);
const USERS = Number(__ENV.USERS || 5000);
// The current web build's caps. One request in ten sends none, so it is downgraded.
const CAPS = __ENV.CAPS || '';

function token(index) {
  const encode = (value) => b64encode(JSON.stringify(value), 'rawurl');
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: `load-user-${index}`,
    segment: index % 5 === 0 ? 'new' : 'returning',
    iss: 'sdui-mock-issuer',
    aud: 'sdui-bff',
    iat: now,
    exp: now + 3600,
  };
  const body = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}`;
  return `${body}.${hmac('sha256', __ENV.JWT_SECRET, body, 'base64rawurl')}`;
}

// Signed once and shared by all virtual users. With 5,000 users at 1,000 requests/s each user makes
// 12 a minute, well inside the default limit of 300, so the limiter runs but rejects nothing.
const tokens = new SharedArray('tokens', () =>
  Array.from({ length: USERS }, (_, index) => token(index)),
);

const load = '{scenario:load}';

export const options = {
  scenarios: {
    warmup: {
      executor: 'ramping-arrival-rate',
      startRate: 50,
      timeUnit: '1s',
      stages: [{ target: RATE, duration: `${WARMUP_SEC}s` }],
      preAllocatedVUs: 300,
      maxVUs: 2000,
      gracefulStop: '2s',
    },
    load: {
      executor: 'constant-arrival-rate',
      startTime: `${WARMUP_SEC + 2}s`,
      rate: RATE,
      timeUnit: '1s',
      duration: `${DURATION_SEC}s`,
      preAllocatedVUs: 400,
      maxVUs: 2000,
    },
  },
  // Only the measured scenario counts; the warm-up is not part of the result.
  thresholds: {
    [`http_req_duration${load}`]: ['p(95)<150'],
    [`http_req_failed${load}`]: ['rate<0.001'],
    // A 200 whose offers or profile section degraded is fast, and must not pass as a served screen.
    [`checks${load}`]: ['rate>0.999'],
    // Requests k6 could not start in time: the target rate was then not really applied.
    [`dropped_iterations${load}`]: [`count<${Math.ceil(RATE * DURATION_SEC * 0.001)}`],
    [`http_reqs${load}`]: ['count>0'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  discardResponseBodies: false,
};

export default function () {
  const n = exec.scenario.iterationInTest;
  // A step coprime with USERS visits every user in turn.
  const headers = { Authorization: `Bearer ${tokens[(n * 7) % tokens.length]}` };
  if (CAPS && n % 10 !== 0) headers['X-SDUI-Caps'] = CAPS;
  const response = http.get(`${TARGET}/v1/screens/${SCREEN}`, {
    headers,
    tags: { name: `/v1/screens/${SCREEN}` },
    timeout: '10s',
  });
  check(response, {
    'status is 200': (r) => r.status === 200,
    'offers are shown': (r) => typeof r.body === 'string' && r.body.includes('"type":"OfferCard'),
    // Every load user's profile is named "Load"; a degraded profile section greets without a name.
    'profile is shown': (r) => typeof r.body === 'string' && r.body.includes(', Load"'),
  });
}

export function handleSummary(data) {
  const values = (name) => (data.metrics[`${name}${load}`] || { values: {} }).values;
  const duration = values('http_req_duration');
  const requests = values('http_reqs').count || 0;
  const checks = values('checks');
  const failedThresholds = Object.entries(data.metrics).flatMap(([name, metric]) =>
    Object.entries(metric.thresholds || {})
      .filter(([, result]) => !result.ok)
      .map(([rule]) => `${name}: ${rule}`),
  );
  const ms = (value) => (value === undefined ? undefined : Math.round(value * 10) / 10);
  const result = {
    targetRps: RATE,
    durationSec: DURATION_SEC,
    users: USERS,
    requests,
    achievedRps: ms(requests / DURATION_SEC),
    latencyMs: Object.fromEntries(Object.entries(duration).map(([key, value]) => [key, ms(value)])),
    // For `http_req_failed`, k6 counts a failed request as a "pass" of the metric.
    failedRequests: values('http_req_failed').passes || 0,
    errorRate: values('http_req_failed').rate || 0,
    failedChecks: checks.fails || 0,
    droppedIterations: values('dropped_iterations').count || 0,
    maxVus: (data.metrics.vus_max || { values: {} }).values.max,
    failedThresholds,
  };
  const out = { stdout: `${JSON.stringify(result, null, 2)}\n` };
  if (__ENV.SUMMARY_FILE) out[__ENV.SUMMARY_FILE] = JSON.stringify(result, null, 2);
  return out;
}
