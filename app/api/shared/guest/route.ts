import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';
import {createClient} from '@supabase/supabase-js';
import {sharedBackendConfig} from '@/app/shared/backend';
import {parseGuestSubmission} from '@/lib/domain/guestSubmission';

const maxBody=4096;
function respond(data:unknown,status=200) {return Response.json(data,{status,headers:{'Cache-Control':'no-store'}});}
function serverClient(url:string,key:string) {return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});}
async function edgeCall(url:string, key:string, body:object) {
  const result=await fetch(`${url}/functions/v1/gan-guest-preview`,{
    method:'POST',headers:{'content-type':'application/json','authorization':`Bearer ${key}`},
    body:JSON.stringify(body),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),
  });
  if(!result.ok)throw new Error('Guest service unavailable');
  return result.json();
}
async function limitedJson(request:Request) {
  if((Number(request.headers.get('content-length'))||0)>maxBody || !request.body)throw new Error('Invalid size');
  const reader=request.body.getReader();
  let size=0; const parts:Uint8Array[]=[];
  try {
    for(;;) {
      const part=await reader.read(); if(part.done) break;
      size+=part.value.length;
      if(size>maxBody) { await reader.cancel(); throw new Error('Invalid size'); }
      parts.push(part.value);
    }
  } finally { reader.releaseLock(); }
  const bytes=new Uint8Array(size); let offset=0;
  for(const part of parts){bytes.set(part,offset);offset+=part.length;}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}

export async function GET(request:Request) {
  const cfg=sharedBackendConfig();
  if(!cfg?.guest || (cfg.production && new URL(request.url).origin!==cfg.guest.publicOrigin)) return respond({error:'not_available'},503);
  try {
    const rows=cfg.guest.kind==='edge' ? await edgeCall(cfg.url,cfg.guest.callerSecret,{op:'open'}) :
      (await serverClient(cfg.url,cfg.guest.guestServerKey).rpc('gan_guest_open_duties')).data;
    if(!Array.isArray(rows)) return respond({error:'not_available'},503);
    return respond({duties:rows.map((row)=>({id:row.id,title:row.title,starts_at:row.starts_at,ends_at:row.ends_at}))});
  } catch {return respond({error:'not_available'},503);}
}

export async function POST(request:Request) {
  const cfg=sharedBackendConfig();
  if(!cfg?.guest || (cfg.production && new URL(request.url).origin!==cfg.guest.publicOrigin)) return respond({error:'not_available'},503);
  if(request.headers.get('origin')!==cfg.guest.publicOrigin || request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json') return respond({error:'invalid_request'},400);
  let data;
  try {data=parseGuestSubmission(await limitedJson(request));} catch {return respond({error:'invalid_request'},400);}
  if(!data) return respond({error:'invalid_request'},400);
  // Vercel's edge overwrites this header. Do not use an arbitrary user-supplied X-Forwarded-For value.
  const ip=cfg.local?'127.0.0.1':request.headers.get('x-vercel-forwarded-for')?.trim();
  if((!cfg.local&&process.env.VERCEL!=='1')||!ip||!isIP(ip)) return respond({error:'not_available'},503);
  const saltDay=new Date().toISOString().slice(0,10);
  const sourceKey=createHmac('sha256',cfg.guest.rateSecret).update(`${saltDay}:${ip}`).digest('hex');
  try {
    const value=cfg.guest.kind==='edge' ? await edgeCall(cfg.url,cfg.guest.callerSecret,{op:'submit',sourceKey,submission:data}) :
      (await serverClient(cfg.url,cfg.guest.guestServerKey).rpc('gan_guest_submit',{p_action:data.action,p_fields:data.fields,p_source_key:sourceKey})).data;
    if(value==='accepted') return respond({accepted:true});
    if(value==='unavailable') return respond({error:'unavailable'},409);
    if(value==='rate_limited') return respond({error:'too_many_requests'},429);
    return respond({error:'not_available'},503);
  } catch {return respond({error:'not_available'},503);}
}
