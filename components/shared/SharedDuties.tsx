'use client';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {button,confirmData,confirmWrite,Field,formatGanTime,input,isRole,Notice,panel,secondary,type WorkspaceProps} from './ui';
import {useWrite} from './useWrite';

type Duty={id:string;title:string;starts_at:string;ends_at:string;assigned_at:string|null};
export default function SharedDuties({client,profile}:WorkspaceProps) {
  const [duties,setDuties]=useState<Duty[]>([]);
  const [loadError,setLoadError]=useState('');
  const canPublish=isRole(profile,'admin','shift_manager','volunteer_coord');
  const load=useCallback(async()=>{
    setDuties(confirmData(await client.from('gan_duties').select('id,title,starts_at,ends_at,assigned_at').order('starts_at',{ascending:true}).gte('ends_at',new Date().toISOString()).limit(100)) as Duty[]);
  },[client]);
  async function refresh(){setLoadError('');try{await load();}catch{setLoadError('לא ניתן לטעון תורנויות מהשרת.');}}
  useEffect(()=>{void load().catch(()=>setLoadError('לא ניתן לטעון תורנויות מהשרת.'));},[load]);
  const save=useWrite(load);
  function publish(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();const form=e.currentTarget;const data=new FormData(form);
    void save.run(async()=>{confirmWrite(await client.rpc('gan_publish_duty',{p_title:String(data.get('title')).trim(),p_start:data.get('start'),p_end:data.get('end')}));},()=>form.reset());
  }
  return <section className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">תורנויות פתוחות</h2><button type="button" className={secondary} onClick={()=>void refresh()} disabled={save.busy}>רענון תורנויות</button></div>
    <Notice error={loadError||save.error} message={save.message}/>
    {canPublish&&<form className={panel} onSubmit={publish}>
      <h3 className="font-bold">פרסום תורנות לפי שעון ישראל</h3>
      <Field label="שם התורנות (גלוי להורים, בלי שמות או מידע פרטי)"><input className={input} name="title" required maxLength={140}/></Field>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="תחילת התורנות"><input className={input} name="start" type="datetime-local" required/></Field>
        <Field label="סיום התורנות"><input className={input} name="end" type="datetime-local" required/></Field>
      </div>
      <button type="submit" className={button} disabled={save.busy}>פרסום תורנות</button>
    </form>}
    <ul className={`${panel} divide-y`}>
      {duties.map(duty=><li key={duty.id} className="py-2 flex justify-between items-center gap-3 flex-wrap">
        <span><strong>{duty.title}</strong><br />{formatGanTime(duty.starts_at)} עד {formatGanTime(duty.ends_at)}{duty.assigned_at?' | תפוסה':''}</span>
        {isRole(profile,'parent')&&!duty.assigned_at&&<button type="button" className={button} disabled={save.busy} onClick={()=>void save.run(async()=>{confirmWrite(await client.rpc('gan_claim_duty',{p_duty_id:duty.id}));})}>הרשמה לתורנות</button>}
      </li>)}
      {!duties.length&&!loadError&&<li>אין תורנויות עתידיות להצגה.</li>}
    </ul>
  </section>;
}
