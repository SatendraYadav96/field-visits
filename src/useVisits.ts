import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { NewVisitInput, Visit } from './types';
import { createVisit, newId, normalizeVisits } from './visits';
import { createAsyncStorageVisitRepository } from './storage/asyncStorageRepository';
import { createSyncEngine } from './sync/syncEngine';
import { createTransport } from './sync/transport';

export type LoadState = 'loading' | 'ready' | 'error';

export interface LastSync {
  at: string;
  synced: number;
  failed: number;
}

const AUTO_SYNC_INTERVAL_MS = 20_000;

export function useVisits() {
  const repo = useMemo(() => createAsyncStorageVisitRepository(), []);
  const transport = useMemo(() => createTransport(), []);

  const [visits, setVisits] = useState<Visit[]>([]);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<LastSync | null>(null);

  const engine = useMemo(
    () => createSyncEngine({ repo, transport, onChange: setVisits }),
    [repo, transport]
  );

  const load = useCallback(async () => {
    setLoadState('loading');
    setLoadError(null);
    try {
      const stored = await repo.load();
      const normalized = normalizeVisits(stored);
      if (normalized.some((visit, index) => visit.status !== stored[index].status)) {
        await repo.save(normalized);
      }
      setVisits(normalized);
      setLoadState('ready');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Storage would not open.');
      setLoadState('error');
    }
  }, [repo]);

  useEffect(() => {
    void load();
  }, [load]);

  const syncNow = useCallback(
    async (options: { force?: boolean } = {}) => {
      setSyncing(true);
      try {
        const result = await engine.syncPending(options);
        if (result.attempted > 0) {
          setLastSync({ at: new Date().toISOString(), synced: result.synced, failed: result.failed });
        }
        return result;
      } finally {
        setSyncing(false);
      }
    },
    [engine]
  );

  const addVisit = useCallback(
    async (input: NewVisitInput) => {
      const stored = await repo.load();
      const visit = createVisit(input, newId('visit'), new Date());
      const next = [visit, ...stored];
      await repo.save(next);
      setVisits(next);
      // Save first, then try to send. The send failing is not an error the agent has to fix.
      void syncNow();
      return visit;
    },
    [repo, syncNow]
  );

  const retry = useCallback(
    async (visit: Visit) => {
      setRetryingId(visit.id);
      try {
        const result = await engine.retryVisit(visit.id);
        if (result.attempted > 0) {
          setLastSync({ at: new Date().toISOString(), synced: result.synced, failed: result.failed });
        }
      } finally {
        setRetryingId(null);
      }
    },
    [engine]
  );

  // Background attempts: every 20s and whenever the app comes back to the foreground.
  // syncPending respects each visit's nextRetryAt, so this never hammers the endpoint.
  useEffect(() => {
    if (loadState !== 'ready') {
      return;
    }
    const timer = setInterval(() => {
      void syncNow();
    }, AUTO_SYNC_INTERVAL_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void syncNow();
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [loadState, syncNow]);

  return {
    visits,
    loadState,
    loadError,
    syncing,
    retryingId,
    lastSync,
    reload: load,
    addVisit,
    syncNow,
    retry,
  };
}
