export const responseAnchor = (response, index) => `survey-answer-${response._id || response.authId || index}`;

export function recipientStatus(row) {
  if (row?.submittedAt || row?.status === 'submitted') return 'submitted';
  if (row?.sentAt || ['sent', 'skipped'].includes(row?.status)) return 'sent';
  if (['failed', 'error', 'sending'].includes(row?.status)) return row.status;
  return 'new';
}

export function invitationTotals(invitations) {
  const sent = new Set();
  const submitted = new Set();
  invitations.forEach((row, index) => {
    const key = row.authId ? `account-${row.authId}` : `invitation-${index}`;
    const status = recipientStatus(row);
    if (row.sentAt || row.delivery === 'sent' || status === 'sent') sent.add(key);
    if (status === 'submitted') submitted.add(key);
  });
  return { sent: sent.size, submitted: submitted.size };
}

export function canInviteRecipient(row, resend = false) {
  // Unknown outcomes must be refreshed before a retry, not treated as unsent.
  if (['sending', 'error'].includes(row?.status)) return false;
  const status = recipientStatus(row);
  return resend || !['sent', 'submitted'].includes(status);
}

export function recipientStatusLabel(row) {
  return { new: 'Not sent', sent: 'Link sent · No response', submitted: 'Responded',
    failed: 'Delivery failed', error: 'Refresh to check', sending: 'Sending' }[recipientStatus(row)];
}
