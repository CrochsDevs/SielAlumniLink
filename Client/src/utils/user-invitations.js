export function invitationState(member, now = Date.now()) {
  const status = member.invitationStatus;
  if (status === 'accepted') return member.invitationExpiresAt && new Date(member.invitationExpiresAt).getTime() <= now ? 'expired' : 'accepted';
  return status || 'unavailable';
}

export const canInvite = member => Boolean(member.authId && member.invitationStatus && member.invitationStatus !== 'completed');

// Reuse the guarded single-user endpoint and respect its shared email limits.
export async function sendInvitationQueue(members, { send, wait, stopped, onProgress }) {
  const results = [];
  for (const member of members) {
    if (stopped()) break;
    let stopAfter = false;
    let result;
    try {
      let response;
      try { response = await send(member); }
      catch (error) {
        if (error.response?.status !== 429 || error.response?.data?.code === 'DAILY_INVITATION_LIMIT') throw error;
        const seconds = Math.min(120, Math.max(1, Number(error.response.headers?.['retry-after']) || 60));
        onProgress({ processed: results.length, total: members.length, waiting: seconds });
        await wait(seconds * 1000);
        if (stopped()) break;
        response = await send(member);
      }
      const sent = response.data.data.invitationDelivery === 'accepted';
      result = { authId: member.authId, email: member.email, sent,
        reason: sent ? '' : response.data.message || 'Email delivery failed. You can retry this user.' };
    } catch (error) {
      const status = error.response?.status;
      stopAfter = !status || [401, 403, 429, 503].includes(status);
      result = { authId: member.authId, email: member.email, sent: false,
        reason: error.response?.data?.message || 'Delivery unconfirmed. Check the user status before retrying.' };
    }
    results.push(result);
    onProgress({ processed: results.length, total: members.length, waiting: 0 });
    if (stopAfter) break;
    if (results.length < members.length) await wait(2200);
  }
  return results;
}
