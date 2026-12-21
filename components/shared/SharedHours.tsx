'use client';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {button,confirmData,confirmWrite,Field,ganDateKey,input,isRole,Notice,panel,secondary,type WorkspaceProps} from './ui';
import {useWrite} from './useWrite';

type Person={user_id:string;display_name:string;active:boolean};
type Hours={id:string;volunteer_id:string;activity_date:string;minutes:number;description:string};
type Total={volunteer_id:string;display_name:string;minutes:number};
function formatMinutes(n:number){return `${Math.floor(n/60)} ש׳ ${n%60} דק׳`;}

export default function SharedHours({client,profile}:WorkspaceProps) {
  const canEdit=isRole(profile,'admin','volunteer_coord');
  const [month,setMonth]=useState(ganDateKey().slice(0,7));
  const [people,setPeople]=useState<Person[]>([]);
  const [snapshots,setSnapshots]=useState<Record<string,{items:Hours[];totals:Total[]}>>({});
  const [editing,setEditing]=useState<Hours|null>(null);
  const [loadError,setLoadError]=useState('');
  const [loading,setLoading]=useState(false);
  const period=/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month) ? `${month}-01`:null;
  const snapshot=period?snapshots[period]:undefined;
  const items=snapshot?.items??[];
  const totals=snapshot?.totals??[];
  const load=useCallback(async()=>{
    if(!period) return;
    const end=new Date(`${period}T00:00:00Z`);end.setUTCMonth(end.getUTCMonth()+1);
    const [a,b,c]=await Promise.all([
      client.from('gan_profiles').select('user_id,display_name,active').eq('role','parent').order('display_name'),
      client.from('gan_volunteer_hours').select('id,volunteer_id,activity_date,minutes,description').gte('activity_date',period).lt('activity_date',end.toISOString().slice(0,10)).order('activity_date',{ascending:false}).limit(100),
      client.rpc('gan_monthly_volunteer_totals',{p_month:period}),
    ]);
    setPeople(confirmData(a) as Person[]);
    const result={items:confirmData(b) as Hours[],totals:confirmData(c) as Total[]};
    setSnapshots(previous=>({...previous,[period]:result}));
  },[client,period]);
  useEffect(()=>{let active=true;setLoading(true);setLoadError('');void load().catch(()=>{if(active)setLoadError('לא ניתן לטעון את שעות ההתנדבות.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[load]);
  const save=useWrite(load);
  function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();const form=e.currentTarget;const data=new FormData(form);
    const values={ activity_date:data.get('date'), minutes:Number(data.get('minutes')), description:String(data.get('description')).trim() };
    void save.run(async()=>{
      const response=editing?await client.from('gan_volunteer_hours').update(values).eq('id',editing.id).select('id').single():
        await client.from('gan_volunteer_hours').insert({...values,volunteer_id:data.get('volunteer')}).select('id').single();
      confirmWrite(response);
    },()=>{form.reset();setEditing(null);setMonth(String(values.activity_date).slice(0,7));});
  }
  return <section className="space-y-3">
    <h2 className="text-lg font-bold">שעות התנדבות שבוצעו</h2><p className="text-sm">הסיכום לפי תאריך הפעילות בפועל. השיבוץ עצמו לא נספר ולא מחושב זיכוי כספי.</p>
    <Notice error={loadError||save.error} message={save.message}/>
    {canEdit && <form key={editing?.id??'new'} className={panel} onSubmit={submit}>
      <h3 className="font-bold">{editing?'תיקון דיווח':'רישום פעילות שבוצעה'}</h3>
      <div className="grid gap-2 sm:grid-cols-3">
        {editing?<p>{people.find(p=>p.user_id===editing.volunteer_id)?.display_name??'מתנדב/ת'}</p>:<Field label="מתנדב/ת"><select name="volunteer" className={input} required defaultValue=""><option value="">בחרו הורה</option>{people.filter(p=>p.active).map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}</select></Field>}
        <Field label="תאריך פעילות"><input className={input} type="date" name="date" required max={ganDateKey()} defaultValue={editing?.activity_date??ganDateKey()}/></Field>
        <Field label="משך בדקות"><input className={input} type="number" name="minutes" required min="1" max="1440" step="1" defaultValue={editing?.minutes}/></Field>
      </div>
      <Field label="תיאור פעילות"><input className={input} name="description" maxLength={240} required defaultValue={editing?.description}/></Field>
      <button className={button} type="submit" disabled={save.busy}>שמירת דיווח</button>{editing&&<button type="button" className={`${secondary} mr-2`} disabled={save.busy} onClick={()=>setEditing(null)}>ביטול תיקון</button>}
    </form>}
    <div className={panel}><Field label="חודש לסיכום"><input className={input} type="month" value={month} max={ganDateKey().slice(0,7)} onChange={e=>{setMonth(e.currentTarget.value);}}/></Field>
      {loading?<p role="status">טוען סיכום…</p>:!loadError&&totals.length===0&&<p>אין שעות שנרשמו בחודש זה.</p>}
      <ul className="divide-y">{totals.map(row=><li className="py-1 font-semibold" key={row.volunteer_id}>{row.display_name}: {formatMinutes(Number(row.minutes))}</li>)}</ul>
      <h3 className="font-bold">דיווחים בחודש (עד 100 אחרונים)</h3>
      <ul className="divide-y">{items.map(row=><li className="py-2 flex justify-between flex-wrap gap-1" key={row.id}>
        <span>{row.activity_date} | {people.find(p=>p.user_id===row.volunteer_id)?.display_name??'מתנדב/ת'} | {row.description} | {formatMinutes(row.minutes)}</span>
        {canEdit&&<button type="button" className={secondary} disabled={save.busy} onClick={()=>setEditing(row)}>תיקון דיווח</button>}
      </li>)}</ul>
    </div>
  </section>;
}
