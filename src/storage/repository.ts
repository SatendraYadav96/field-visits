import { Visit } from '../types';

export interface VisitRepository {
  load(): Promise<Visit[]>;
  save(visits: Visit[]): Promise<void>;
}

/** Used by the tests, and as the fallback if on-device storage cannot be opened. */
export class InMemoryVisitRepository implements VisitRepository {
  private data: Visit[] = [];

  async load(): Promise<Visit[]> {
    return this.data.map((visit) => ({ ...visit }));
  }

  async save(visits: Visit[]): Promise<void> {
    this.data = visits.map((visit) => ({ ...visit }));
  }
}
