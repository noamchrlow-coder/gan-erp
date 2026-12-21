'use client';

import { useEffect, useState } from 'react';
import { loadDemoReports, saveDemoReports } from '@/lib/domain/demoReportStorage';

const STORAGE_FAILURE = 'השמירה בדפדפן נכשלה. הדיווח או העדכון לא נשמר.';

/** Demo reports intentionally stay on this browser until a secure shared API exists. */
export function useDemoReportList<T>(key: string) {
  const [items, setItems] = useState<T[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function restore() {
      try {
        setItems(loadDemoReports<T>(window.localStorage, key));
        setReady(true);
        setError(null);
      } catch {
        setReady(false);
        setError('לא ניתן לקרוא את הדיווחים בדפדפן. לא בוצעה כתיבה על הנתונים הקיימים.');
      }
    }
    function updateFromOtherTab(event: StorageEvent) {
      if (event.key === key || event.key === null) restore();
    }
    restore();
    window.addEventListener('storage', updateFromOtherTab);
    return () => window.removeEventListener('storage', updateFromOtherTab);
  }, [key]);

  function save(update: (previous: T[]) => T[]): boolean {
    if (!ready) return false;
    try {
      setItems(saveDemoReports(window.localStorage, key, update));
      setError(null);
      return true;
    } catch {
      setError(STORAGE_FAILURE);
      return false;
    }
  }

  return { items, save, ready, error };
}
