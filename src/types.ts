export type Outcome = 'sale' | 'no_sale' | 'closed' | 'callback';

export const OUTCOMES: { value: Outcome; label: string }[] = [
  { value: 'sale', label: 'Sale' },
  { value: 'no_sale', label: 'No sale' },
  { value: 'closed', label: 'Shop closed' },
  { value: 'callback', label: 'Come back later' },
];

/**
 * `pending`   saved on the phone, never sent yet
 * `syncing`   a send is in flight (or the app was killed mid-send)
 * `synced`    the fake endpoint accepted it
 * `failed`    a send was tried and did not go through; it stays on the phone and is retried
 */
export type VisitStatus = 'pending' | 'syncing' | 'synced' | 'failed';

export interface Visit {
  /** Client-generated. Doubles as the idempotency key so a retry can never create a second copy. */
  id: string;
  shopName: string;
  outcome: Outcome;
  note: string;
  /** ISO timestamp, set on the phone at the moment the agent tapped Save. */
  createdAt: string;
  status: VisitStatus;
  attempts: number;
  lastError: string | null;
  lastAttemptAt: string | null;
  nextRetryAt: string | null;
  syncedAt: string | null;
}

export interface NewVisitInput {
  shopName: string;
  outcome: Outcome;
  note: string;
}
