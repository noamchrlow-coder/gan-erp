'use client';
import { useRef, useState } from 'react';

export function useWrite(refresh: () => Promise<void>) {
  const lock=useRef(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  async function run(action:()=>Promise<void>, onSuccess?:()=>void) {
    if(lock.current) return;
    lock.current=true; setBusy(true); setError(''); setMessage('');
    try {
      await action();
      onSuccess?.();
      setMessage('השינוי נשמר בשרת.');
      try { await refresh(); }
      catch { setError('השינוי נשמר, אך הרשימה לא נטענה מחדש. נסו לרענן.'); }
    } catch { setError('לא התקבל אישור שמירה. בדקו את הפרטים וההרשאה ונסו שוב.'); }
    finally { lock.current=false; setBusy(false); }
  }
  return {run,busy,error,message};
}
