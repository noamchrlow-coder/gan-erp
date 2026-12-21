'use client';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {button,Field,formatGanTime,input,Notice,panel,secondary} from './ui';

type Slot={id:string;title:string;starts_at:string;ends_at:string};
type Action='signup'|'inventory'|'maintenance';
export default function SharedGuest({returnToLogin}:{returnToLogin:()=>void}) {
  const [slots,setSlots]=useState<Slot[]>([]);
  const [slotId,setSlotId]=useState('');
  const [view,setView]=useState<Action>('signup');
  const [loadError,setLoadError]=useState('');
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const lock=useRef(false);
  const refresh=useCallback(async(signal?:AbortSignal)=>{
    setLoading(true);setLoadError('');
    try {
      const r=await fetch('/api/shared/guest',{cache:'no-store',signal});
      const v=await r.json();
      if(!r.ok||!Array.isArray(v.duties))throw new Error('Unavailable');
      if(!signal?.aborted)setSlots(v.duties);
    } catch {if(!signal?.aborted)setLoadError('לא ניתן לטעון תורנויות כרגע. אפשר לנסות לרענן.');}
    finally{if(!signal?.aborted)setLoading(false);}
  },[]);
  useEffect(()=>{const stop=new AbortController();void refresh(stop.signal);return()=>stop.abort();},[refresh]);
  async function submit(e:FormEvent<HTMLFormElement>,action:Action, id?:string) {
    e.preventDefault(); if(lock.current)return;
    const form=e.currentTarget; const fields=Object.fromEntries(new FormData(form));
    if(id)fields.id=id;
    lock.current=true;setBusy(true);setError('');setMessage('');
    try {
      const r=await fetch('/api/shared/guest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,fields}),cache:'no-store'});
      const result=await r.json();
      if(r.status===409){setError('התורנות כבר לא פנויה.');setSlotId('');await refresh();return;}
      if(r.status===429){setError('נשלחו כמה דיווחים מאותה רשת. אפשר לנסות שוב בעוד כמה דקות.');return;}
      if(r.status===400){setError('יש לבדוק את השדות בטופס ולנסות שוב.');return;}
      if(!r.ok||result.accepted!==true)throw new Error('Not confirmed');
      form.reset(); setMessage(action==='signup'?'ההרשמה נשמרה.':'הדיווח נשמר במערכת.');
      if(action==='signup'){setSlotId('');setSlots(previous=>previous.filter(s=>s.id!==id));await refresh();}
    } catch {setError('לא התקבל אישור מהשרת. ההרשמה או הדיווח לא אושרו.');}
    finally{lock.current=false;setBusy(false);}
  }
  function show(next:Action){setView(next);setError('');setMessage('');setSlotId('');}
  return <section className="space-y-3">
    <div className="flex flex-wrap justify-between items-center gap-2">
      <h2 className="text-lg font-bold">הורים | ללא חשבון</h2><button type="button" className={secondary} onClick={returnToLogin} disabled={busy}>כניסת צוות</button>
    </div>
    <nav className="flex flex-wrap gap-2" aria-label="אפשרויות להורים">
      {(['signup','inventory','maintenance'] as const).map(v=><button type="button" key={v} className={v===view?button:secondary} aria-current={v===view?'page':undefined} onClick={()=>show(v)} disabled={busy}>
        {{signup:'תורנויות',inventory:'דיווח חוסר',maintenance:'דיווח תקלה'}[v]}
      </button>)}
    </nav>
    <Notice error={error||(view==='signup'?loadError:'')} message={message}/>
    {view==='signup'&&<div className={panel}>
      <div className="flex justify-between items-center gap-2"><h3 className="font-bold">תורנויות פנויות</h3><button type="button" className={secondary} disabled={busy||loading} onClick={()=>void refresh()}>רענון</button></div>
      {loading&&<p role="status">טוען תורנויות…</p>}
      {!loading&&!loadError&&!slots.length&&<p>אין כרגע תורנויות פתוחות.</p>}
      <ul className="divide-y">{slots.map(slot=><li key={slot.id} className="py-2 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><span><strong>{slot.title}</strong> | {formatGanTime(slot.starts_at)} עד {formatGanTime(slot.ends_at)}</span>
          <button type="button" className={slotId===slot.id?secondary:button} aria-expanded={slotId===slot.id} disabled={busy} onClick={()=>{setError('');setMessage('');setSlotId(slotId===slot.id?'':slot.id);}}>{slotId===slot.id?'סגירה':'הרשמה'}</button>
        </div>
        {slotId===slot.id&&<form onSubmit={e=>void submit(e,'signup',slot.id)} className="flex items-end flex-wrap gap-2">
          <Field label="שם מלא (לצוות בלבד)"><input className={input} name="name" autoComplete="name" minLength={2} maxLength={100} required/></Field>
          <button type="submit" className={button} disabled={busy}>אישור ההרשמה</button>
        </form>}
      </li>)}</ul>
    </div>}
    {view==='inventory'&&<form className={panel} onSubmit={e=>void submit(e,'inventory')}>
      <h3 className="font-bold">דיווח חוסר במטבח</h3>
      <Field label="שם המוצר"><input className={input} name="product" maxLength={140} required/></Field>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="קטגוריה"><select name="category" className={input}><option value="food">מזון</option><option value="cleaning">ניקיון</option><option value="disposables">חד־פעמי</option></select></Field>
        <Field label="מצב חוסר"><select name="status" className={input}><option value="out">חסר</option><option value="low">עומד להיגמר</option></select></Field>
      </div>
      <Field label="כמות (אופציונלי)"><input className={input} name="quantity" maxLength={100}/></Field>
      <Field label="שם המדווח/ת (אופציונלי)"><input className={input} name="name" maxLength={100}/></Field>
      <button type="submit" className={button} disabled={busy}>שליחת דיווח</button>
    </form>}
    {view==='maintenance'&&<form className={panel} onSubmit={e=>void submit(e,'maintenance')}>
      <h3 className="font-bold">דיווח תקלת תחזוקה</h3>
      <Field label="תיאור התקלה"><input className={input} name="title" maxLength={140} required/></Field>
      <Field label="מיקום (אופציונלי)"><input className={input} name="location" maxLength={100}/></Field>
      <Field label="דחיפות"><select className={input} name="severity" defaultValue="medium"><option value="low">רגילה</option><option value="medium">בינונית</option><option value="high">דחופה</option></select></Field>
      <Field label="הערות (אופציונלי)"><input className={input} name="notes" maxLength={600}/></Field>
      <Field label="שם המדווח/ת (אופציונלי)"><input className={input} name="name" maxLength={100}/></Field>
      <button type="submit" className={button} disabled={busy}>שליחת דיווח</button>
    </form>}
  </section>;
}
