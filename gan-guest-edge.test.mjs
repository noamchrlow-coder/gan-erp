import assert from 'node:assert/strict';
import test from 'node:test';
import {makeGuestHandler} from './supabase/functions/gan-guest-preview/handler.mjs';
import {parseGuestSubmission} from './lib/domain/guestSubmission.ts';
import {sharedBackendConfig} from './app/shared/backend.ts';

const callerSecret='C'.repeat(48); // fixed test fixture, never deployed
const src='a'.repeat(64);
function harness() {
  const calls=[];
  const handler=makeGuestHandler({callerSecret,parseGuestSubmission,async rpc(name,args) {
    calls.push({name,args});
    return name==='gan_guest_open_duties'?[{id:'1',title:'QA',starts_at:'1',ends_at:'2',assigned_name:'private'}]:'accepted';
  }});
  const send=(data,key=callerSecret,method='POST')=>handler(new Request('https://test.invalid/function',{
    method,headers:{authorization:`Bearer ${key}`,'content-type':'application/json'},body:method==='POST'?JSON.stringify(data):undefined,
  }));
  return {calls,send};
}

test('the Edge service runs only two fixed operations and only for its caller',async()=>{
  const {calls,send}=harness();
  assert.equal((await send({op:'open'},'bad')).status,401);
  assert.equal((await send({op:'open'},'C'.repeat(47)+'x')).status,401);
  assert.equal((await send({op:'open'},callerSecret,'GET')).status,405);
  for(const data of [{op:'other'},{op:'open',rpc:'other'},{op:'submit',sourceKey:src,submission:{action:'other',fields:{}}},{op:'submit',sourceKey:'bad',submission:{}},{op:'submit',sourceKey:src,submission:{action:'maintenance',fields:{title:'a'.repeat(4700),severity:'medium'}}}])assert.equal((await send(data)).status,400);
  assert.deepEqual(calls,[]);
  assert.deepEqual(await (await send({op:'open'})).json(),[{id:'1',title:'QA',starts_at:'1',ends_at:'2'}]);
  const submission={action:'maintenance',fields:{title:'QA dummy',severity:'medium'}};
  assert.equal(await (await send({op:'submit',sourceKey:src,submission})).json(),'accepted');
  assert.deepEqual(calls,[{name:'gan_guest_open_duties',args:{}},{name:'gan_guest_submit',args:{p_action:'maintenance',p_fields:parseGuestSubmission(submission).fields,p_source_key:src}}]);
});

test('only the exact branch and explicit mode can opt the legacy endpoint in, and never with a broad key',()=>{
  const prev={...process.env};
  try {
    Object.assign(process.env,{
      VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'fix/gan-qa-persistence',GAN_SHARED_WORKSPACE:'legacy-preview',
      NEXT_PUBLIC_SUPABASE_URL:'https://qgtlpfgwbcriqiahwijk.supabase.co',NEXT_PUBLIC_GAN_STAGING_SUPABASE_URL:'https://qgtlpfgwbcriqiahwijk.supabase.co',
      NEXT_PUBLIC_GAN_STAGING_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_dummy',GAN_STAGING_GUEST_SUPABASE_SECRET_KEY:'sb_secret_dummy',
      GAN_STAGING_PUBLIC_ORIGIN:'https://gan-erp-git-fix-gan-qa-persistence-noamc.vercel.app',GAN_STAGING_GUEST_RATE_SECRET:'D'.repeat(48),
      GAN_STAGING_GUEST_CALLER_SECRET:callerSecret,
    });
    assert.equal(sharedBackendConfig()?.guest?.kind,'edge');
    assert.equal('guestServerKey' in sharedBackendConfig().guest,false);
    delete process.env.GAN_STAGING_GUEST_CALLER_SECRET;
    assert.equal(sharedBackendConfig()?.guest,null);
    process.env.VERCEL_ENV='production'; assert.equal(sharedBackendConfig(),null);
    process.env.VERCEL_ENV='preview'; process.env.VERCEL_GIT_COMMIT_REF='unreviewed'; assert.equal(sharedBackendConfig(),null);
    process.env.VERCEL_GIT_COMMIT_REF='fix/gan-qa-persistence'; process.env.GAN_SHARED_WORKSPACE='staging'; assert.equal(sharedBackendConfig(),null);
    delete process.env.NEXT_PUBLIC_SUPABASE_URL; assert.equal(sharedBackendConfig(),null);
    process.env.NEXT_PUBLIC_GAN_STAGING_SUPABASE_URL='https://qa-example.supabase.co'; process.env.GAN_STAGING_GUEST_CALLER_SECRET=callerSecret;
    assert.equal(sharedBackendConfig()?.guest?.kind,'edge');
    process.env.GAN_STAGING_PUBLIC_ORIGIN='https://wrong.example'; assert.equal(sharedBackendConfig()?.guest?.kind,'direct');
  } finally {
    for(const k of Object.keys(process.env))if(!(k in prev))delete process.env[k];
    Object.assign(process.env,prev);
  }
});

test('production requires main, the real Supabase project, the public host, and the narrow Edge credential',()=>{
  const prev={...process.env};
  try {
    const required={
      VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main',GAN_SHARED_WORKSPACE:'legacy-production',
      NEXT_PUBLIC_GAN_STAGING_SUPABASE_URL:'https://qgtlpfgwbcriqiahwijk.supabase.co',NEXT_PUBLIC_GAN_STAGING_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',
      GAN_STAGING_PUBLIC_ORIGIN:'https://gan-erp.vercel.app',GAN_STAGING_GUEST_RATE_SECRET:'D'.repeat(48),GAN_STAGING_GUEST_CALLER_SECRET:callerSecret,
    };
    Object.assign(process.env,required);
    assert.equal(sharedBackendConfig()?.production,true);
    assert.equal(sharedBackendConfig()?.guest?.kind,'edge');
    process.env.GAN_STAGING_GUEST_SUPABASE_SECRET_KEY='sb_secret_must_never_fallback';
    for(const [name,value] of Object.entries({
      VERCEL_GIT_COMMIT_REF:'fix/gan-qa-persistence',GAN_SHARED_WORKSPACE:'legacy-preview',NEXT_PUBLIC_GAN_STAGING_SUPABASE_URL:'https://qa-example.supabase.co',
      GAN_STAGING_PUBLIC_ORIGIN:'https://gan-erp-git-fix-gan-qa-persistence-noamc.vercel.app',GAN_STAGING_GUEST_RATE_SECRET:'',GAN_STAGING_GUEST_CALLER_SECRET:'',
    })) {
      Object.assign(process.env,required,{[name]:value});
      assert.equal(sharedBackendConfig(),null,`${name} should fail closed`);
    }
    Object.assign(process.env,required,{VERCEL_ENV:'preview'});
    assert.equal(sharedBackendConfig(),null);
  } finally {
    for(const k of Object.keys(process.env))if(!(k in prev))delete process.env[k];
    Object.assign(process.env,prev);
  }
});
