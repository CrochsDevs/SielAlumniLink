import { invitationProfile } from './user-invitations.js';

// Keep each request small enough for the API's default JSON body limit.
export const IMPORT_BATCH_SIZE = 20;

export function createUserImport(register) {
  return async (rows, actor) => {
    if (!Array.isArray(rows) || !rows.length || rows.length > IMPORT_BATCH_SIZE)
      throw Object.assign(new Error('Provide between 1 and 20 user rows per request.'), { status: 400 });
    const results = [];
    const seen = new Set();
    for (const [index, row] of rows.entries()) {
      try {
        const profile = invitationProfile(row);
        if (seen.has(profile.email)) {
          results.push({ index, email: profile.email, status: 'skipped', reason: 'Duplicate email in this batch.' });
          continue;
        }
        seen.add(profile.email);
        const user = await register({ ...row, sendInvitation: false }, actor);
        results.push({ index, email: user.email, status: 'created' });
      } catch (error) {
        results.push({ index, email: typeof row?.email === 'string' ? row.email : '',
          status: error.status === 409 ? 'skipped' : 'failed',
          reason: error.status && error.status < 500 ? error.message : 'Unable to save this user. Please retry.' });
      }
    }
    return results;
  };
}
