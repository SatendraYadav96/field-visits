import { Visit } from '../types';
import { SyncTransport } from './syncEngine';

const DEFAULT_FAILURE_RATE = 0.35;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readNumber(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * The default endpoint: it lives inside the app, so the app runs with no server and no network.
 * It fails about a third of the time on purpose, so the retry path is visible on the first launch
 * instead of being something you have to take on trust.
 */
export class FakeTransport implements SyncTransport {
  readonly calls: string[] = [];
  readonly received = new Map<string, number>();
  private readonly failureRate: number;
  private readonly latencyMs: number;
  private readonly random: () => number;

  constructor(config: { failureRate?: number; latencyMs?: number; random?: () => number } = {}) {
    this.failureRate = config.failureRate ?? DEFAULT_FAILURE_RATE;
    this.latencyMs = config.latencyMs ?? 700;
    this.random = config.random ?? Math.random;
  }

  async send(visit: Visit): Promise<void> {
    this.calls.push(visit.id);
    await delay(this.latencyMs);
    if (this.random() < this.failureRate) {
      throw new Error('No signal. The visit is still on this phone.');
    }
    // Same id twice is the same visit: the endpoint counts it once.
    this.received.set(visit.id, (this.received.get(visit.id) ?? 0) + 1);
  }
}

/** Used only when EXPO_PUBLIC_SYNC_URL is set, e.g. pointing at server/stub-server.js. */
export class HttpTransport implements SyncTransport {
  constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs = 10_000
  ) {}

  async send(visit: Visit): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await fetch(`${this.baseUrl.replace(/\/$/, '')}/visits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: visit.id, shopName: visit.shopName, outcome: visit.outcome, note: visit.note, createdAt: visit.createdAt }),
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Server said ${response.status}. The visit is still on this phone.`);
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('The server took too long. The visit is still on this phone.');
      }
      throw error instanceof Error ? error : new Error('Could not reach the server.');
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createTransport(): SyncTransport {
  const baseUrl = process.env.EXPO_PUBLIC_SYNC_URL;
  if (baseUrl && baseUrl.length > 0) {
    return new HttpTransport(baseUrl);
  }
  return new FakeTransport({
    failureRate: readNumber(process.env.EXPO_PUBLIC_SYNC_FAILURE_RATE, DEFAULT_FAILURE_RATE),
  });
}
