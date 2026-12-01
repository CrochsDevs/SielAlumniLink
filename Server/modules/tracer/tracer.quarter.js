// Calendar months in Philippine time, clamping month ends (Aug 31 -> Feb 28).
export function firstTracerDueAt(start) {
  const local = new Date(new Date(start).getTime() + 8 * 60 * 60 * 1000);
  if (!Number.isFinite(+local)) throw new Error('Employment Tracer start date is unavailable');
  const day = local.getUTCDate();
  local.setUTCDate(1);
  local.setUTCMonth(local.getUTCMonth() + 6);
  const lastDay = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 0)).getUTCDate();
  local.setUTCDate(Math.min(day, lastDay));
  return new Date(+local - 8 * 60 * 60 * 1000);
}

export function tracerQuarterStatus(response, now = new Date(), account) {
  const local = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const year = local.getUTCFullYear();
  const quarter = Math.floor(local.getUTCMonth() / 3) + 1;
  const start = Date.UTC(year, (quarter - 1) * 3, 1) - 8 * 60 * 60 * 1000;
  const end = Date.UTC(year, quarter * 3, 1) - 8 * 60 * 60 * 1000;
  const saved = new Date(response?.updatedAt || response?.respondedAt || 0).getTime();
  const firstDue = account ? firstTracerDueAt(account.passwordSetupAt || account.tracerGraceStartedAt) : null;
  const inGracePeriod = firstDue && now < firstDue;
  return {
    quarter: `${year} Q${quarter}`,
    updateRequired: !inGracePeriod && !(saved >= Math.max(start, firstDue ? +firstDue : start) && saved < end && saved <= now.getTime()),
    nextUpdateAt: (inGracePeriod ? firstDue : new Date(end)).toISOString(),
    ...(firstDue ? { firstRequiredAt: firstDue.toISOString() } : {}),
  };
}
