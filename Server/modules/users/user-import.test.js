import test from 'node:test';
import assert from 'node:assert/strict';
import { createUserImport } from './user-import.js';
import { invitationProfile } from './user-invitations.js';

const row = { first_name: 'Ana', last_name: 'Cruz', email: 'ana@example.test',
  source_user_type: 'alumni', address: 'Manila', birthday: '2000-01-01' };

test('registration preserves imported ID, sex and program in the profile', () => {
  const profile = invitationProfile({ ...row, student_number: '00123', sex: 'Female', program: 'BSIT' });
  assert.equal(profile.studentId, '00123');
  assert.equal(profile.sex, 'Female');
  assert.equal(profile.program, 'BSIT');
});

test('imports valid rows without invitations and skips duplicate emails', async () => {
  const calls = [];
  const actor = { _id: 'admin' };
  const run = createUserImport(async (body, user) => {
    calls.push({ body, user }); return { email: body.email };
  });
  const results = await run([row, { ...row, email: ' ANA@example.test ' }], actor);
  assert.deepEqual(results.map(result => result.status), ['created', 'skipped']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.sendInvitation, false);
  assert.equal(calls[0].user, actor);
});

test('validates required fields and roles before registration', async () => {
  const run = createUserImport(() => assert.fail('invalid rows cannot register'));
  const results = await run([null, { ...row, birthday: '2000-02-30' }, { ...row, source_user_type: 'admin' }], {});
  assert.ok(results.every(result => result.status === 'failed'));
});

test('existing accounts are skipped and unexpected errors do not expose internals or stop remaining rows', async () => {
  let count = 0;
  const run = createUserImport(async body => {
    count++;
    if (count === 1) throw Object.assign(new Error('Email exists'), { status: 409 });
    if (count === 2) throw new Error('Private database details');
    return { email: body.email };
  });
  const results = await run([row, { ...row, email: 'two@example.test' }, { ...row, email: 'three@example.test' }], {});
  assert.deepEqual(results.map(result => result.status), ['skipped', 'failed', 'created']);
  assert.ok(!JSON.stringify(results).includes('Private database'));
});

test('rejects empty and oversized requests', async () => {
  const run = createUserImport(() => assert.fail('must not register'));
  for (const rows of [undefined, [], Array(21).fill(row)])
    await assert.rejects(run(rows, {}), { status: 400 });
});
