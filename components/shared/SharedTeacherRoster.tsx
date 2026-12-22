'use client';

import {useEffect,useState,type FormEvent} from 'react';
import {button,ganDateKey,input,isRole,Notice,panel,secondary,type WorkspaceProps} from './ui';

type Shift={weekday:number;is_off:boolean;starts_at:string|null;ends_at:string|null};
type Day=Shift & {revision_id:number;effective_from:string;teacher_key:string;teacher_display_name:string};
type Teacher={key:string;name:string;shifts:Shift[]};
const days=['ראשון','שני','שלישי','רביעי','חמישי','שישי'];
const minTime=(s:string|null)=>s?.slice(0,5)??'';
const blankShift=(weekday:number):Shift=>({weekday,is_off:false,starts_at:'07:30',ends_at:weekday===5?'12:30':'16:00'});
const dateLabel=(v:string)=>new Intl.DateTimeFormat('he-IL',{dateStyle:'short',timeZone:'Asia/Jerusalem'}).format(new Date(`${v}T12:00:00Z`));
function currentSunday(){const d=new Date(`${ganDateKey()}T12:00:00Z`);d.setUTCDate(d.getUTCDate()-d.getUTCDay());return d.toISOString().slice(0,10);}
function group(rows:Day[]):Teacher[]{
  return Array.from(Map.groupBy(rows,row=>row.teacher_key).values()).map(list=>({key:list[0].teacher_key,name:list[0].teacher_display_name,shifts:list})).sort((a,b)=>a.name.localeCompare(b.name,'he'));
}

export default function TeacherRoster({client,profile,onRosterSaved}:WorkspaceProps & {onRosterSaved:()=>void}) {
  const [rows,setRows]=useState<Day[]>([]);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [reload,setReload]=useState(0);
  const [draft,setDraft]=useState<Teacher[]|null>(null);
  const [effective,setEffective]=useState(currentSunday);
  const manager=isRole(profile,'admin','shift_manager');
  useEffect(()=>{
    let active=true;
    void (async()=>{
      try {
        const result=await client.from('gan_current_teacher_roster').select('revision_id,effective_from,teacher_key,teacher_display_name,weekday,is_off,starts_at,ends_at');
        if(!active)return;
        if(result.error)throw new Error('Roster unavailable');
        setRows(result.data??[]);
      }catch{if(active)setError('לא ניתן לטעון את שיבוץ הצוות. נסו לרענן.');}
      finally{if(active)setLoading(false);}
    })();
    return ()=>{active=false;};
  },[client,reload]);
  const teachers=group(rows);
  const edit=(key:string,apply:(t:Teacher)=>Teacher)=>setDraft(v=>v?.map(t=>t.key===key?apply(t):t)??null);
  const change=(key:string,index:number,apply:(s:Shift)=>Shift)=>edit(key,t=>({...t,shifts:t.shifts.map(s=>s.weekday===index?apply(s):s)}));
  function begin(){setError('');setMessage('');setEffective(currentSunday());setDraft(teachers.map(t=>({...t,shifts:days.map((_,i)=>t.shifts.find(s=>s.weekday===i)??blankShift(i))})));}
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!manager||!draft?.length||saving)return;
    setSaving(true);setError('');setMessage('');
    try{
      const payload=draft.flatMap(t=>t.shifts.map(s=>({teacher_key:t.key,teacher_display_name:t.name.trim(),weekday:s.weekday,is_off:s.is_off,starts_at:s.is_off?null:s.starts_at,ends_at:s.is_off?null:s.ends_at})));
      const result=await client.rpc('gan_publish_teacher_roster',{p_effective_from:effective,p_expected_revision:rows[0]?.revision_id??null,p_rows:payload});
      if(result.error?.code==='40001'){setError('מישהו כבר עדכן את השיבוץ למועד הזה. בטלו את העריכה, רעננו ונסו שוב.');return;}
      if(result.error||typeof result.data!=='number')throw new Error('Roster not approved');
      setDraft(null);setMessage(`השיבוץ נשמר בענן, החל מ־${dateLabel(effective)}.`);setLoading(true);setReload(n=>n+1);onRosterSaved();
    }catch{setError('שמירת השיבוץ נכשלה. בדקו שלכל עובדת נבחרו כל הימים וששעת הסיום מאוחרת משעת ההתחלה. אם התחלף השבוע, פתחו את העורך מחדש.');}
    finally{setSaving(false);}
  }
  return <section className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-bold">שיבוץ עבודה שבועי לצוות</h2>
      <div className="flex gap-2">
        {!draft && manager && <button type="button" className={button} disabled={loading||!!error} onClick={begin}>עריכת שיבוץ</button>}
        {!draft && <button type="button" className={secondary} disabled={loading} onClick={()=>{setError('');setLoading(true);setReload(n=>n+1);}}>רענון שיבוץ</button>}
      </div>
    </div>
    <Notice error={error} message={message}/>
    {draft ? <form className="space-y-4" onSubmit={save}>
      <p>השינויים יחולו מדי שבוע, החל מיום ראשון {dateLabel(effective)}.</p>
      {draft.map(t=><fieldset className={panel} key={t.key} disabled={saving}>
        <legend className="font-bold">{t.name||'עובדת חדשה'}</legend>
        <label className="block max-w-xs">שם העובדת<input className={input} required maxLength={100} value={t.name} onChange={e=>edit(t.key,x=>({...x,name:e.target.value}))}/></label>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{days.map((day,i)=>{
          const s=t.shifts.find(entry=>entry.weekday===i)??blankShift(i);
          return <fieldset className="border rounded-lg p-2 space-y-2" key={day}>
            <legend className="font-semibold">{day}</legend>
            <label className="flex gap-2"><input type="checkbox" checked={s.is_off} onChange={e=>change(t.key,i,x=>({...x,is_off:e.target.checked}))}/>חופשי</label>
            {!s.is_off&&<div className="grid grid-cols-2 gap-1">
              <label>התחלה<input className={input} type="time" required value={minTime(s.starts_at)} onChange={e=>change(t.key,i,x=>({...x,starts_at:e.target.value}))}/></label>
              <label>סיום<input className={input} type="time" required value={minTime(s.ends_at)} onChange={e=>change(t.key,i,x=>({...x,ends_at:e.target.value}))}/></label>
            </div>}
          </fieldset>;
        })}</div>
        <button type="button" className={secondary} onClick={()=>setDraft(v=>v?.filter(x=>x.key!==t.key)??null)}>הסרת עובדת מהשיבוץ החדש</button>
      </fieldset>)}
      <div className="flex flex-wrap gap-2"><button type="button" className={secondary} disabled={saving||draft.length>=20} onClick={()=>setDraft(v=>[...(v??[]),{key:crypto.randomUUID(),name:'',shifts:days.map((_,i)=>blankShift(i))}])}>הוספת עובדת</button>
        <button type="submit" className={button} disabled={saving||!draft.length}>{saving?'שומר…':'שמירת שיבוץ בענן'}</button>
        <button type="button" className={secondary} disabled={saving} onClick={()=>{setDraft(null);setError('');}}>ביטול</button></div>
    </form> : loading ? <p role="status">טוען שיבוץ מהענן…</p> : !error && !rows.length ? <p>לא פורסם שיבוץ שבועי.</p> : !error && rows[0]?.effective_from ? <>
      <p>השיבוץ חוזר מדי שבוע מ־{dateLabel(rows[0].effective_from)}. כל השעות לפי שעון ישראל.</p>
      <div className="overflow-x-auto"><table className="w-full min-w-[34rem] text-right">
        <caption className="sr-only">שעות העבודה של הצוות לפי ימי השבוע</caption>
        <thead><tr><th scope="col" className="p-2">יום</th>{teachers.map(t=><th scope="col" className="p-2" key={t.key}>{t.name}</th>)}</tr></thead>
        <tbody>{days.map((day,i)=><tr className="border-t border-slate-200" key={day}>
          <th scope="row" className="p-2">{day}</th>{teachers.map(t=>{const s=t.shifts.find(row=>row.weekday===i);return <td className="p-2" key={t.key}><bdi>{!s?'לא נקבע':s.is_off?'חופשי':`${minTime(s.starts_at)}–${minTime(s.ends_at)}`}</bdi></td>;})}
        </tr>)}</tbody>
      </table></div>
    </> : null}
  </section>;
}
