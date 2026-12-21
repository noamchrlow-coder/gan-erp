import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const modulePath = process.env.GAN_PGLITE_MODULE;
if (!modulePath) throw new Error('Set GAN_PGLITE_MODULE to the local PGlite dist/index.js path.');
const { PGlite } = await import(pathToFileURL(modulePath));
const db = new PGlite();
try {
  // Minimal Supabase Auth contract only. Supabase Auth/PostgREST are not running in this test.
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;`);
  await db.exec(await readFile(new URL('../migrations/20261221000100_gan_shared_workspace.sql',import.meta.url),'utf8'));
  const ids = Object.fromEntries(['admin','procurement_lead','treasurer','volunteer_coord','staff','parent','parent2','inactive','shift_manager'].map(
    (role,index) => [role, `00000000-0000-4000-8000-${String(index+1).padStart(12,'0')}`]));
  for (const [key,id] of Object.entries(ids)) {
    await db.query('insert into auth.users values ($1)',[id]);
    await db.query('insert into gan_profiles values ($1,$2,$3,$4)',[id,key, key === 'parent2' || key === 'inactive' ? 'parent' : key,key !== 'inactive']);
  }
  async function as(role,key,fn) {
    await db.exec(`set role ${role}`);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[key]??'']);
    try { return await fn(); }
    finally { await db.exec('reset role'); }
  }
  async function denied(fn, code='42501') { await assert.rejects(fn,(err)=>err.code===code); }
  const row=async (query, params=[]) => (await db.query(query,params)).rows[0];
  const count=async (name) => Number((await row(`select count(*) from ${name}`)).count);

  await as('anon','',async()=>{
    await denied(()=>db.query('select * from gan_inventory_reports'));
    await denied(()=>db.query("insert into gan_maintenance_reports(title,severity) values ('No','low')"));
    await denied(()=>db.query("select gan_claim_duty('00000000-0000-4000-8000-000000000001')"));
  });
  await as('authenticated','inactive',async()=>{
    await denied(()=>db.query("insert into gan_inventory_reports(product,category,status) values ('Inactive','food','low')"));
    assert.equal(await count('gan_volunteer_hours'),0);
  });
  const inv=await as('authenticated','parent',async()=>{
    await denied(()=>db.query("update gan_profiles set role='admin'"));
    await denied(()=>db.query("insert into gan_inventory_reports(product,category,status) values ('False','food','ok')"));
    await denied(()=>db.query("insert into gan_inventory_reports(reported_by,product,category,status) values ($1,'Spoof','food','low')",[ids.admin]));
    return row("insert into gan_inventory_reports(product,category,status) values ('Synthetic apples','food','low') returning id,reported_by");
  });
  assert.equal(inv.reported_by,ids.parent);
  await as('authenticated','parent2',async()=>{ assert.equal(await count('gan_inventory_reports'),0); });
  await as('authenticated','procurement_lead',async()=>{
    assert.equal(await count('gan_inventory_reports'),1);
    assert.equal((await row("update gan_inventory_reports set status='ordered' where id=$1 returning status",[inv.id])).status,'ordered');
  });
  await as('authenticated','parent',async()=>{
    assert.equal((await row('select status from gan_inventory_reports')).status,'ordered');
    assert.equal((await db.query("update gan_inventory_reports set status='ok' returning status")).rows.length,0);
    await row("insert into gan_maintenance_reports(title,severity) values ('Synthetic shelf','low') returning id");
  });
  await as('authenticated','staff',async()=>{
    assert.equal(await count('gan_maintenance_reports'),1);
    assert.equal((await row("update gan_maintenance_reports set status='resolved' returning status")).status,'resolved');
    assert.equal(await count('gan_inventory_reports'),0);
  });

  const order=await as('authenticated','procurement_lead',async()=>{
    const order=await row("insert into gan_orders(week_start) values ('2026-12-20') returning id");
    await denied(()=>db.query("select gan_complete_order_step($1,'submitted')",[order.id]),'23514');
    const line=await row("select gan_save_order_line($1,null,$2,'ignored','kg',3) as id",[order.id,inv.id]);
    const secondLine=await row("select gan_save_order_line($1,null,null,'Synthetic oats','bags',2) as id",[order.id]);
    const thirdLine=await row("select gan_save_order_line($1,null,null,'Synthetic dates','boxes',3) as id",[order.id]);
    assert.equal((await row('select product from gan_order_lines where id=$1',[line.id])).product,'Synthetic apples');
    return {id:order.id,line:line.id,secondLine:secondLine.id,thirdLine:thirdLine.id};
  });
  await as('authenticated','treasurer',async()=>{
    assert.equal(await count('gan_orders'),1);
    await denied(()=>db.query("select gan_complete_order_step($1,'submitted')",[order.id]));
  });
  await as('authenticated','admin',async()=>{
    await row("select gan_save_order_line($1,$2,null,'Synthetic apples','kg',4)",[order.id,order.line]);
    assert.equal((await row('select ordered_quantity from gan_order_lines where id=$1',[order.line])).ordered_quantity,'4.000');
    await row("select gan_complete_order_step($1,'submitted')",[order.id]);
    await denied(()=>db.query("select gan_complete_order_step($1,'received')",[order.id]),'23514');
    await denied(()=>db.query("select gan_delete_order_line($1,$2)",[order.id,order.line]),'23514');
    await denied(()=>db.query("select gan_receive_order_line($1,$2,'incorrect',1,'')",[order.id,order.thirdLine]),'23514');
    await row("select gan_receive_order_line($1,$2,'partial',2,'Follow up')",[order.id,order.line]);
    await row("select gan_receive_order_line($1,$2,'missing',0,'None arrived')",[order.id,order.secondLine]);
    await row("select gan_receive_order_line($1,$2,'incorrect',1,'Different item')",[order.id,order.thirdLine]);
    await row("select gan_complete_order_step($1,'received')",[order.id]);
  });
  assert.equal((await row('select status from gan_orders')).status,'received');

  const linkedVolunteer=await row("insert into gan_volunteers(account_id,display_name) values ($1,'Linked synthetic volunteer') returning id",[ids.parent]);
  await as('authenticated','volunteer_coord',async()=>{
    const guestVolunteer=await row("insert into gan_volunteers(display_name,roster_label) values ('Guest synthetic volunteer','Kitchen') returning id,account_id");
    assert.equal(guestVolunteer.account_id,null);
    await row("insert into gan_volunteer_hours(volunteer_id,activity_date,minutes,description) values ($1,'2026-09-05',70,'Account-free volunteer') returning id",[guestVolunteer.id]);
    assert.equal((await row("select * from gan_monthly_volunteer_totals('2026-09-01')")).minutes,70);
    const hours=await row("insert into gan_volunteer_hours(volunteer_id,activity_date,minutes,description) values ($1,'2026-11-30',90,'Synthetic activity') returning id",[linkedVolunteer.id]);
    await row("insert into gan_volunteer_hours(volunteer_id,activity_date,minutes,description) values ($1,'2026-12-01',30,'Synthetic activity two') returning id",[linkedVolunteer.id]);
    await row("update gan_volunteer_hours set minutes=120 where id=$1 returning minutes",[hours.id]);
    await denied(()=>db.query("insert into gan_volunteer_hours(volunteer_id,activity_date,minutes,description) values ($1,current_date+2,50,'Future')",[linkedVolunteer.id]),'23514');
    const totals=(await db.query("select to_char(activity_date,'YYYY-MM') as month, sum(minutes)::integer as minutes from gan_volunteer_hours where activity_date>='2026-11-01' group by 1 order by 1")).rows;
    assert.deepEqual(totals,[{month:'2026-11',minutes:120},{month:'2026-12',minutes:30}]);
    const summary=await row("select * from gan_monthly_volunteer_totals('2026-11-01')");
    assert.deepEqual(summary,{volunteer_id:linkedVolunteer.id,display_name:'Linked synthetic volunteer',roster_label:'',minutes:120});
  });
  await as('authenticated','parent2',async()=>{ assert.equal(await count('gan_volunteer_hours'),0); });
  await as('authenticated','parent',async()=>{
    assert.equal(await count('gan_volunteer_hours'),2);
    await denied(()=>db.query("insert into gan_volunteer_hours(volunteer_id,activity_date,minutes,description) values ($1,current_date,1,'No')",[linkedVolunteer.id]));
  });

  const [future,expired]=[await row("insert into gan_duties(title,starts_at,ends_at) values ('Synthetic future',now()+interval '1 day',now()+interval '2 days') returning id"),await row("insert into gan_duties(title,starts_at,ends_at) values ('Synthetic expired',now()-interval '2 days',now()-interval '1 day') returning id")];
  await as('authenticated','parent',async()=>{
    assert.equal((await row('select gan_claim_duty($1) as claimed',[expired.id])).claimed,false);
    assert.equal((await row('select gan_claim_duty($1) as claimed',[future.id])).claimed,true);
  });
  await as('authenticated','parent2',async()=>{
    assert.equal((await row('select gan_claim_duty($1) as claimed',[future.id])).claimed,false);
    assert.equal(await row('select id from gan_duties where id=$1',[future.id]),undefined);
  });
  const guestSlot=await row("insert into gan_duties(title,starts_at,ends_at) values ('Public synthetic slot',now()+interval '2 days',now()+interval '3 days') returning id");
  const guestSource='a'.repeat(64);
  const inventoryFields={name:'Synthetic Reporter',product:'Synthetic pantry item',category:'food',quantity:'1',status:'low'};
  const requestGuest=(action,fields,key=guestSource)=>row('select gan_guest_submit($1,$2::jsonb,$3) as result',[action,JSON.stringify(fields),key]);
  await as('anon','',async()=>{
    await denied(()=>db.query('select * from gan_guest_open_duties()'));
    await denied(()=>requestGuest('inventory',inventoryFields));
  });
  await as('service_role','',async()=>{
    const open=(await db.query('select * from gan_guest_open_duties()')).rows;
    assert.deepEqual(open.map(x=>x.id),[guestSlot.id]);
    assert.deepEqual(Object.keys(open[0]),['id','title','starts_at','ends_at']);
    assert.equal((await requestGuest('inventory',inventoryFields)).result,'accepted');
    assert.equal((await requestGuest('maintenance',{title:'Synthetic fan',severity:'low'})).result,'accepted');
    assert.equal((await requestGuest('signup',{id:guestSlot.id,name:'Synthetic Parent'})).result,'accepted');
    assert.equal((await requestGuest('signup',{id:guestSlot.id,name:'Another Synthetic Parent'})).result,'unavailable');
    assert.equal((await requestGuest('signup',{id:expired.id,name:'Another Synthetic Parent'})).result,'unavailable');
    assert.equal((await db.query('select * from gan_guest_open_duties()')).rows.length,0);
    for(let i=0;i<3;i++)assert.equal((await requestGuest('inventory',inventoryFields)).result,'accepted');
    assert.equal((await requestGuest('inventory',inventoryFields)).result,'rate_limited');
    assert.equal((await requestGuest('inventory',inventoryFields,'b'.repeat(64))).result,'accepted');
  });
  await as('authenticated','parent2',async()=>{
    assert.equal(await count('gan_inventory_reports'),0);
    assert.equal(await count('gan_maintenance_reports'),0);
    assert.equal(await row('select * from gan_duties where id=$1',[guestSlot.id]),undefined);
    await denied(()=>requestGuest('inventory',inventoryFields));
  });
  await as('authenticated','staff',async()=>{
    assert.equal((await row("select submitted_as from gan_maintenance_reports where title='Synthetic fan'")).submitted_as,'guest');
  });
  await as('authenticated','shift_manager',async()=>{
    const published=await row("select gan_publish_duty('Jerusalem timing',(current_date+7)+time '08:30',(current_date+7)+time '14:00') as id");
    assert.equal((await row("select to_char(starts_at at time zone 'Asia/Jerusalem','HH24:MI') as start from gan_duties where id=$1",[published.id])).start,'08:30');
  });
  console.log('PASS: migration plus RLS identity isolation, reported and updated data, draft/receiving lifecycle, volunteer corrections/month totals, duty claim guards, and no-account guest submission isolation and rate limits in isolated Postgres.');
} finally { await db.close(); }
