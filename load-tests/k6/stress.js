// Stress: steps of 50, 100, 250, 500 and 1000 VUs, 2 minutes each. Aborts when more than 5% of requests fail.
// Only run this on a machine you can afford to slow down. The access token lives 15 minutes; this run is about 10.
import { setupData, iteration, perEndpointThresholds } from './lib.js';

export const options = {
  // Steps: a 10 s climb to each level, then hold it for the rest of 2 minutes.
  stages: [50, 100, 250, 500, 1000].flatMap((target) => [
    { duration: '10s', target },
    { duration: '1m50s', target },
  ]),
  thresholds: {
    http_req_failed: [{ threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '30s' }],
    http_req_duration: ['p(99)<500'],
    ...perEndpointThresholds(),
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export const setup = setupData;
export default iteration;
