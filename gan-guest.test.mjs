import test from 'node:test';
import assert from 'node:assert/strict';
import {parseGuestSubmission} from './lib/domain/guestSubmission.ts';

test('the guest form accepts only the three scoped submissions',()=>{
  assert.deepEqual(parseGuestSubmission({action:'inventory',fields:{product:' פסטה ',category:'food',status:'low'}}),{action:'inventory',fields:{name:'',product:'פסטה',category:'food',quantity:'',status:'low'}});
  assert.deepEqual(parseGuestSubmission({action:'maintenance',fields:{title:'מדף',severity:'medium'}}),{action:'maintenance',fields:{name:'',title:'מדף',location:'',severity:'medium',notes:''}});
  assert.equal(parseGuestSubmission({action:'signup',fields:{id:'c79595c8-957d-4d72-a7dc-1b104243e95e',name:'  שם דוגמה  '}})?.fields.name,'שם דוגמה');
});

test('guest forms reject unexpected fields, malformed data, excessive sizes and unsafe control characters',()=>{
  const base={product:'פריט',category:'food',status:'out'};
  for(const result of [
    {action:'delete',fields:{}},{action:'inventory',fields:{...base,reporter_role:'admin'}},
    {action:'inventory',fields:{...base,status:'ordered'}},{action:'inventory',fields:{...base,product:'x'.repeat(141)}},
    {action:'maintenance',fields:{title:'a\u0000b',severity:'low'}},{action:'maintenance',fields:{title:'a\u202Eb',severity:'low'}},
    {action:'maintenance',fields:{title:'foo',severity:'high',name:{foo:'bar'}}},
    {action:'signup',fields:{id:'bad',name:'Synthetic Name'}},
    {action:'signup',fields:{id:'c79595c8-957d-4d72-a7dc-1b104243e95e',name:'  '}}
  ])assert.equal(parseGuestSubmission(result),null);
});
