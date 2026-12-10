import { employmentOrganizationName } from './employment-organization.js';

export const isWorking = status => status === 'Employed' || status === 'Self-employed';
const roleName = value => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
const timestamp = value => value ? new Date(value).getTime() || 0 : 0;
const month = value => {
  const date = new Date(value || '');
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 7) : '';
};

export function matchesEmploymentRole(job, company, position) {
  return Boolean(company && position) &&
    roleName(employmentOrganizationName(job.company)) === roleName(employmentOrganizationName(company)) &&
    roleName(job.position || job.role) === roleName(position);
}

export function employmentHistoryEntries({ employmentStatus, employmentUpdates = [], employmentHistory = [] }, submissions = []) {
  const tracerRows = submissions.filter(Boolean).map(row => ({ ...row, source: 'tracer' }));
  const tracerIds = new Set(tracerRows.map(row => row.tracerEntryId).filter(Boolean));
  const updates = employmentUpdates.filter(row => row && !tracerIds.has(row._id))
    .map(row => ({ ...row, source: 'employment' }));
  const answers = [...updates.reverse(), ...tracerRows.reverse()].sort((a, b) => timestamp(b.savedAt) - timestamp(a.savedAt));
  const linked = new Set();
  const history = [...answers];
  const roles = employmentHistory.filter(Boolean).reverse().sort((a, b) =>
    Number(Boolean(b.current)) - Number(Boolean(a.current)) || month(b.startDate).localeCompare(month(a.startDate)));
  for (const role of roles) {
    const status = role.current && isWorking(employmentStatus) ? employmentStatus : role.employmentStatus;
    const start = month(role.startDate);
    const match = answers.findIndex((row, index) => !linked.has(index) && isWorking(row.employmentStatus) &&
      (!status || status === row.employmentStatus) &&
      ((role._id && String(role._id) === row.tracerEntryId) ||
        (start && start === month(row.startDate) && matchesEmploymentRole(role, row.company, row.position))));
    if (match >= 0) {
      linked.add(match);
      const answer = answers[match];
      history[match] = {
        ...answer, current: role.current, endDate: role.endDate,
        industry: answer.industry || role.industry,
        location: answer.location || (answer.address ? '' : role.location),
        address: answer.address || (!answer.location ? role.address : undefined),
      };
    } else {
      history.push({ ...role, employmentStatus: isWorking(status) ? status : '', source: 'role' });
    }
  }
  return history;
}
