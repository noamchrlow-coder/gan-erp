'use client';

import {useEffect,useState} from 'react';
import {confirmData,Notice,secondary,type WorkspaceProps} from './ui';

type Gap={starts_at:string;ends_at:string;state:'open'|'partially_open'|'claimed'|'check_other_duty'};
const dayFormat=new Intl.DateTimeFormat('he-IL',{weekday:'long',day:'numeric',month:'numeric',timeZone:'Asia/Jerusalem'});
const timeFormat=new Intl.DateTimeFormat('he-IL',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Jerusalem'});
const states:Record<Gap['state'],string>={open:'נפתחה הרשמה להורים',partially_open:'נפתחה הרשמה לחלק מהשעות',claimed:'הורה נרשם',check_other_duty:'יש תורנות חופפת, יש לבדוק כיסוי'};

export default function CoverageAlerts({client,refreshKey,onViewDuties}:{client:WorkspaceProps['client'];refreshKey:string|number;onViewDuties:()=>void}) {
  const [gaps,setGaps]=useState<Gap[]>([]);
  const [error,setError]=useState('');
  const [reload,setReload]=useState(0);
  const [showAll,setShowAll]=useState(false);
  useEffect(()=>{
    let active=true;
    void client.rpc('gan_teacher_coverage_alerts').then(response=>{
      if(!active)return;
      try {setGaps(confirmData(response) as Gap[]);setError('');}
      catch {setGaps([]);setError('לא ניתן לבדוק כרגע אם חסר צוות בשיבוץ.');}
    },()=>{if(active){setGaps([]);setError('לא ניתן לבדוק כרגע אם חסר צוות בשיבוץ.');}});
    return ()=>{active=false;};
  },[client,reload,refreshKey]);
  if(error)return <div className="space-y-2"><Notice error={error}/><button type="button" className={secondary} onClick={()=>setReload(n=>n+1)}>בדיקה מחדש</button></div>;
  if(!gaps.length)return null;
  const outstanding=gaps.filter(gap=>gap.state!=='claimed');
  const display=[...outstanding,...gaps.filter(gap=>gap.state==='claimed')];
  return <section aria-labelledby="coverage-title" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="coverage-title" className="font-bold">שעות ללא צוות משובץ</h2>
      <button type="button" className={secondary} onClick={onViewDuties}>לתורנויות הורים</button>
    </div>
    <p className="text-sm" role="status">{outstanding.length===1 ? 'חלון אחד ללא כיסוי רשום בשבועיים הקרובים.' : outstanding.length>1 ? `${outstanding.length} חלונות ללא כיסוי רשום בשבועיים הקרובים.` : 'יש הורה רשום לכל החלונות ללא צוות בשבועיים הקרובים.'}</p>
    <ul className="divide-y divide-amber-200">{(showAll?display:display.slice(0,3)).map(gap=>{
      const start=new Date(gap.starts_at),end=new Date(gap.ends_at);
      return <li key={gap.starts_at} className="py-2 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span><strong>{dayFormat.format(start)}</strong> <bdi>{timeFormat.format(start)}–{timeFormat.format(end)}</bdi></span>
        <span>{states[gap.state]}</span>
      </li>;
    })}</ul>
    {display.length>3&&<button type="button" className={secondary} aria-expanded={showAll} onClick={()=>setShowAll(v=>!v)}>{showAll?'הצגה מקוצרת':`כל החלונות (${display.length})`}</button>}
  </section>;
}
