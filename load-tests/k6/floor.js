// Where does the time go? Three 20 s phases, 5 VUs each, one after another:
//   1. GET /health/live (no sign-in, no database): the cost of Node + HTTP
//   2. GET /notifications/unread-count (sign-in check + 1 count query): the floor of an authenticated request
//   3. GET /dashboard/pm alone (no other request competing)
// Local only. Needs PERF_PM_PASSWORD (and optionally PM_EMAIL), like latency.js.
import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL, assertLocal, login, authed } from './lib.js';

const phase = (name, startTime) => ({ executor: 'constant-vus', vus: 5, duration: '20s', startTime, exec: name });
const thresholds = {};
for (const n of ['GET /health/live', 'GET /notifications/unread-count', 'GET /dashboard/pm']) thresholds[`http_req_duration{name:${n}}`] = ['max>=0'];

export const options = {
  scenarios: { health: phase('health', '0s'), unread: phase('unread', '22s'), pm: phase('pm', '44s') },
  thresholds,
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(99)', 'max'],
};

export function setup() {
  assertLocal();
  return { pmToken: login(__ENV.PM_EMAIL || 'perfpm@perf.test', __ENV.PERF_PM_PASSWORD) };
}
const ok = (res, name) => check(res, { [`${name} is 200`]: (r) => r.status === 200 });
export function health(d) {
  ok(http.get(`${BASE_URL}/health/live`, { tags: { name: 'GET /health/live' } }), 'health');
}
export function unread(d) {
  ok(http.get(`${BASE_URL}/notifications/unread-count`, authed(d.pmToken, 'GET /notifications/unread-count')), 'unread');
}
export function pm(d) {
  ok(http.get(`${BASE_URL}/dashboard/pm`, authed(d.pmToken, 'GET /dashboard/pm')), 'pm');
}
