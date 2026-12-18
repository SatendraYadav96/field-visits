export const BASE_DELAY_MS = 2_000;
export const MAX_DELAY_MS = 60_000;
const JITTER = 0.2;

/**
 * 2s, 4s, 8s, 16s, 32s, then a 60s ceiling, each wobbled by up to 20%.
 * The wobble matters on a site with one bar of signal: a whole team's phones
 * retrying in lockstep would hit the endpoint together the moment signal returns.
 */
export function computeBackoffMs(attempt: number, random: () => number = Math.random): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  const base = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (safeAttempt - 1));
  const wobble = 1 - JITTER + random() * JITTER * 2;
  return Math.round(base * wobble);
}

export function describeBackoff(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  return seconds < 60 ? `${seconds}s` : `${Math.round(seconds / 60)} min`;
}
