'use client';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {button,confirmData,confirmWrite,Field,input,isRole,Notice,panel,secondary,type WorkspaceProps} from './ui';
import {useWrite} from './useWrite';

type Inventory={id:string;product:string;category:string;quantity_label:string;status:'out'|'low'|'ordered'|'ok';guest_name:string|null;submitted_as:string};
type Issue={id:string;title:string;location:string;severity: 'low'|'medium'|'high';notes:string;status:'open'|'in_progress'|'resolved';guest_name:string|null;submitted_as:string};
const inventoryStates={out:'חסר',low:'עומד להיגמר',ordered:'בהזמנה',ok:'תקין'};
const issueStates={open:'פתוח',in_progress:'בטיפול',resolved:'טופל'};
const severities={low:'רגילה',medium:'בינונית',high:'דחופה'};

export default function SharedReports({client,profile}:WorkspaceProps) {
  const [inventory,setInventory]=useState<Inventory[]>([]);
  const [issues,setIssues]=useState<Issue[]>([]);
  const [loadError,setLoadError]=useState('');
  const [loading,setLoading]=useState(true);
  const inventoryManager=isRole(profile,'admin','procurement_lead','treasurer');
  const maintenanceManager=isRole(profile,'admin','shift_manager','volunteer_coord','staff');
  const load=useCallback(async()=>{
    const [a,b]=await Promise.all([
      client.from('gan_inventory_reports').select('id,product,category,quantity_label,status,guest_name,submitted_as').order('created_at',{ascending:false}).limit(100),
      client.from('gan_maintenance_reports').select('id,title,location,severity,notes,status,guest_name,submitted_as').order('created_at',{ascending:false}).limit(100),
    ]);
    setInventory(confirmData(a) as Inventory[]); setIssues(confirmData(b) as Issue[]);
  },[client]);
  const refresh=useCallback(async()=>{
    setLoading(true); setLoadError('');
    try { await load(); } catch { setLoadError('לא ניתן לטעון דיווחים מהשרת.'); }
    finally { setLoading(false); }
  },[load]);
  useEffect(()=>{void refresh();},[refresh]);
  const save=useWrite(load);
  function addInventory(e:FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form=e.currentTarget; const fields=new FormData(form);
    void save.run(async()=>{ confirmWrite(await client.from('gan_inventory_reports').insert({
      product:String(fields.get('product')).trim(),category:fields.get('category'),quantity_label:String(fields.get('quantity')).trim(),status:fields.get('status'),
    }).select('id').single()); },()=>form.reset());
  }
  function addIssue(e:FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form=e.currentTarget; const fields=new FormData(form);
    void save.run(async()=>{ confirmWrite(await client.from('gan_maintenance_reports').insert({
      title:String(fields.get('title')).trim(),location:String(fields.get('location')).trim(),severity:fields.get('severity'),notes:String(fields.get('notes')).trim(),
    }).select('id').single()); },()=>form.reset());
  }
  return <section className="space-y-3">
    <div className="flex justify-between gap-2 items-center"><h2 className="font-bold text-lg">דיווחי חוסרים ותחזוקה</h2><button type="button" className={secondary} onClick={()=>void refresh()} disabled={loading||save.busy}>רענון דיווחים</button></div>
    <Notice error={loadError||save.error} message={save.message} />
    <div className="grid gap-3 lg:grid-cols-2">
      <div className={panel}>
        <form onSubmit={addInventory} className="space-y-3"><h3 className="font-bold">דיווח חוסר</h3>
          <Field label="מוצר"><input className={input} name="product" maxLength={140} required /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="קטגוריה"><select className={input} name="category"><option value="food">מזון</option><option value="cleaning">ניקיון</option><option value="disposables">חד־פעמי</option></select></Field>
            <Field label="מצב חוסר"><select className={input} name="status"><option value="out">חסר</option><option value="low">עומד להיגמר</option></select></Field>
          </div>
          <Field label="כמות או יחידות (אופציונלי)"><input className={input} name="quantity" maxLength={100} /></Field>
          <button className={button} type="submit" disabled={save.busy}>שליחת דיווח חוסר</button>
        </form>
        <h4 className="font-bold">חוסרים (עד 100 אחרונים)</h4>
        {loading ? <p role="status">טוען חוסרים…</p> : !loadError && inventory.length===0 && <p>אין דיווחים זמינים.</p>}
        <ul className="divide-y">{inventory.map(item=><li key={item.id} className="py-2 space-y-1">
          <h4 className="font-semibold">{item.product} {item.quantity_label && <span className="text-sm font-normal">({item.quantity_label})</span>}</h4>
          {item.submitted_as==='guest' && <p className="text-xs">דיווח אורח{item.guest_name ? `: ${item.guest_name}`:''}</p>}
          {inventoryManager ? <Field label={`סטטוס ${item.product}`}><select className={input} value={item.status} disabled={save.busy}
            onChange={e=>{const status=e.currentTarget.value;void save.run(async()=>{confirmWrite(await client.from('gan_inventory_reports').update({status}).eq('id',item.id).select('id').single());});}}>
            {Object.entries(inventoryStates).map(([key,label])=><option value={key} key={key}>{label}</option>)}
          </select></Field> : <p>{inventoryStates[item.status]}</p>}
        </li>)}</ul>
      </div>
      <div className={panel}>
        <form onSubmit={addIssue} className="space-y-3"><h3 className="font-bold">דיווח תחזוקה</h3>
          <Field label="תיאור התקלה"><input className={input} name="title" maxLength={140} required /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="מיקום (אופציונלי)"><input className={input} name="location" maxLength={100} /></Field>
            <Field label="דחיפות"><select className={input} name="severity" defaultValue="medium">{Object.entries(severities).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></Field>
          </div>
          <Field label="הערות (אופציונלי)"><input className={input} name="notes" maxLength={600} /></Field>
          <button className={button} type="submit" disabled={save.busy}>שליחת דיווח תחזוקה</button>
        </form>
        <h4 className="font-bold">תקלות (עד 100 אחרונות)</h4>
        {loading ? <p role="status">טוען תקלות…</p> : !loadError && issues.length===0 && <p>אין דיווחים זמינים.</p>}
        <ul className="divide-y">{issues.map(issue=><li key={issue.id} className="py-2 space-y-1">
          <h4 className="font-semibold">{issue.title} ({severities[issue.severity]})</h4>
          {issue.location && <p>{issue.location}</p>}{issue.notes && <p>{issue.notes}</p>}
          {issue.submitted_as==='guest' && <p className="text-xs">דיווח אורח{issue.guest_name ? `: ${issue.guest_name}`:''}</p>}
          {maintenanceManager ? <Field label={`סטטוס ${issue.title}`}><select className={input} value={issue.status} disabled={save.busy}
            onChange={e=>{const status=e.currentTarget.value;void save.run(async()=>{confirmWrite(await client.from('gan_maintenance_reports').update({status}).eq('id',issue.id).select('id').single());});}}>
            {Object.entries(issueStates).map(([key,label])=><option value={key} key={key}>{label}</option>)}
          </select></Field> : <p>{issueStates[issue.status]}</p>}
        </li>)}</ul>
      </div>
    </div>
  </section>;
}
