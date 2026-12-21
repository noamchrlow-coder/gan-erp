type StorageReader = Pick<Storage, 'getItem'>;
type StorageWriter = Pick<Storage, 'getItem' | 'setItem'>;

export function loadDemoReports<T>(storage: StorageReader, key: string): T[] {
  const raw = storage.getItem(key);
  const value: unknown = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(value)) throw new Error('Expected a report list');
  return value as T[];
}

export function saveDemoReports<T>(storage: StorageWriter, key: string, update: (previous: T[]) => T[]): T[] {
  // Re-read so a recent change in another tab is not ignored.
  const next = update(loadDemoReports<T>(storage, key));
  storage.setItem(key, JSON.stringify(next));
  return next;
}
