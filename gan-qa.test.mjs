import assert from 'node:assert/strict';
import test from 'node:test';
import { loadDemoReports, saveDemoReports } from './lib/domain/demoReportStorage.ts';
import { confirmDutyClaim } from './lib/domain/dutyClaim.ts';
import { hasDatedDutyEnded } from './lib/domain/dutySignupWindow.ts';
import { defaultTabForRole } from './lib/domain/workspaceTabs.ts';

test('each demo role is routed to a tab it is allowed to view', () => {
  for (const role of ['procurement_lead', 'treasurer']) assert.equal(defaultTabForRole(role), 'kitchen');
  for (const role of ['admin', 'shift_manager', 'volunteer_coord', 'staff', 'parent']) {
    assert.equal(defaultTabForRole(role), 'shifts');
  }
});

test('expiry uses Jerusalem time in winter and summer and includes the minute the duty ends', () => {
  assert.equal(hasDatedDutyEnded('2026-12-20', '16:00', new Date('2026-12-20T13:59:59Z')), false);
  assert.equal(hasDatedDutyEnded('2026-12-20', '16:00', new Date('2026-12-20T14:00:00Z')), true);
  assert.equal(hasDatedDutyEnded('2026-12-20', '16:00', new Date('2026-12-21T11:30:00Z')), true);
  assert.equal(hasDatedDutyEnded('2026-07-10', '12:30', new Date('2026-07-10T09:30:00Z')), true);
  assert.equal(hasDatedDutyEnded('2026-07-10', '', new Date('2026-07-10T09:00:00Z')), true);
  assert.equal(hasDatedDutyEnded('2026-07-11', '12:30', new Date('2026-07-10T09:30:00Z')), false);
});

function modelConditionalWrites(initialStatus) {
  let stored = initialStatus;
  return {
    updateIfOpen: async () => {
      if (stored !== 'open') return false;
      stored = 'assigned';
      return true;
    },
    insertIfMissing: async () => {
      if (stored !== undefined) return false;
      stored = 'assigned';
      return true;
    },
  };
}

test('two claims of one open or not-yet-created duty receive only one acknowledgement in the write model', async () => {
  for (const state of ['open', undefined]) {
    const writes = modelConditionalWrites(state);
    assert.deepEqual((await Promise.all([confirmDutyClaim(writes), confirmDutyClaim(writes)])).sort(), ['claimed', 'unavailable']);
  }
});

test('an unacknowledged or failed signup never reports success', async () => {
  assert.equal(await confirmDutyClaim(modelConditionalWrites('assigned')), 'unavailable');
  assert.equal(await confirmDutyClaim({
    updateIfOpen: async () => { throw new Error('Policy rejected write'); },
    insertIfMissing: async () => { assert.fail('must not retry a failed write'); },
  }), 'unconfirmed');
});

test('demo storage preserves other saved rows and need not share data across browsers', () => {
  let stored = JSON.stringify([{ id: 'saved' }]);
  const browserA = { getItem: () => stored, setItem: (_key, value) => { stored = value; } };
  const browserB = { getItem: () => null };
  const result = saveDemoReports(browserA, 'demo', (previous) => [{ id: 'new' }, ...previous]);
  assert.deepEqual(result.map((row) => row.id), ['new', 'saved']);
  assert.deepEqual(loadDemoReports(browserA, 'demo'), result);
  assert.deepEqual(loadDemoReports(browserB, 'demo'), []);
});

test('corrupted or unwritable demo storage cannot be acknowledged', () => {
  assert.throws(() => saveDemoReports({ getItem: () => '{}', setItem: () => assert.fail('must not overwrite') }, 'demo', (previous) => previous), /Expected a report list/);
  assert.throws(() => saveDemoReports({ getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); } }, 'demo', () => [{ id: 'not stored' }]), /QuotaExceeded/);
});
