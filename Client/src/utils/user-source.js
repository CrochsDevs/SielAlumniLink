// Older directory responses already identify manually registered accounts by
// their invitation status, even before the source filter field was introduced.
export function userSource(member) {
  if (member.userSource === 'synced' || member.userSource === 'imported') return member.userSource;
  if (member.invitationStatus) return 'imported';
  return 'unknown';
}
