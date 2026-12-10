import { createHash } from 'node:crypto';
import { EMPLOYMENT_STATUSES, employmentState, isWorking, matchesEmploymentRole } from './employment.policy.js';
import { formatStudyProgram } from '../../../Shared/study-program.js';

const timestamp = value => value ? new Date(value).getTime() || 0 : 0;
const month = value => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 7) : '';
};
const tracerEntryId = (authId, observedAt, response) => `tracer-${createHash('sha256').update(JSON.stringify([String(authId || ''), observedAt, response.company, response.position])).digest('hex').slice(0, 24)}`;

export function tracerSubmissions(tracer) {
  if (!tracer) return [];
  const latest = { ...tracer, recordedAt: tracer.updatedAt || tracer.respondedAt };
  const history = Array.isArray(tracer.responseHistory) ? tracer.responseHistory.filter(Boolean) : [];
  const observations = history.length && timestamp(history.at(-1).recordedAt) === timestamp(latest.recordedAt)
    ? history : [...history, latest];
  return observations.filter(row => EMPLOYMENT_STATUSES.includes(row.status)).map((row, index) => {
    const savedAt = row.recordedAt || row.updatedAt || row.respondedAt;
    const id = tracerEntryId(tracer.authId, savedAt, row);
    const working = isWorking(row.status);
    const studying = row.status === 'Studying';
    return {
      _id: `${id}-${index}`, tracerEntryId: id, savedAt: savedAt || null, employmentStatus: row.status, source: 'tracer',
      ...(working ? {
        company: row.company, position: row.position, industry: row.industry, location: row.location, address: row.address,
        startDate: month(row.employmentDate), salaryRange: row.salaryRange, jobAlignment: row.jobAlignment, alignmentExplanation: row.alignmentExplanation,
      } : studying ? {
        studySchool: row.company, studyProgram: row.position, studyLevel: row.studyLevel, studyCourse: row.studyCourse,
        location: row.location, address: row.address, startDate: row.studyStartMonth, expectedCompletionMonth: row.expectedCompletionMonth,
      } : { startDate: row.unemployedSince, jobPreference: row.jobPreference }),
    };
  }).sort((a, b) => timestamp(a.savedAt) - timestamp(b.savedAt));
}

// Keep survey observations intact. Use the newer employment observation when
// reading a profile; subsequent employment edits persist the combined history.
export function withTracerEmployment(profile, tracer) {
  if (!profile || !EMPLOYMENT_STATUSES.includes(tracer?.status)) return profile;
  const observedAt = tracer.updatedAt || tracer.respondedAt;
  const tracerTime = timestamp(observedAt);
  const profileTime = timestamp(profile.employmentUpdatedAt);
  if (profileTime && profileTime >= tracerTime) return profile;
  // Undated legacy surveys may fill an empty record but cannot replace known work.
  if (!tracerTime && (profile.employmentStatus || profile.employmentHistory?.length)) return profile;

  const working = isWorking(tracer.status);
  const observationId = tracerEntryId(tracer.authId || profile.authId, observedAt, tracer);
  const history = (profile.employmentHistory || []).filter(job => job && typeof job === 'object').map(job => ({ ...job }));
  const startDate = month(tracer.employmentDate);
  const sameRole = job => matchesEmploymentRole(job, tracer.company, tracer.position);
  const current = working ? history.find(job => job.current && sameRole(job)) ||
    (startDate && tracer.company && tracer.position ? history.findLast(job => sameRole(job) && month(job.startDate) === startDate) : null) : null;
  for (const job of history) {
    if (!job.current || job === current) continue;
    job.current = false;
    // A survey can omit the start month. Never invent a start date or an
    // end date before a previously recorded role started.
    const endDate = startDate || month(observedAt);
    job.endDate = endDate >= String(job.startDate || '').slice(0, 7) ? endDate : '';
  }
  if (working) {
    if (current) {
      current.current = true;
      current.employmentStatus = tracer.status;
      current.endDate = '';
      if (startDate) current.startDate = startDate;
      if (tracer.industry) current.industry = tracer.industry;
      if (tracer.location && tracer.location !== current.location) {
        current.location = tracer.location;
        delete current.address;
      }
      if (tracer.address) current.address = tracer.address;
    } else {
      history.push({
        _id: observationId,
        company: tracer.company || '', position: tracer.position || '',
        industry: tracer.industry || '', location: tracer.location || '', startDate, endDate: '',
        ...(tracer.address ? { address: tracer.address } : {}),
        current: true, employmentStatus: tracer.status, source: 'tracer',
      });
    }
  }
  const update = { ...profile, employmentStatus: tracer.status, employmentHistory: history, employmentUpdatedAt: observedAt || null };
  const updates = Array.isArray(profile.employmentUpdates) ? profile.employmentUpdates : [];
  let details;
  if (tracer.status === 'Studying' && tracer.studyLevel) {
    details = {
      studySchool: tracer.company, studyLevel: tracer.studyLevel, studyCourse: tracer.studyCourse, startDate: tracer.studyStartMonth,
      expectedCompletionMonth: tracer.expectedCompletionMonth, location: tracer.location, address: tracer.address,
    };
  } else if (tracer.status === 'Unemployed' && (tracer.unemployedSince || tracer.jobPreference)) {
    details = { startDate: tracer.unemployedSince, jobPreference: tracer.jobPreference };
  }
  if (details && observedAt && !updates.some(entry => entry._id === observationId)) {
    update.employmentUpdates = [...updates, { ...details, _id: observationId, employmentStatus: tracer.status, savedAt: observedAt }];
  }
  return update;
}

export function currentEmploymentForTracer(profile, tracer) {
  const profileTime = timestamp(profile?.employmentUpdatedAt);
  if (!profileTime || profileTime < timestamp(tracer.updatedAt || tracer.respondedAt)) return null;

  const state = employmentState(profile, { includeUpdates: true });
  const status = state.employmentStatus;
  if (!EMPLOYMENT_STATUSES.includes(status)) return null;
  const latest = state.employmentUpdates.at(-1);
  const details = latest?.employmentStatus === status ? latest : {};
  const working = isWorking(status);
  const studying = status === 'Studying';
  const sameJob = working && status === tracer.status &&
    matchesEmploymentRole({ company: state.currentCompany, position: state.position }, tracer.company, tracer.position) &&
    (!tracer.employmentDate || month(tracer.employmentDate) === state.startDate);

  return {
    status,
    employmentUpdatedAt: state.employmentUpdatedAt,
    company: studying ? details.studySchool || '' : state.currentCompany,
    position: studying ? formatStudyProgram(details.studyLevel, details.studyCourse) || details.studyProgram || details.studyCourse || '' : state.position,
    salaryRange: sameJob ? tracer.salaryRange : '',
    employmentDate: working ? state.startDate : '',
    industry: state.industry,
    location: studying ? details.location || '' : state.location,
    address: studying ? details.address || null : state.companyAddress,
    studyLevel: studying ? details.studyLevel || '' : '',
    studyCourse: studying ? details.studyCourse || '' : '',
    studyStartMonth: studying ? details.startDate || '' : '',
    expectedCompletionMonth: studying ? details.expectedCompletionMonth || '' : '',
    unemployedSince: status === 'Unemployed' ? details.startDate || '' : '',
    jobPreference: status === 'Unemployed' ? details.jobPreference || '' : '',
    jobAlignment: sameJob ? tracer.jobAlignment : '',
    alignmentExplanation: sameJob ? tracer.alignmentExplanation : '',
  };
}

export const tracerEmploymentProjection = Object.fromEntries([
  'authId', 'status', 'company', 'position', 'location', 'employmentDate', 'updatedAt', 'respondedAt',
  'address', 'industry', 'studyLevel', 'studyCourse', 'studyStartMonth', 'expectedCompletionMonth', 'unemployedSince', 'jobPreference',
  'salaryRange', 'jobAlignment', 'alignmentExplanation',
].map(key => [key, 1]));

export const latestEmploymentTracer = [
  { $lookup: {
    from: 'tracer_responses', let: { account: { $toString: '$authId' } },
    pipeline: [
      { $match: { $expr: { $eq: [{ $convert: { input: '$authId', to: 'string', onError: null, onNull: null } }, '$$account'] } } },
      { $sort: { updatedAt: -1, respondedAt: -1, _id: -1 } }, { $limit: 1 },
      { $project: tracerEmploymentProjection },
    ], as: '_employmentTracer',
  } },
];
