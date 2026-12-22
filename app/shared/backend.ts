// Server use only. Never include credentials in page props or responses.
export function sharedBackendConfig() {
  const mode = process.env.GAN_SHARED_WORKSPACE;
  const url = process.env.NEXT_PUBLIC_GAN_STAGING_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_GAN_STAGING_SUPABASE_PUBLISHABLE_KEY;
  const production=process.env.VERCEL_ENV==='production';
  if (!url || !publishableKey) return null;
  try {
    const backend = new URL(url);
    if (backend.username || backend.password || backend.search || backend.hash || backend.pathname !== '/') return null;
    const legacy = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const exactBranch = process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_REF === 'fix/gan-qa-persistence';
    const isLegacy = backend.origin === 'https://qgtlpfgwbcriqiahwijk.supabase.co';
    const legacyPreview = mode === 'legacy-preview' && exactBranch && isLegacy;
    const legacyProduction = mode === 'legacy-production' && production && process.env.VERCEL_GIT_COMMIT_REF==='main' && isLegacy;
    const explicitLegacy = legacyPreview || legacyProduction;
    if (production && !legacyProduction) return null;
    if (!explicitLegacy && (isLegacy || (legacy && new URL(legacy).origin === backend.origin))) return null;
    const local = mode === 'local' && !process.env.VERCEL_ENV && ['localhost','127.0.0.1'].includes(backend.hostname);
    const staging = mode === 'staging' && backend.protocol === 'https:' && backend.hostname.endsWith('.supabase.co') && publishableKey.startsWith('sb_publishable_');
    if ((!staging && !local && !explicitLegacy) || (explicitLegacy && !publishableKey.startsWith('sb_publishable_'))) return null;
    const guestServerKey=process.env.GAN_STAGING_GUEST_SUPABASE_SECRET_KEY;
    const rateSecret=process.env.GAN_STAGING_GUEST_RATE_SECRET;
    let publicOrigin: string | null = null;
    try {
      const origin = new URL(process.env.GAN_STAGING_PUBLIC_ORIGIN ?? '');
      if(origin.href===origin.origin+'/' && (origin.protocol==='https:' || (local && ['localhost','127.0.0.1'].includes(origin.hostname)))) publicOrigin=origin.origin;
    } catch { /* Authenticated preview can run without guest setup. */ }
    const callerSecret=process.env.GAN_STAGING_GUEST_CALLER_SECRET;
    const edgeOriginAllowed=legacyProduction ? publicOrigin==='https://gan-erp.vercel.app' :
      exactBranch && publicOrigin==='https://gan-erp-git-fix-gan-qa-persistence-noamc.vercel.app';
    const useEdge=edgeOriginAllowed && callerSecret && /^[A-Za-z0-9]{40,128}$/.test(callerSecret);
    const guest = !rateSecret || rateSecret.length < 32 || !publicOrigin ? null :
      useEdge ? {kind:'edge' as const,callerSecret,rateSecret,publicOrigin} :
      !explicitLegacy && guestServerKey && (local || guestServerKey.startsWith('sb_secret_')) ? {kind:'direct' as const,guestServerKey,rateSecret,publicOrigin} : null;
    if (legacyProduction && guest?.kind!=='edge') return null;
    return {url:backend.origin,publishableKey,local,guest,production:legacyProduction};
  } catch { return null; }
}
