export type PolicyLimits = {
  maxFileBytes: number;
  maxPages: number;
  parseTimeoutMs: number;
};

const DEFAULTS = {
  POLICY_MAX_FILE_BYTES: 10 * 1024 * 1024,
  POLICY_MAX_PAGES: 100,
  POLICY_PARSE_TIMEOUT_MS: 20_000,
} as const;

// Upper bounds so a typo in an environment variable cannot switch the protection off.
const CEILINGS = {
  POLICY_MAX_FILE_BYTES: 50 * 1024 * 1024,
  POLICY_MAX_PAGES: 500,
  POLICY_PARSE_TIMEOUT_MS: 120_000,
} as const;

function readLimit(name: keyof typeof DEFAULTS, raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULTS[name];
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > CEILINGS[name]) {
    throw new Error(`${name} must be a whole number from 1 to ${CEILINGS[name]}.`);
  }
  return value;
}

/** Reads the upload limits. Throws at startup, naming the variable, when one is invalid. */
export function resolvePolicyLimits(get: (name: string) => string | undefined): PolicyLimits {
  return {
    maxFileBytes: readLimit('POLICY_MAX_FILE_BYTES', get('POLICY_MAX_FILE_BYTES')),
    maxPages: readLimit('POLICY_MAX_PAGES', get('POLICY_MAX_PAGES')),
    parseTimeoutMs: readLimit('POLICY_PARSE_TIMEOUT_MS', get('POLICY_PARSE_TIMEOUT_MS')),
  };
}

export const POLICY_LIMITS = 'POLICY_LIMITS';
