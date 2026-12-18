import AsyncStorage from '@react-native-async-storage/async-storage';
import { Visit } from '../types';
import { VisitRepository } from './repository';

const KEY = 'field-visits/v1';
const CORRUPT_KEY = 'field-visits/v1.corrupt';

/**
 * One JSON document, rewritten on every change. A few hundred visits a day is nothing for
 * AsyncStorage, and a single document means a visit can never be half-written across two keys.
 */
export function createAsyncStorageVisitRepository(): VisitRepository {
  return {
    async load() {
      const raw = await AsyncStorage.getItem(KEY);
      if (!raw) {
        return [];
      }
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as Visit[]) : [];
      } catch {
        // Keep the unreadable copy instead of silently overwriting it on the next save.
        await AsyncStorage.setItem(CORRUPT_KEY, raw);
        return [];
      }
    },
    async save(visits) {
      await AsyncStorage.setItem(KEY, JSON.stringify(visits));
    },
  };
}
