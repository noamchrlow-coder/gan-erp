'use client';

import { createClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Reports from './SharedReports';
import Orders from './SharedOrders';
import Hours from './SharedHours';
import Duties from './SharedDuties';
import Guest from './SharedGuest';
import TeacherRoster from './SharedTeacherRoster';
import CoverageAlerts from './SharedCoverageAlerts';
import { button, Field, input, isRole, Notice, panel, secondary, type Profile } from './ui';

const roleNames: Record<Profile['role'],string> = { parent:'הורה',admin:'מנהל/ת',staff:'צוות חינוכי',procurement_lead:'רכש ומטבח',treasurer:'גזברות',volunteer_coord:'מתנדבים',shift_manager:'שיבוצים' };
type Tab = 'reports' | 'orders' | 'hours' | 'duties' | 'teacherRoster' | 'password';
const names: Record<Tab,string> = { reports:'דיווחים',orders:'הזמנות ואספקה',hours:'שעות התנדבות',duties:'תורנויות',teacherRoster:'שיבוץ צוות',password:'שינוי סיסמה' };

export default function SharedWorkspace({url, publishableKey, guestEnabled, production=false}:{url:string;publishableKey:string;guestEnabled:boolean;production?:boolean}) {
  const [client] = useState(() => createClient(url, publishableKey, {auth:{storageKey:'gan-managed-staging-auth-v1',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}));
  const [guest,setGuest] = useState(false);
  const [profile,setProfile] = useState<Profile|null>(null);
  const [tab,setTab] = useState<Tab>('reports');
  const [coverageRevision,setCoverageRevision] = useState(0);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');
  const operation = useRef(false);
  const authGeneration = useRef(0);

  const loadProfile = useCallback(async (userId:string, generation:number) => {
    const result = await client.from('gan_profiles').select('user_id,display_name,role,active').eq('user_id',userId).maybeSingle();
    if (generation !== authGeneration.current) return false;
    if (result.error || !result.data || !result.data.active || !(result.data.role in roleNames)) {
      setProfile(null);
      setError(production?'לחשבון הזה אין הרשאה לסביבת העבודה. פנו למנהל/ת.':'החשבון לא שויך לסביבת הבדיקה או אינו פעיל. פנו למנהל/ת.');
      return false;
    }
    const authorized = result.data as Profile;
    setProfile(authorized);
    setTab(isRole(authorized,'procurement_lead','treasurer') ? 'orders' : 'reports');
    return true;
  },[client,production]);

  useEffect(() => {
    let active = true;
    const generation = ++authGeneration.current;
    void client.auth.getUser().then(async ({data}) => {
      if (!active || generation !== authGeneration.current) return;
      if (data.user) await loadProfile(data.user.id,generation);
    }).catch(()=>{ if(active) setError('לא ניתן להתחבר לשרת.'); }).finally(()=>{ if(active) setLoading(false); });
    const {data:{subscription}} = client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') { authGeneration.current++; setProfile(null); }
    });
    return () => { active=false; authGeneration.current++; subscription.unsubscribe(); };
  },[client,loadProfile]);

  async function login(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(operation.current) return;
    operation.current=true; setBusy(true); setError(''); setMessage('');
    const form=event.currentTarget;
    const fd=new FormData(form);
    const generation=++authGeneration.current;
    try {
      const {data,error:authError}=await client.auth.signInWithPassword({email:String(fd.get('email')).trim(),password:String(fd.get('password'))});
      form.reset();
      if(authError || !data.user) { setError('הכניסה נכשלה. בדקו את כתובת הדוא״ל והסיסמה.'); return; }
      if(!(await loadProfile(data.user.id,generation))) await client.auth.signOut({scope:'local'});
    } catch { setError('הכניסה לא הושלמה. בדקו את החיבור ונסו שוב.'); }
    finally { operation.current=false; setBusy(false); }
  }
  async function logout() {
    if(operation.current) return;
    operation.current=true; setBusy(true); setError(''); setMessage('');
    try {
      const {error:signOutError}=await client.auth.signOut({scope:'local'});
      if(signOutError) setError('היציאה לא אושרה. נסו שוב.');
      else setProfile(null);
    } catch { setError('היציאה לא אושרה. נסו שוב.'); }
    finally { operation.current=false; setBusy(false); }
  }
  async function changePassword(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(operation.current) return;
    const form=event.currentTarget;
    const fd=new FormData(form);
    const password=String(fd.get('password'));
    setError(''); setMessage('');
    if(password!==String(fd.get('confirm'))) { setError('הסיסמאות אינן זהות.'); return; }
    operation.current=true; setBusy(true);
    try {
      const {data,error:authError}=await client.auth.updateUser({password});
      if(authError || !data.user) { setError('שרת ההתחברות לא אישר את שינוי הסיסמה. ייתכן שצריך להיכנס שוב.'); return; }
      form.reset(); setMessage('שרת ההתחברות אישר את שינוי הסיסמה.');
    } catch { setError('לא התקבל אישור לשינוי הסיסמה.'); }
    finally { operation.current=false; setBusy(false); }
  }

  const tabs:Tab[]=profile?[
    'reports',
    ...(isRole(profile,'admin','procurement_lead','treasurer') ? ['orders'] as const:[]),
    ...(isRole(profile,'admin','volunteer_coord','parent') ? ['hours'] as const:[]),
    ...(isRole(profile,'admin','volunteer_coord','shift_manager','staff','parent') ? ['duties'] as const:[]),
    ...(isRole(profile,'admin','staff','shift_manager') ? ['teacherRoster'] as const:[]),
    'password',
  ]:[];
  function choose(value:Tab) { setTab(value);setError('');setMessage(''); }
  return <main dir="rtl" className="mx-auto max-w-5xl p-4 sm:p-8 space-y-4 text-slate-900">
    <header className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">מערכת הגן | סביבת עבודה משותפת</h1>
        {profile && <button type="button" className={secondary} disabled={busy} onClick={()=>void logout()}>יציאה</button>}
      </div>
      {!production && <p className="text-sm text-slate-600">סביבת בדיקה נפרדת. השתמשו בחשבונות ובנתוני דמה בלבד.</p>}
      {profile && <p className="text-sm font-bold">{profile.display_name} ({roleNames[profile.role]})</p>}
    </header>
    <Notice error={error} message={message} />
    {loading ? <p role="status">בודק התחברות…</p> : !profile && guest && guestEnabled ? <Guest returnToLogin={()=>setGuest(false)} /> : !profile ? (
      <div className="space-y-3">{guestEnabled && <button type="button" className={button} onClick={()=>{setGuest(true);setError('');}}>כניסה להורים ללא חשבון</button>}
      <form className={`${panel} max-w-lg`} onSubmit={login}>
        <h2 className="text-lg font-bold">{production?'כניסת צוות ומנהלים':'כניסה לסביבת הבדיקה'}</h2>
        <Field label="כתובת דוא״ל"><input className={input} dir="ltr" name="email" type="email" autoComplete="username" required /></Field>
        <Field label="סיסמה"><input className={input} dir="ltr" name="password" type="password" autoComplete="current-password" required /></Field>
        <button type="submit" className={button} disabled={busy}>כניסה</button>
      </form></div>
    ) : <>
      <nav aria-label="מסכי סביבת עבודה" className="flex flex-wrap gap-2">
        {tabs.map(value=><button key={value} type="button" className={value===tab?button:secondary} aria-current={value===tab?'page':undefined} disabled={busy} onClick={()=>choose(value)}>{names[value]}</button>)}
      </nav>
      {isRole(profile,'admin','staff','shift_manager') && <CoverageAlerts key={profile.user_id} client={client} refreshKey={`${tab}:${coverageRevision}`} onViewDuties={()=>choose('duties')}/>}
      {tab==='reports' && <Reports client={client} profile={profile} />}
      {tab==='orders' && tabs.includes('orders') && <Orders client={client} profile={profile} />}
      {tab==='hours' && tabs.includes('hours') && <Hours client={client} profile={profile} />}
      {tab==='duties' && tabs.includes('duties') && <Duties client={client} profile={profile} />}
      {tab==='teacherRoster' && tabs.includes('teacherRoster') && <TeacherRoster client={client} profile={profile} onRosterSaved={()=>setCoverageRevision(revision=>revision+1)} />}
      {tab==='password' && <form className={`${panel} max-w-lg`} onSubmit={changePassword}>
        <h2 className="text-lg font-bold">שינוי סיסמה בחשבון המחובר</h2>
        <Field label="סיסמה חדשה"><input className={input} name="password" type="password" minLength={12} autoComplete="new-password" required /></Field>
        <Field label="אימות סיסמה"><input className={input} name="confirm" type="password" minLength={12} autoComplete="new-password" required /></Field>
        <button type="submit" className={button} disabled={busy}>שמירת סיסמה</button>
      </form>}
    </>}
  </main>;
}
