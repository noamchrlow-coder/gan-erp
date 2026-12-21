'use client';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {button,confirmData,confirmWrite,Field,ganDateKey,input,isRole,Notice,panel,secondary,type WorkspaceProps} from './ui';
import {useWrite} from './useWrite';

type Order={id:string;week_start:string;status:'draft'|'submitted'|'received'};
type Line={id:string;product:string;unit:string;ordered_quantity:number;received_quantity:number|null;receiving_status:'received'|'missing'|'incorrect'|'partial'|null;receiving_notes:string};
type Shortage={id:string;product:string;quantity_label:string};
const orderNames={draft:'טיוטה',submitted:'בהמתנה לקליטה',received:'הקליטה הושלמה'};
const receiptNames={received:'הגיע',missing:'לא הגיע',incorrect:'פריט שגוי',partial:'הגיע חלקית'};
function currentSunday() {
  const date=new Date(ganDateKey()+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()-date.getUTCDay());
  return date.toISOString().slice(0,10);
}

export default function SharedOrders({client,profile}:WorkspaceProps) {
  const canEdit=isRole(profile,'admin','procurement_lead');
  const [orders,setOrders]=useState<Order[]>([]);
  const [shortages,setShortages]=useState<Shortage[]>([]);
  const [lineSets,setLineSets]=useState<Record<string,Line[]>>({});
  const [selected,setSelected]=useState('');
  const [source,setSource]=useState('');
  const [editing,setEditing]=useState<Line|null>(null);
  const [loading,setLoading]=useState(false);
  const [loadError,setLoadError]=useState('');
  const order=orders.find(o=>o.id===selected);
  const lines=lineSets[selected]??[];
  const read=useCallback(async()=>{
    const [a,b]=await Promise.all([
      client.from('gan_orders').select('id,week_start,status').order('week_start',{ascending:false}).limit(40),
      client.from('gan_inventory_reports').select('id,product,quantity_label').in('status',['out','low']).order('created_at',{ascending:false}).limit(100),
    ]);
    setOrders(confirmData(a) as Order[]); setShortages(confirmData(b) as Shortage[]);
  },[client]);
  const readLines=useCallback(async()=>{
    if(!selected) return;
    const response=await client.from('gan_order_lines').select('id,product,unit,ordered_quantity,received_quantity,receiving_status,receiving_notes').eq('order_id',selected).order('product');
    const fetched=confirmData(response) as Line[];
    setLineSets(previous=>({...previous,[selected]:fetched}));
  },[client,selected]);
  const refresh=useCallback(async()=>{ await read(); await readLines(); },[read,readLines]);
  useEffect(()=>{ let active=true; setLoading(true); setLoadError('');
    void refresh().catch(()=>{if(active) setLoadError('לא ניתן לטעון את רשימות ההזמנות.');}).finally(()=>{if(active) setLoading(false);});
    return ()=>{active=false;};
  },[refresh]);
  const save=useWrite(refresh);
  function createOrder(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();const form=e.currentTarget;const fd=new FormData(form);
    let created='';
    void save.run(async()=>{
      const result=confirmWrite(await client.from('gan_orders').insert({week_start:fd.get('week')}).select('id').single<{id:string}>());
      created=result.id as string;
    },()=>{setSelected(created);});
  }
  function saveLine(e:FormEvent<HTMLFormElement>) {
    e.preventDefault(); if(!order) return;
    const form=e.currentTarget; const fd=new FormData(form);
    void save.run(async()=>{confirmWrite(await client.rpc('gan_save_order_line',{
      p_order_id:order.id,p_line_id:editing?.id??null,p_report_id:editing?null:source||null,
      p_product:String(fd.get('product')??'').trim(),p_unit:String(fd.get('unit')).trim(),p_quantity:Number(fd.get('quantity')),
    }));},()=>{form.reset();setSource('');setEditing(null);});
  }
  function receive(e:FormEvent<HTMLFormElement>,lineId:string) {
    e.preventDefault(); if(!order) return;
    const fd=new FormData(e.currentTarget);
    void save.run(async()=>{confirmWrite(await client.rpc('gan_receive_order_line',{
      p_order_id:order.id,p_line_id:lineId,p_status:fd.get('status'),p_quantity:Number(fd.get('quantity')),p_notes:String(fd.get('notes')).trim(),
    }));});
  }
  function complete(step:'submitted'|'received') {
    if(!order) return;
    void save.run(async()=>{confirmWrite(await client.rpc('gan_complete_order_step',{p_order_id:order.id,p_step:step}));});
  }
  return <section className="space-y-3">
    <h2 className="text-lg font-bold">הזמנות שבועיות וקליטת אספקה</h2>
    <p className="text-sm">המסך שומר תיעוד משותף. הוא לא שולח דבר לספק ולא מבצע רכישה או חיוב.</p>
    <Notice error={loadError||save.error} message={save.message} />
    <div className={panel}>
      {canEdit && <form onSubmit={createOrder} className="flex flex-wrap items-end gap-2">
        <Field label="יום ראשון לתחילת שבוע"><input className={input} name="week" type="date" required defaultValue={currentSunday()} /></Field>
        <button type="submit" className={button} disabled={save.busy}>פתיחת טיוטה לשבוע</button>
      </form>}
      <Field label="בחירת הזמנה קיימת"><select className={input} value={selected} disabled={save.busy} onChange={e=>{setEditing(null);setSource('');setSelected(e.currentTarget.value);}}>
        <option value="">בחרו שבוע</option>{orders.map(o=><option key={o.id} value={o.id}>{o.week_start} | {orderNames[o.status]}</option>)}
      </select></Field>
    </div>
    {loading && <p role="status">טוען הזמנות…</p>}
    {order && <div className={panel}>
      <h3 className="font-bold">שבוע {order.week_start} | {orderNames[order.status]}</h3>
      {canEdit && order.status==='draft' && <form key={editing?.id??'add'} onSubmit={saveLine} className="space-y-2 rounded-lg border p-3">
        <h4 className="font-bold">{editing?'עריכת שורה':'הוספת שורה'}</h4>
        {!editing && <Field label="קישור לחוסר קיים (אופציונלי)"><select className={input} value={source} onChange={e=>setSource(e.currentTarget.value)}><option value="">מוצר בהקלדה</option>{shortages.map(s=><option key={s.id} value={s.id}>{s.product}{s.quantity_label?` (${s.quantity_label})`:''}</option>)}</select></Field>}
        <div className="grid gap-2 sm:grid-cols-3">
          {(!source||editing) && <Field label="מוצר"><input className={input} required name="product" maxLength={140} defaultValue={editing?.product} /></Field>}
          <Field label="יחידה"><input className={input} required name="unit" maxLength={40} defaultValue={editing?.unit} /></Field>
          <Field label="כמות להזמנה"><input className={input} required name="quantity" type="number" min="0.001" max="999999" step="0.001" defaultValue={editing?.ordered_quantity} /></Field>
        </div>
        <button type="submit" className={button} disabled={save.busy}>שמירת שורה</button>{editing && <button type="button" className={`${secondary} mr-2`} disabled={save.busy} onClick={()=>setEditing(null)}>ביטול עריכה</button>}
      </form>}
      {!loading&&lines.length===0&&<p>אין שורות בהזמנה.</p>}
      <ul className="divide-y">{lines.map(line=><li key={line.id} className="py-3 space-y-2">
        <h4 className="font-bold">{line.product} | הוזמן: {line.ordered_quantity} {line.unit}</h4>
        {line.receiving_status && <p className="text-sm">{receiptNames[line.receiving_status]} | התקבל: {line.received_quantity}{line.receiving_notes?` | ${line.receiving_notes}`:''}</p>}
        {canEdit && order.status==='draft' && <div className="flex gap-2">
          <button type="button" className={secondary} disabled={save.busy} onClick={()=>{setSource('');setEditing(line);}}>עריכת שורה</button>
          <button type="button" className={secondary} disabled={save.busy} onClick={()=>void save.run(async()=>{confirmWrite(await client.rpc('gan_delete_order_line',{p_order_id:order.id,p_line_id:line.id}));},()=>{if(editing?.id===line.id)setEditing(null);})}>הסרת שורה</button>
        </div>}
        {canEdit && order.status==='submitted' && <form onSubmit={e=>receive(e,line.id)} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <Field label={`תוצאת קליטת ${line.product}`}><select className={input} name="status" defaultValue={line.receiving_status??'received'}>{Object.entries(receiptNames).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></Field>
          <Field label="כמות שהתקבלה"><input className={input} type="number" min="0" max="999999" step="0.001" required name="quantity" defaultValue={line.received_quantity??line.ordered_quantity} /></Field>
          <Field label="הערה (נדרשת לפריט שגוי)"><input className={input} name="notes" maxLength={600} defaultValue={line.receiving_notes} /></Field>
          <button type="submit" className={button} disabled={save.busy}>שמירת קליטה</button>
        </form>}
      </li>)}</ul>
      {canEdit && order.status==='draft' && <button type="button" className={button} disabled={save.busy||loading||lines.length===0} onClick={()=>complete('submitted')}>סיום טיוטה ומעבר לקליטה</button>}
      {canEdit && order.status==='submitted' && <button type="button" className={button} disabled={save.busy||loading||lines.some(line=>!line.receiving_status)} onClick={()=>complete('received')}>סיום קליטת האספקה</button>}
    </div>}
  </section>;
}
