import { createSyncEngine, SyncTransport } from '../src/sync/syncEngine';
import { InMemoryVisitRepository } from '../src/storage/repository';
import { computeBackoffMs } from '../src/sync/backoff';
import { Visit } from '../src/types';
import { createVisit, normalizeVisits, validateDraft } from '../src/visits';

const START = '2026-12-18T09:00:00.000Z';

function clock(start = START) {
  let current = new Date(start);
  return {
    now: () => new Date(current),
    advance: (ms: number) => {
      current = new Date(current.getTime() + ms);
    },
  };
}

/** A transport whose answers are scripted per call: 'ok' or 'fail'. Runs out into 'ok'. */
class ScriptedTransport implements SyncTransport {
  calls: string[] = [];
  private plan: ('ok' | 'fail')[];

  constructor(plan: ('ok' | 'fail')[] = []) {
    this.plan = [...plan];
  }

  async send(visit: Visit): Promise<void> {
    this.calls.push(visit.id);
    const answer = this.plan.shift() ?? 'ok';
    if (answer === 'fail') {
      throw new Error('No signal. The visit is still on this phone.');
    }
  }
}

class BlockingTransport implements SyncTransport {
  calls: string[] = [];
  private pending: (() => void)[] = [];

  send(visit: Visit): Promise<void> {
    this.calls.push(visit.id);
    return new Promise<void>((resolve) => {
      this.pending.push(resolve);
    });
  }

  release() {
    const pending = this.pending;
    this.pending = [];
    pending.forEach((resolve) => resolve());
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function visitAt(shop: string, when: Date): Visit {
  return createVisit({ shopName: shop, outcome: 'sale', note: '' }, `visit-${shop}`, when);
}

describe('sync queue', () => {
  it('sends a saved visit and marks it synced', async () => {
    const repo = new InMemoryVisitRepository();
    const transport = new ScriptedTransport();
    const time = clock();
    await repo.save([visitAt('Sharma Store', time.now())]);

    const engine = createSyncEngine({ repo, transport, now: time.now });
    const result = await engine.syncPending();

    expect(result).toMatchObject({ attempted: 1, synced: 1, failed: 0 });
    const [saved] = await repo.load();
    expect(saved.status).toBe('synced');
    expect(saved.syncedAt).toBe(START);
    expect(saved.lastError).toBeNull();
    expect(transport.calls).toEqual(['visit-Sharma Store']);
  });

  it('keeps a visit on the phone when the send fails, and schedules a retry', async () => {
    const repo = new InMemoryVisitRepository();
    const transport = new ScriptedTransport(['fail']);
    const time = clock();
    await repo.save([visitAt('Corner Shop', time.now())]);

    const engine = createSyncEngine({ repo, transport, now: time.now, random: () => 0.5 });
    const result = await engine.syncPending();

    expect(result).toMatchObject({ attempted: 1, synced: 0, failed: 1 });
    const [saved] = await repo.load();
    expect(saved.status).toBe('failed');
    expect(saved.attempts).toBe(1);
    expect(saved.lastError).toContain('No signal');
    expect(saved.nextRetryAt).toBe(new Date(Date.parse(START) + 2_000).toISOString());
  });

  it('waits for the retry clock before trying again', async () => {
    const repo = new InMemoryVisitRepository();
    const transport = new ScriptedTransport(['fail', 'ok']);
    const time = clock();
    await repo.save([visitAt('Corner Shop', time.now())]);

    const engine = createSyncEngine({ repo, transport, now: time.now, random: () => 0.5 });
    await engine.syncPending();

    const tooSoon = await engine.syncPending();
    expect(tooSoon.attempted).toBe(0);
    expect(tooSoon.skipped).toBe(1);
    expect(transport.calls).toHaveLength(1);

    time.advance(2_000);
    const second = await engine.syncPending();
    expect(second).toMatchObject({ attempted: 1, synced: 1 });
    expect(transport.calls).toHaveLength(2);
    const [saved] = await repo.load();
    expect(saved.status).toBe('synced');
    expect(saved.attempts).toBe(1);
  });

  it('sends now when the agent taps Sync now, without waiting for the clock', async () => {
    const repo = new InMemoryVisitRepository();
    const transport = new ScriptedTransport(['fail', 'ok']);
    const time = clock();
    await repo.save([visitAt('Corner Shop', time.now())]);

    const engine = createSyncEngine({ repo, transport, now: time.now });
    await engine.syncPending();
    const forced = await engine.syncPending({ force: true });

    expect(forced).toMatchObject({ attempted: 1, synced: 1 });
    expect(transport.calls).toHaveLength(2);
  });

  it('never sends a visit that is already synced', async () => {
    const repo = new InMemoryVisitRepository();
    const transport = new ScriptedTransport();
    const time = clock();
    await repo.save([visitAt('Sharma Store', time.now())]);

    const engine = createSyncEngine({ repo, transport, now: time.now });
    await engine.syncPending();
    const again = await engine.syncPending({ force: true });

    expect(again.attempted).toBe(0);
    expect(again.skipped).toBe(1);
    expect(transport.calls).toHaveLength(1);
  });

  it('stops trying after the attempt ceiling but still keeps the visit', async () => {
    const repo = new InMemoryVisitRepository();
    const transport = new ScriptedTransport(['fail', 'fail', 'fail', 'fail', 'fail', 'ok']);
    const time = clock();
    await repo.save([visitAt('Closed Shop', time.now())]);

    const engine = createSyncEngine({ repo, transport, now: time.now, maxAttempts: 3, random: () => 0.5 });
    for (let attempt = 0; attempt < 6; attempt += 1) {
      await engine.syncPending({ force: true });
      time.advance(60_000);
    }

    expect(transport.calls).toHaveLength(3);
    const [saved] = await repo.load();
    expect(saved.status).toBe('failed');
    expect(saved.attempts).toBe(3);
    expect(saved.shopName).toBe('Closed Shop');
  });

  it('gives a given-up visit fresh attempts when the agent taps Retry', async () => {
    const repo = new InMemoryVisitRepository();
    const transport = new ScriptedTransport(['fail', 'fail', 'ok']);
    const time = clock();
    await repo.save([visitAt('Closed Shop', time.now())]);

    const engine = createSyncEngine({ repo, transport, now: time.now, maxAttempts: 2, random: () => 0.5 });
    await engine.syncPending({ force: true });
    await engine.syncPending({ force: true });
    await engine.syncPending({ force: true });
    expect(transport.calls).toHaveLength(2);

    const result = await engine.retryVisit('visit-Closed Shop');
    expect(result.synced).toBe(1);
    const [saved] = await repo.load();
    expect(saved.status).toBe('synced');
  });

  it('carries on with the rest of the queue when one visit fails', async () => {
    const repo = new InMemoryVisitRepository();
    const transport = new ScriptedTransport(['fail', 'ok', 'ok']);
    const time = clock();
    await repo.save([
      visitAt('A', time.now()),
      visitAt('B', time.now()),
      visitAt('C', time.now()),
    ]);

    const engine = createSyncEngine({ repo, transport, now: time.now, random: () => 0.5 });
    const result = await engine.syncPending();

    expect(result).toMatchObject({ attempted: 3, synced: 2, failed: 1 });
    const saved = await repo.load();
    expect(saved.map((visit) => visit.status)).toEqual(['failed', 'synced', 'synced']);
  });

  it('does not send the same visit twice when two syncs overlap', async () => {
    const repo = new InMemoryVisitRepository();
    const transport = new BlockingTransport();
    const time = clock();
    await repo.save([visitAt('Sharma Store', time.now())]);

    const engine = createSyncEngine({ repo, transport, now: time.now });
    const first = engine.syncPending();
    const second = engine.syncPending();
    await flush();

    expect(transport.calls).toHaveLength(1);

    transport.release();
    const [firstResult, secondResult] = await Promise.all([first, second]);
    expect(firstResult.synced).toBe(1);
    expect(secondResult.busy).toBe(true);
    expect(transport.calls).toHaveLength(1);
  });
});

describe('surviving a restart', () => {
  it('keeps unsent visits across a reload and retries a visit the app closed mid-send', async () => {
    const repo = new InMemoryVisitRepository();
    const time = clock();
    const saved = visitAt('Sharma Store', time.now());
    // The app was killed after writing `syncing` and before the endpoint answered.
    await repo.save([{ ...saved, status: 'syncing' }, visitAt('Corner Shop', time.now())]);

    const reloaded = normalizeVisits(await repo.load());
    expect(reloaded.map((visit) => visit.status)).toEqual(['failed', 'pending']);
    expect(reloaded[0].lastError).toContain('closed while sending');

    await repo.save(reloaded);
    const transport = new ScriptedTransport();
    const engine = createSyncEngine({ repo, transport, now: time.now });
    const result = await engine.syncPending();

    expect(result.synced).toBe(2);
    expect((await repo.load()).every((visit) => visit.status === 'synced')).toBe(true);
  });
});

describe('backoff', () => {
  it('doubles up to a ceiling', () => {
    const noJitter = () => 0.5;
    expect(computeBackoffMs(1, noJitter)).toBe(2_000);
    expect(computeBackoffMs(2, noJitter)).toBe(4_000);
    expect(computeBackoffMs(3, noJitter)).toBe(8_000);
    expect(computeBackoffMs(6, noJitter)).toBe(60_000);
    expect(computeBackoffMs(20, noJitter)).toBe(60_000);
  });

  it('wobbles by up to 20 percent either way', () => {
    expect(computeBackoffMs(1, () => 0)).toBe(1_600);
    expect(computeBackoffMs(1, () => 1)).toBe(2_400);
  });
});

describe('the form', () => {
  it('asks for a shop name and caps the note', () => {
    expect(validateDraft({ shopName: '   ', note: '' }).shopName).toBeDefined();
    expect(validateDraft({ shopName: 'Sharma Store', note: '' })).toEqual({});
    expect(validateDraft({ shopName: 'Sharma Store', note: 'x'.repeat(501) }).note).toBeDefined();
  });

  it('trims what it stores', () => {
    const visit = createVisit({ shopName: '  Sharma Store ', outcome: 'no_sale', note: '  come back Friday ' }, 'id-1', new Date(START));
    expect(visit.shopName).toBe('Sharma Store');
    expect(visit.note).toBe('come back Friday');
    expect(visit.status).toBe('pending');
  });
});
