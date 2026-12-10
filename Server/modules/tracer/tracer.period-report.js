import { currentEmploymentForTracer } from '../employment/employment.tracer.js';

const invalid = message => { throw Object.assign(new Error(message), { status: 400 }); };

export function validateTracerPeriod(filters = {}) {
  const year = filters.year ?? 'all', quarter = filters.quarter ?? 'all';
  if (typeof year !== 'string' || (year !== 'all' && (!/^\d{4}$/.test(year) || Number(year) < 1900))) invalid('Choose a valid tracing year');
  if (typeof quarter !== 'string' || !['all', '1', '2', '3', '4'].includes(quarter)) invalid('Choose a valid tracing quarter');
  return { year, quarter };
}

export function tracerPeriod(value) {
  const date = value ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) return null;
  const local = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return { year: local.getUTCFullYear(), quarter: Math.floor(local.getUTCMonth() / 3) + 1 };
}

export const TRACER_SNAPSHOT_FIELDS = ['batch', 'program', 'status', 'company', 'position', 'salaryRange', 'employmentDate',
  'location', 'jobAlignment', 'alignmentExplanation', 'address', 'industry', 'studyLevel', 'studyCourse', 'studyStartMonth',
  'expectedCompletionMonth', 'unemployedSince', 'jobPreference'];

export function buildTracerPeriodReport(documents, filters = {}) {
  const { year, quarter } = validateTracerPeriod(filters);
  const years = new Set(), latest = new Map();
  for (const document of documents) {
    const history = Array.isArray(document.responseHistory) ? document.responseHistory.filter(row => row && typeof row === 'object') : [];
    const observations = [...history, { ...document, recordedAt: document.updatedAt || document.respondedAt }];
    for (const snapshot of observations) {
      const recordedAt = snapshot.recordedAt || snapshot.updatedAt || snapshot.respondedAt || null;
      const period = tracerPeriod(recordedAt);
      if (period) years.add(period.year);
      if (year !== 'all' && String(period?.year) !== year) continue;
      if (quarter !== 'all' && String(period?.quarter) !== quarter) continue;
      const time = period ? new Date(recordedAt).getTime() : -Infinity;
      const key = String(document.authId), previous = latest.get(key);
      if (previous && (previous.time > time || (previous.time === time && String(previous.row._id) > String(document._id)))) continue;
      const row = Object.fromEntries(TRACER_SNAPSHOT_FIELDS.map(field => [field, snapshot[field] ?? (['batch', 'program'].includes(field) ? document[field] : '') ?? '']));
      latest.set(key, { time, profile: document._tracerProfile?.[0], row: {
        ...row, _id: document._id, authId: document.authId, email: snapshot.email || document.email || '',
        name: typeof document._tracerName === 'string' ? document._tracerName : '',
        profilePicture: typeof document._tracerPicture === 'string' ? document._tracerPicture : null,
        respondedAt: document.respondedAt || recordedAt, updatedAt: recordedAt,
        tracingYear: period?.year ?? null, tracingQuarter: period?.quarter ?? null,
      } });
    }
  }
  const showCurrentEmployment = year === 'all' && quarter === 'all';
  const responses = [...latest.values()]
    .map(({ row, profile, time }) => {
      const currentEmployment = showCurrentEmployment && currentEmploymentForTracer(profile, row);
      return currentEmployment
        ? { row: { ...row, currentEmployment }, time: new Date(currentEmployment.employmentUpdatedAt).getTime() }
        : { row, time };
    })
    .sort((a, b) => (b.time - a.time) || String(b.row._id).localeCompare(String(a.row._id)))
    .map(({ row }) => row);
  return { responses,
    periods: { year, quarter, years: [...years].sort((a, b) => b - a), timezone: 'Asia/Manila', includesCurrentEmployment: showCurrentEmployment } };
}
