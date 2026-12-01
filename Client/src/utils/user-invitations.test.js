import test from 'node:test';
import assert from 'node:assert/strict';
import { canInvite, invitationState, sendInvitationQueue } from './user-invitations.js';

const members = [1, 2, 3].map(id => ({ authId: String(id), email: `${id}@example.test`, invitationStatus: 'not_sent' }));
const accepted = { data: { data: { invitationDelivery: 'accepted' } } };

test('filters expired invitations separately and prevents selection of completed or unsupported accounts', () => {
  assert.equal(invitationState({ invitationStatus: 'accepted', invitationExpiresAt: '2020-01-01T00:00:00Z' }, Date.parse('2026-01-01')), 'expired');
  assert.equal(invitationState({ invitationStatus: 'completed' }), 'completed');
  assert.equal(invitationState({}), 'unavailable');
  assert.equal(canInvite(members[0]), true);
  assert.equal(canInvite({ ...members[0], invitationStatus: 'completed' }), false);
  assert.equal(canInvite({ authId: '1' }), false);
});

test('bulk sending records delivery failures, keeps processing and spaces requests', async () => {
  const waits = [];
  const calls = [];
  const results = await sendInvitationQueue(members, {
    send: async member => { calls.push(member.authId); return member.authId === '2' ? { data: { data: { invitationDelivery: 'failed' }, message: 'Provider rejected delivery' } } : accepted; },
    wait: async ms => waits.push(ms), stopped: () => false, onProgress: () => {},
  });
  assert.deepEqual(calls, ['1', '2', '3']);
  assert.deepEqual(results.map(result => result.sent), [true, false, true]);
  assert.match(results[1].reason, /Provider rejected/);
  assert.deepEqual(waits, [2200, 2200]);
});

test('rate limiting waits for Retry-After and retries the same user', async () => {
  let calls = 0;
  const waits = [];
  const results = await sendInvitationQueue(members.slice(0, 1), {
    send: async () => {
      if (++calls === 1) throw { response: { status: 429, headers: { 'retry-after': '15' } } };
      return accepted;
    }, wait: async ms => waits.push(ms), stopped: () => false, onProgress: () => {},
  });
  assert.equal(calls, 2);
  assert.deepEqual(waits, [15000]);
  assert.equal(results[0].sent, true);
});

test('stopping a batch leaves remaining users unsent', async () => {
  let stop = false;
  const results = await sendInvitationQueue(members, {
    send: async () => accepted, wait: async () => { stop = true; }, stopped: () => stop, onProgress: () => {},
  });
  assert.equal(results.length, 1);
});

test('daily quota exhaustion stops immediately without automatic retry', async () => {
  let calls = 0;
  const results = await sendInvitationQueue(members, {
    send: async () => { calls++; throw { response: { status: 429, data: { code: 'DAILY_INVITATION_LIMIT', message: 'Daily limit reached' } } }; },
    wait: async () => assert.fail('must not wait and retry a daily limit'), stopped: () => false, onProgress: () => {},
  });
  assert.equal(calls, 1);
  assert.equal(results.length, 1);
  assert.equal(results[0].reason, 'Daily limit reached');
});

test('network uncertainty and authorization errors stop the queue without retrying', async () => {
  for (const error of [new Error('Network failure'), { response: { status: 403, data: { message: 'Forbidden' } } }]) {
    let calls = 0;
    const results = await sendInvitationQueue(members, {
      send: async () => { calls++; throw error; }, wait: async () => {}, stopped: () => false, onProgress: () => {},
    });
    assert.equal(calls, 1);
    assert.equal(results.length, 1);
    assert.equal(results[0].sent, false);
  }
});
