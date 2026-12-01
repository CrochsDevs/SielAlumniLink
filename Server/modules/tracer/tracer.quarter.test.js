import assert from 'node:assert/strict';
import test from 'node:test';
import { firstTracerDueAt, tracerQuarterStatus } from './tracer.quarter.js';

test('first required update is six calendar months after password setup, including quarter changes', () => {
  const account = { passwordSetupAt: '2026-11-27T04:00:00Z' };
  const due = new Date('2027-05-27T04:00:00Z');
  for (const now of ['2026-11-27T04:00:00Z', '2026-12-31T16:00:00Z', '2027-05-27T03:59:59.999Z']) {
    const result = tracerQuarterStatus(null, new Date(now), account);
    assert.equal(result.updateRequired, false);
    assert.equal(result.nextUpdateAt, due.toISOString());
  }
  assert.equal(tracerQuarterStatus(null, due, account).updateRequired, true);
  assert.equal(tracerQuarterStatus({ updatedAt: '2027-05-01T00:00:00Z' }, due, account).updateRequired, true);
  assert.equal(tracerQuarterStatus({ updatedAt: due }, due, account).updateRequired, false);
});

test('six months clamp month ends in Philippine time and support a stable legacy grace start', () => {
  assert.equal(firstTracerDueAt('2026-08-31T02:30:00Z').toISOString(), '2027-02-28T02:30:00.000Z');
  assert.equal(firstTracerDueAt('2027-08-30T16:00:00Z').toISOString(), '2028-02-28T16:00:00.000Z');
  const account = { tracerGraceStartedAt: '2026-11-27T04:00:00Z' };
  assert.equal(tracerQuarterStatus(null, new Date('2027-01-01'), account).updateRequired, false);
  assert.equal(tracerQuarterStatus(null, new Date('2027-06-01'), account).updateRequired, true);
  assert.throws(() => firstTracerDueAt('invalid'));
});

test('quarterly updates follow Philippine calendar boundaries', () => {
  const before = new Date('2026-03-31T15:59:59Z');
  const after = new Date('2026-03-31T16:00:00Z');
  const response = { updatedAt: '2026-01-01T00:00:00Z' };
  assert.equal(tracerQuarterStatus(response, before).updateRequired, false);
  assert.equal(tracerQuarterStatus(response, after).updateRequired, true);
  assert.equal(tracerQuarterStatus(response, after).quarter, '2026 Q2');
  assert.equal(tracerQuarterStatus({ updatedAt: after }, after).updateRequired, false);
  assert.equal(tracerQuarterStatus(null, after).updateRequired, true);
});

test('year rollover, legacy timestamps and invalid timestamps', () => {
  const now = new Date('2026-12-31T16:00:00Z');
  assert.equal(tracerQuarterStatus(null, now).quarter, '2027 Q1');
  assert.equal(tracerQuarterStatus({ respondedAt: now }, now).updateRequired, false);
  for (const updatedAt of ['invalid', '2026-12-31T15:59:59Z', '2027-02-01T00:00:00Z'])
    assert.equal(tracerQuarterStatus({ updatedAt }, now).updateRequired, true);
  assert.equal(tracerQuarterStatus(null, now).nextUpdateAt, '2027-03-31T16:00:00.000Z');
});
