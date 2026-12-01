/**
 * Address checks for the reference links the AI suggests.
 *
 * The links come from the model, so they are untrusted input: a link that points
 * at the machine or the private network of the deployment must never be fetched
 * by the API. These helpers are pure so they can be tested without a network.
 */

/** An IPv4 address in one of the ranges that must never be fetched. */
function isBlockedIpv4(address: string): boolean {
  const parts = address.split('.').map(Number);
  if (
    parts.length !== 4 ||
    parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) {
    return false;
  }
  const [a, b] = parts as [number, number, number, number];

  if (a === 0) return true; // "this" network
  if (a === 10) return true; // private
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local (cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 168) return true; // private
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast and reserved
  return false;
}

/** An IPv6 address in one of the ranges that must never be fetched. */
function isBlockedIpv6(address: string): boolean {
  const lower = address.toLowerCase().split('%')[0] ?? '';

  if (lower === '::' || lower === '::1') return true; // unspecified, loopback
  if (lower.startsWith('fe80')) return true; // link-local
  if (/^f[cd]/.test(lower)) return true; // unique local fc00::/7
  if (lower.startsWith('ff')) return true; // multicast

  // An IPv4-mapped address (::ffff:127.0.0.1) is checked as the IPv4 address it carries.
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(lower);
  if (mapped?.[1]) return isBlockedIpv4(mapped[1]);

  return false;
}

/**
 * True when the address must not be fetched: loopback, private, link-local,
 * CGNAT, unspecified, multicast or an IPv4-mapped form of one of those.
 */
export function isBlockedAddress(address: string): boolean {
  const trimmed = address.trim();
  if (!trimmed) return true;
  if (trimmed.includes(':')) return isBlockedIpv6(trimmed);
  return isBlockedIpv4(trimmed);
}

/**
 * Checks a link before it is fetched: only https, no credentials in the URL and
 * a host that does not resolve to a blocked address.
 *
 * `lookup` is injected so the check can be tested without a DNS server.
 */
export async function isSafeUrl(
  url: string,
  lookup: (hostname: string) => Promise<string[]>,
): Promise<boolean> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (!parsed.hostname) return false;

  let addresses: string[];
  try {
    addresses = await lookup(parsed.hostname);
  } catch {
    return false;
  }

  if (addresses.length === 0) return false;
  return addresses.every((address) => !isBlockedAddress(address));
}
