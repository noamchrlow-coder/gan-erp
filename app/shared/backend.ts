// Server use only. Never include guestServerKey or rateSecret in page props or responses.
export function sharedBackendConfig() {
  const mode = process.env.GAN_SHARED_WORKSPACE;
  const url = process.env.NEXT_PUBLIC_GAN_STAGING_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_GAN_STAGING_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey || process.env.VERCEL_ENV === 'production') return null;
  try {
    const backend = new URL(url);
    if (backend.username || backend.password || backend.search || backend.hash || backend.pathname !== '/') return null;
    const legacy = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (legacy && new URL(legacy).origin === backend.origin) return null;
    const local = mode === 'local' && !process.env.VERCEL_ENV && ['localhost','127.0.0.1'].includes(backend.hostname);
    const staging = mode === 'staging' && backend.protocol === 'https:' && backend.hostname.endsWith('.supabase.co') && publishableKey.startsWith('sb_publishable_');
    if (!staging && !local) return null;
    const guestServerKey=process.env.GAN_STAGING_GUEST_SUPABASE_SECRET_KEY;
    const rateSecret=process.env.GAN_STAGING_GUEST_RATE_SECRET;
    let publicOrigin: string | null = null;
    try {
      const origin = new URL(process.env.GAN_STAGING_PUBLIC_ORIGIN ?? '');
      if(origin.href===origin.origin+'/' && (origin.protocol==='https:' || (local && ['localhost','127.0.0.1'].includes(origin.hostname)))) publicOrigin=origin.origin;
    } catch { /* Authenticated preview can run without guest setup. */ }
    const guest = guestServerKey && (local || guestServerKey.startsWith('sb_secret_')) && rateSecret && rateSecret.length>=32 && publicOrigin ? {guestServerKey,rateSecret,publicOrigin} : null;
    return {url:backend.origin,publishableKey,local,guest};
  } catch { return null; }
}
