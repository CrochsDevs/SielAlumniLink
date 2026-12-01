import { createHash } from 'node:crypto';

export const DAILY_INVITATION_LIMIT = 200;
const DAY = 86400000;
const MANILA_OFFSET = 8 * 60 * 60 * 1000;

export function createDailyInvitationLimit(db, now = () => new Date()) {
  const counters = db.collection('auth_rate_limits');
  return async actor => {
    if (!actor?._id) throw Object.assign(new Error('Administrator login required.'), { status: 401 });
    const time = +now();
    const day = Math.floor((time + MANILA_OFFSET) / DAY);
    const resetAt = new Date((day + 1) * DAY - MANILA_OFFSET);
    const _id = createHash('sha256').update(`daily-user-invitation:${String(actor._id)}:${day}`).digest('hex');
    try {
      await counters.updateOne({ _id }, { $setOnInsert: { count: 0, expiresAt: resetAt } }, { upsert: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    // Conditional increment is shared by all processes and tabs. Never exceed 200.
    const claimed = await counters.findOneAndUpdate({ _id, count: { $lt: DAILY_INVITATION_LIMIT } },
      { $inc: { count: 1 } }, { returnDocument: 'after' });
    if (!claimed) throw Object.assign(new Error('Daily limit reached: 200 invitations per administrator. Try again after midnight (Philippine time).'), {
      status: 429, code: 'DAILY_INVITATION_LIMIT', retryAfter: Math.max(1, Math.ceil((+resetAt - time) / 1000)), resetAt,
    });
    let released = false;
    return async () => {
      if (released) return;
      released = true;
      await counters.updateOne({ _id }, { $inc: { count: -1 } });
    };
  };
}
