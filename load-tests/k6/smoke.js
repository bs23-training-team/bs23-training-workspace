// Smoke: 1 VU for 1 minute. Checks that the scripts and the seeded accounts work.
import { setupData, iterationBoth, LOAD_THRESHOLDS } from './lib.js';

export const options = {
  vus: 1,
  duration: '1m',
  thresholds: LOAD_THRESHOLDS,
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export const setup = setupData;
export default iterationBoth;
