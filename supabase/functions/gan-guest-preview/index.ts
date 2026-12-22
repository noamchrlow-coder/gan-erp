import {makeGuestHandler} from './handler.mjs';
import {parseGuestSubmission} from '../../../lib/domain/guestSubmission.ts';

// Supabase provides these for its own project. Neither is sent to Vercel.
const origin=Deno.env.get('SUPABASE_URL');
const admin=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
Deno.serve(makeGuestHandler({
  callerSecret:Deno.env.get('GAN_GUEST_PREVIEW_CALLER_SECRET'),
  parseGuestSubmission,
  async rpc(name:string,args:object) {
    if(!origin || !admin || !['gan_guest_open_duties','gan_guest_submit'].includes(name)) throw new Error('Unavailable');
    const response=await fetch(`${origin}/rest/v1/rpc/${name}`,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
      headers:{'content-type':'application/json',apikey:admin,authorization:`Bearer ${admin}`},
      body:JSON.stringify(args),
    });
    if(!response.ok) throw new Error('Unavailable');
    return response.json();
  },
}));
