// Load: ramp to 20 VUs in 1 minute, hold 3 minutes, ramp down 30 seconds.
import { setupData, iteration, LOAD_THRESHOLDS } from './lib.js';

export const options = {
  stages: [
    { duration: '1m', target: 20 },
    { duration: '3m', target: 20 },
    { duration: '30s', target: 0 },
  ],
  thresholds: LOAD_THRESHOLDS,
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export const setup = setupData;
export default iteration;
