import test from 'node:test';
import assert from 'node:assert/strict';
import { createDailyInvitationLimit } from './invitation-daily-limit.js';

function fixture() {
  const records = new Map();
  const collection = {
    async updateOne({ _id }, update) {
      if (!records.has(_id) && update.$setOnInsert) records.set(_id, { ...update.$setOnInsert });
      if (update.$inc && records.has(_id)) records.get(_id).count += update.$inc.count;
    },
    async findOneAndUpdate({ _id, count }, update) {
      const record = records.get(_id);
      if (!record || record.count >= count.$lt) return null;
      record.count += update.$inc.count;
      return { ...record };
    },
  };
  return { db: { collection: () => collection }, records };
}

test('concurrent senders share a persistent hard cap of 200 per administrator', async () => {
  const { db, records } = fixture();
  const now = () => new Date('2026-11-29T01:00:00Z');
  const first = createDailyInvitationLimit(db, now), second = createDailyInvitationLimit(db, now);
  const results = await Promise.allSettled(Array.from({ length: 250 }, (_, index) => (index % 2 ? first : second)({ _id: 'admin-a' })));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 200);
  const denied = results.filter(result => result.status === 'rejected');
  assert.equal(denied.length, 50);
  assert.equal(denied[0].reason.code, 'DAILY_INVITATION_LIMIT');
  assert.equal(denied[0].reason.retryAfter, 15 * 3600);
  assert.equal([...records.values()][0].count, 200);
  await createDailyInvitationLimit(db, now)({ _id: 'admin-b' });
});

test('daily quota resets at midnight in Manila, even before TTL cleanup', async () => {
  const { db } = fixture();
  let at = new Date('2026-11-29T15:59:59Z');
  const reserve = createDailyInvitationLimit(db, () => at);
  for (let count = 0; count < 200; count++) await reserve({ _id: 'admin' });
  await assert.rejects(reserve({ _id: 'admin' }), { code: 'DAILY_INVITATION_LIMIT', retryAfter: 1 });
  at = new Date('2026-11-29T16:00:00Z');
  await reserve({ _id: 'admin' });
});

test('a rejected per-recipient claim releases its reservation only once', async () => {
  const { db, records } = fixture();
  const reserve = createDailyInvitationLimit(db);
  const release = await reserve({ _id: 'admin' });
  await release(); await release();
  assert.equal([...records.values()][0].count, 0);
});
