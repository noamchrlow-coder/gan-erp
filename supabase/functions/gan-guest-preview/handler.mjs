import { timingSafeEqual } from 'node:crypto';

const maxBody=4608;
const encode=new TextEncoder();
const respond=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const error=(status)=>respond({error:'unavailable'},status);

async function readBody(request) {
  if(!request.body || (Number(request.headers.get('content-length'))||0)>maxBody) return null;
  const reader=request.body.getReader();
  try {
    const bytes=new Uint8Array(maxBody);
    let size=0;
    for(;;){
      const part=await reader.read();
      if(part.done) return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)));
      if(size+part.value.length>maxBody) {await reader.cancel();return null;}
      bytes.set(part.value,size);
      size+=part.value.length;
    }
  } catch {return null;} finally {reader.releaseLock();}
}

export function makeGuestHandler({callerSecret,parseGuestSubmission,rpc}) {
  const allowed=typeof callerSecret==='string' && /^[A-Za-z0-9]{40,128}$/.test(callerSecret);
  const expected=encode.encode(`Bearer ${allowed ? callerSecret : ''}`);
  return async (request)=>{
    const supplied=encode.encode(request.headers.get('authorization')??'');
    if(!allowed || supplied.length!==expected.length || !timingSafeEqual(supplied,expected)) return error(401);
    if(request.method!=='POST')return error(405);
    if(request.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase()!=='application/json')return error(400);
    const data=await readBody(request);
    if(!data || typeof data!=='object' || Array.isArray(data))return error(400);
    try {
      if(data.op==='open' && Object.keys(data).length===1){
        const rows=await rpc('gan_guest_open_duties',{});
        if(!Array.isArray(rows))return error(503);
        return respond(rows.map(({id,title,starts_at,ends_at})=>({id,title,starts_at,ends_at})));
      }
      if(data.op!=='submit' || Object.keys(data).length!==3 || typeof data.sourceKey!=='string' || !/^[a-f0-9]{64}$/.test(data.sourceKey))return error(400);
      const submission=parseGuestSubmission(data.submission);
      if(!submission)return error(400);
      const result=await rpc('gan_guest_submit',{p_action:submission.action,p_fields:submission.fields,p_source_key:data.sourceKey});
      return ['accepted','unavailable','rate_limited'].includes(result) ? respond(result) : error(503);
    } catch {return error(503);}
  };
}
