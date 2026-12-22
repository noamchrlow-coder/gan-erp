import {Suspense} from 'react';
import {connection} from 'next/server';
import SharedWorkspace from '@/components/shared/SharedWorkspace';
import {sharedBackendConfig} from './backend';

export default function SharedPage() {
  return <Suspense fallback={<p className="mx-auto max-w-xl p-8" dir="rtl" role="status">טוען את סביבת העבודה…</p>}><ConfiguredWorkspace /></Suspense>;
}

async function ConfiguredWorkspace() {
  await connection();
  const config=sharedBackendConfig();
  if (!config) return (
    <main dir="rtl" className="mx-auto max-w-xl p-8">
      <h1 className="text-xl font-bold">סביבת העבודה המשותפת</h1>
      <p className="mt-2">סביבת הבדיקה עדיין לא מחוברת. לא בוצעה גישה לנתוני הגן.</p>
    </main>
  );
  return <SharedWorkspace url={config.url} publishableKey={config.publishableKey} guestEnabled={Boolean(config.guest)} production={config.production} />;
}
