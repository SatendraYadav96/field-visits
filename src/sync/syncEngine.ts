import { Visit } from '../types';
import { VisitRepository } from '../storage/repository';
import { computeBackoffMs } from './backoff';

export interface SyncTransport {
  /** Resolves when the endpoint has the visit. Rejects when it does not. Must be safe to call twice with the same id. */
  send(visit: Visit): Promise<void>;
}

export interface SyncResult {
  attempted: number;
  synced: number;
  failed: number;
  skipped: number;
  /** True when this call joined a sync that was already running instead of starting its own. */
  busy: boolean;
}

export interface SyncEngineOptions {
  repo: VisitRepository;
  transport: SyncTransport;
  now?: () => Date;
  random?: () => number;
  maxAttempts?: number;
  onChange?: (visits: Visit[]) => void;
}

export interface SyncEngine {
  /** Sends every visit that is due. `force` ignores the retry clock but still respects the attempt ceiling. */
  syncPending(options?: { force?: boolean }): Promise<SyncResult>;
  /** Manual retry from the UI: gives the visit a fresh set of attempts and sends it now. */
  retryVisit(id: string): Promise<SyncResult>;
}

export const DEFAULT_MAX_ATTEMPTS = 5;

const EMPTY_RESULT: SyncResult = { attempted: 0, synced: 0, failed: 0, skipped: 0, busy: false };

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'The visit did not reach the server.';
}

export function createSyncEngine(options: SyncEngineOptions): SyncEngine {
  const { repo, transport, onChange } = options;
  const now = options.now ?? (() => new Date());
  const random = options.random ?? Math.random;
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  let inFlight: Promise<SyncResult> | null = null;

  async function run(force: boolean): Promise<SyncResult> {
    // Reload from storage: the queue on disk is the truth, not a copy held in React state.
    const visits = await repo.load();
    const startedAt = now().getTime();
    const result: SyncResult = { ...EMPTY_RESULT };

    for (let index = 0; index < visits.length; index += 1) {
      const visit = visits[index];

      if (visit.status === 'synced') {
        result.skipped += 1;
        continue;
      }
      if (visit.attempts >= maxAttempts) {
        result.skipped += 1;
        continue;
      }
      const dueAt = visit.nextRetryAt ? Date.parse(visit.nextRetryAt) : 0;
      if (!force && dueAt > startedAt) {
        result.skipped += 1;
        continue;
      }

      // Write `syncing` to disk first, so a crash mid-send is visible on the next launch
      // and normalizeVisits() turns it back into a retry instead of a lost visit.
      visits[index] = { ...visit, status: 'syncing', lastAttemptAt: now().toISOString() };
      await repo.save(visits);
      onChange?.(visits);
      result.attempted += 1;

      try {
        await transport.send(visits[index]);
        const finishedAt = now().toISOString();
        visits[index] = {
          ...visits[index],
          status: 'synced',
          lastError: null,
          nextRetryAt: null,
          lastAttemptAt: finishedAt,
          syncedAt: finishedAt,
        };
        result.synced += 1;
      } catch (error) {
        const attempts = visit.attempts + 1;
        const delay = computeBackoffMs(attempts, random);
        visits[index] = {
          ...visits[index],
          status: 'failed',
          attempts,
          lastError: messageOf(error),
          lastAttemptAt: now().toISOString(),
          nextRetryAt: new Date(now().getTime() + delay).toISOString(),
        };
        result.failed += 1;
      }

      await repo.save(visits);
      onChange?.(visits);
    }

    return result;
  }

  function syncPending(syncOptions: { force?: boolean } = {}): Promise<SyncResult> {
    if (inFlight) {
      return inFlight.then((result) => ({ ...result, busy: true }));
    }
    const promise = run(syncOptions.force === true).finally(() => {
      inFlight = null;
    });
    inFlight = promise;
    return promise;
  }

  async function retryVisit(id: string): Promise<SyncResult> {
    const visits = await repo.load();
    const index = visits.findIndex((visit) => visit.id === id);
    if (index === -1) {
      return { ...EMPTY_RESULT };
    }
    if (visits[index].status === 'synced') {
      return { ...EMPTY_RESULT, skipped: 1 };
    }
    visits[index] = { ...visits[index], attempts: 0, nextRetryAt: null, status: 'pending' };
    await repo.save(visits);
    onChange?.(visits);
    return syncPending({ force: true });
  }

  return { syncPending, retryVisit };
}
