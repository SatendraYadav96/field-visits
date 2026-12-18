import { NewVisitInput, Outcome, Visit } from './types';
import { OUTCOMES } from './types';

export const MAX_SHOP_NAME = 80;
export const MAX_NOTE = 500;

export function newId(prefix = 'visit'): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export function createVisit(input: NewVisitInput, id: string, now: Date): Visit {
  return {
    id,
    shopName: input.shopName.trim(),
    outcome: input.outcome,
    note: input.note.trim(),
    createdAt: now.toISOString(),
    status: 'pending',
    attempts: 0,
    lastError: null,
    lastAttemptAt: null,
    nextRetryAt: null,
    syncedAt: null,
  };
}

export interface DraftValidation {
  shopName?: string;
  note?: string;
}

export function validateDraft(draft: { shopName: string; note: string }): DraftValidation {
  const problems: DraftValidation = {};
  const shopName = draft.shopName.trim();
  if (shopName.length === 0) {
    problems.shopName = 'Add the shop name so you can tell the visits apart.';
  } else if (shopName.length > MAX_SHOP_NAME) {
    problems.shopName = `Keep the shop name under ${MAX_SHOP_NAME} characters.`;
  }
  if (draft.note.length > MAX_NOTE) {
    problems.note = `Keep the note under ${MAX_NOTE} characters.`;
  }
  return problems;
}

export function hasProblems(problems: DraftValidation): boolean {
  return Object.keys(problems).length > 0;
}

export function outcomeLabel(outcome: Outcome): string {
  const match = OUTCOMES.find((item) => item.value === outcome);
  return match ? match.label : outcome;
}

/** Status text the agent sees. Plain words, because the person reading it is in a shop doorway. */
export function statusLabel(visit: Visit): string {
  switch (visit.status) {
    case 'synced':
      return 'Synced';
    case 'syncing':
      return 'Sending…';
    case 'failed':
      return visit.attempts >= 1 ? 'Not synced · retry' : 'Not synced';
    default:
      return 'Saved on this phone';
  }
}

export function statusTone(visit: Visit): 'neutral' | 'info' | 'ok' | 'warn' {
  switch (visit.status) {
    case 'synced':
      return 'ok';
    case 'syncing':
      return 'info';
    case 'failed':
      return 'warn';
    default:
      return 'neutral';
  }
}

/** A visit left in `syncing` means the app closed mid-send. Treat it as failed so it is retried, never dropped. */
export function normalizeVisits(visits: Visit[]): Visit[] {
  return visits.map((visit) =>
    visit.status === 'syncing'
      ? {
          ...visit,
          status: 'failed',
          lastError: visit.lastError ?? 'The app closed while sending this visit.',
        }
      : visit
  );
}

export function localDayKey(iso: string): string {
  const date = new Date(iso);
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function isToday(iso: string, now: Date): boolean {
  return localDayKey(iso) === localDayKey(now.toISOString());
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDay(now: Date): string {
  return now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
}

export function newestFirst(visits: Visit[]): Visit[] {
  return [...visits].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
