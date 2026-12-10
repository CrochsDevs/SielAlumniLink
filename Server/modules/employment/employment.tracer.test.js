import assert from 'node:assert/strict';
import test from 'node:test';
import { tracerSubmissions, withTracerEmployment } from './employment.tracer.js';
import { employmentHistoryEntries } from '../../../Shared/employment-history.js';
import { employmentState, employmentReport, updateEmployment, assertEmploymentRevision, recordEmploymentUpdate } from './employment.policy.js';
import { createUserModel } from '../users/users.models.js';
import { createEmploymentModel } from './employment.models.js';

const survey = {
  authId: 'account', status: 'Employed', company: 'Survey Company', position: 'Developer',
  location: 'Manila', employmentDate: new Date('2025-06-01'), updatedAt: new Date('2026-10-01'),
};

test('existing tracer responses populate all four employment statuses without inventing industry or dates', () => {
  for (const status of ['Employed', 'Self-employed', 'Unemployed', 'Studying']) {
    const tracer = { ...survey, status, employmentDate: null };
    const profile = { authId: 'account' };
    const result = withTracerEmployment(profile, tracer);
    const state = employmentState(result);
    assert.equal(state.employmentStatus, status);
    assert.equal(state.currentCompany, ['Employed', 'Self-employed'].includes(status) ? survey.company : '');
    assert.equal(state.industry, '');
    assert.equal(state.startDate, '');
    assert.deepEqual(profile, { authId: 'account' });
    assert.equal(tracer.status, status);
    assert.equal(employmentState(withTracerEmployment(profile, tracer)).historyRevision, state.historyRevision);
  }
});

test('newer direct employment edits win and later surveys become visible again', () => {
  const merged = withTracerEmployment({}, survey);
  const saved = updateEmployment(merged, {
    employmentStatus: 'Self-employed', currentCompany: 'My Business', position: 'Owner',
    industry: 'Retail', startDate: '2026-10',
  }, new Date('2026-10-15'));
  assert.equal(withTracerEmployment(saved, survey), saved);
  const newerSurvey = { ...survey, status: 'Studying', updatedAt: new Date('2026-11-01') };
  const next = withTracerEmployment(saved, newerSurvey);
  assert.equal(employmentState(next).employmentStatus, 'Studying');
  assert.equal(next.employmentHistory.length, 2);
  assert.equal(next.employmentHistory.some(job => job.current), false);
  assert.throws(() => assertEmploymentRevision(next, employmentState(saved).historyRevision), { status: 409 });
});

test('same-role survey retains industry and role ID while company changes preserve career history', () => {
  const profile = { employmentUpdatedAt: new Date('2026-09-01'), employmentHistory: [
    { _id: 'role', company: survey.company, position: survey.position, industry: 'Technology', current: true, startDate: '2025-01' },
  ] };
  const same = withTracerEmployment(profile, survey);
  assert.equal(same.employmentHistory.length, 1);
  assert.equal(same.employmentHistory[0]._id, 'role');
  assert.equal(employmentState(same).industry, 'Technology');
  const changed = withTracerEmployment(profile, { ...survey, company: 'New Company' });
  assert.equal(changed.employmentHistory.length, 2);
  assert.equal(changed.employmentHistory[0].current, false);
  assert.equal(profile.employmentHistory[0].current, true);
  const report = employmentReport([changed]);
  assert.equal(report.summary.employmentRate, 100);
  assert.equal(report.summary.alumniWithCareerChanges, 1);
  assert.equal(report.industryDistribution[0].industry, 'Not specified');
});

test('a newer survey for the same company, position, and start month reuses the ended role', () => {
  const profile = { employmentStatus: 'Studying', employmentUpdatedAt: new Date('2026-09-01'), employmentHistory: [
    { _id: 'role', company: ' survey company ', position: 'Developer', startDate: '2025-06', endDate: '2026-09', current: false,
      industry: 'Technology', location: 'Manila', address: { country: 'PH', province: 'NCR', city: 'Manila' } },
  ] };
  const result = withTracerEmployment(profile, { ...survey, industry: '', location: '' });
  assert.equal(result.employmentHistory.length, 1);
  assert.deepEqual(result.employmentHistory[0], { ...profile.employmentHistory[0], endDate: '', current: true, employmentStatus: 'Employed' });
  const rehire = withTracerEmployment(profile, { ...survey, employmentDate: '2026-10' });
  assert.equal(rehire.employmentHistory.length, 2);
  assert.equal(rehire.employmentHistory[0].current, false);
});

test('an address from the same CLSU role is restored and a new save updates the role and report', () => {
  const past = { _id: 'prior', company: 'CLSU', position: 'Developer', startDate: '2025-06', location: 'Science City of Muñoz', current: false };
  const current = { ...past, _id: 'current', company: 'Central Luzon State University', industry: 'Government', location: '', current: true };
  const original = { employmentStatus: 'Employed', employmentHistory: [past, current] };
  assert.equal(employmentState(original).location, past.location);
  const otherCompany = { ...original, employmentHistory: [past, { ...current, company: 'Another company' }] };
  assert.equal(employmentState(otherCompany).location, '');

  const saved = recordEmploymentUpdate(original, {
    employmentStatus: 'Employed', currentCompany: 'CLSU', position: 'Developer', industry: 'Government',
    startDate: '2025-06', companyAddress: { country: 'JP' },
  }, new Date('2026-10-11'));
  assert.equal(saved.employmentHistory.length, 2);
  assert.equal(saved.employmentHistory[0].location, past.location);
  assert.equal(saved.employmentHistory[1].location, 'Japan');
  assert.equal(saved.employmentUpdates.at(-1).location, 'Japan');
  assert.equal(employmentReport([saved]).alumni[0].location, 'Japan');
});

test('tracer submissions keep answers from each save and avoid duplicating the current response', () => {
  const previous = { status: 'Studying', company: 'CLSU', studyLevel: 'masters', studyCourse: 'Information Technology',
    studyStartMonth: '2025-08', expectedCompletionMonth: '2027-06', recordedAt: new Date('2026-08-01') };
  const latest = { ...survey, industry: 'Technology', salaryRange: 'Above ₱60,000', jobAlignment: 'directly_related', alignmentExplanation: 'Developed internal software.' };
  const rows = tracerSubmissions({ ...latest, responseHistory: [previous, { ...latest, recordedAt: latest.updatedAt }] });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].studySchool, 'CLSU');
  assert.equal(rows[0].expectedCompletionMonth, '2027-06');
  assert.equal(rows[0].industry, undefined);
  assert.equal(rows[1].jobAlignment, 'directly_related');
  assert.equal(rows[1].alignmentExplanation, latest.alignmentExplanation);
  assert.equal(rows[1].salaryRange, latest.salaryRange);
});

test('missing or undated surveys cannot replace a known employment record', () => {
  const profile = { employmentStatus: 'Unemployed' };
  for (const tracer of [null, { status: 'invalid' }, { ...survey, updatedAt: null }]) {
    assert.equal(withTracerEmployment(profile, tracer), profile);
  }
});

test('employment and tracer saves appear once in the same history with their submitted details', () => {
  const authId = 'account';
  const work = { ...survey, company: 'CLSU', salaryRange: 'Prefer not to say' };
  const profile = withTracerEmployment({ authId }, work);
  const direct = recordEmploymentUpdate(profile, {
    employmentStatus: 'Employed', currentCompany: 'Central Luzon State University', position: 'Developer',
    startDate: '2025-06', industry: 'Government', companyAddress: { country: 'JP' },
  }, new Date('2026-10-02'));
  const study = { authId, status: 'Studying', company: 'CLSU', studyLevel: 'masters', studyCourse: 'Information Technology',
    studyStartMonth: '2026-11', expectedCompletionMonth: '2028-06', updatedAt: new Date('2026-11-01'),
    responseHistory: [{ ...work, recordedAt: work.updatedAt }] };
  const merged = withTracerEmployment({ ...profile, ...direct }, study);
  const history = employmentHistoryEntries(employmentState(merged, { includeUpdates: true }), tracerSubmissions(study));
  assert.deepEqual(history.map(({ source, employmentStatus }) => [source, employmentStatus]), [
    ['tracer', 'Studying'], ['employment', 'Employed'], ['tracer', 'Employed'],
  ]);
  assert.equal(history[0].expectedCompletionMonth, '2028-06');
  assert.equal(history[1].location, 'Japan');
  assert.equal(history[1].endDate, '2026-11');
  assert.equal(history[2].salaryRange, 'Prefer not to say');
  assert.equal(history[2].location, 'Manila');
});

test('history built from older API responses retains employment saves, tracer answers and past roles', () => {
  const payload = {
    employmentStatus: 'Employed',
    employmentUpdates: [{ _id: 'update', employmentStatus: 'Studying', studySchool: 'Graduate School', savedAt: '2026-01-01' }],
    tracerSubmissions: [{ _id: 'submission', employmentStatus: 'Employed', company: 'CLSU', position: 'Developer', startDate: '2026-04', savedAt: '2026-05-01' }],
    employmentHistory: [
      { _id: 'internship', company: 'Former Employer', position: 'Intern', startDate: '2024-01', endDate: '2024-06', current: false },
      { _id: 'current-role', company: 'Central Luzon State University', position: 'Developer', startDate: '2026-04', current: true,
        industry: 'Government', address: { country: 'JP' } },
    ],
  };
  const history = employmentHistoryEntries(payload, payload.tracerSubmissions);
  assert.deepEqual(history.map(row => [row._id, row.source]), [['submission', 'tracer'], ['update', 'employment'], ['internship', 'role']]);
  assert.equal(history[0].industry, 'Government');
  assert.equal(history[0].address.country, 'JP');
  assert.equal(history[0].current, true);
});

test('own profile lookup reads the latest survey for the same account only', async () => {
  const queries = [];
  const model = createUserModel({ collection(name) { return {
    async findOne(query, options) {
      queries.push({ name, query, options });
      return name === 'users' ? { _id: 'profile', authId: 'account' } : survey;
    },
  }; } });
  const profile = await model.findByAuthId('account');
  assert.equal(employmentState(profile).currentCompany, survey.company);
  assert.deepEqual(queries[1].query, { authId: 'account' });
  assert.equal(queries[1].options.sort.updatedAt, -1);
});

test('admin reporting uses tracer employment and removes internal lookup data', async () => {
  const model = createEmploymentModel({ collection() { return {
    aggregate(pipeline) {
      assert.ok(pipeline.some(stage => stage.$lookup?.from === 'tracer_responses'));
      return { async toArray() { return [{ _id: 'profile', authId: 'account', _employmentTracer: [survey] }]; } };
    },
  }; } });
  const profiles = await model.alumniProfiles();
  assert.equal(profiles[0]._employmentTracer, undefined);
  const report = employmentReport(profiles);
  assert.equal(report.summary.employmentRate, 100);
  assert.equal(report.alumni[0].currentCompany, survey.company);
});

test('history-only writes retain a tracer-supplied non-working status', async () => {
  const model = createEmploymentModel({ collection() { return {
    async updateOne(_filter, update) {
      assert.equal(update.$set.employmentStatus, 'Studying');
      return { matchedCount: 1 };
    },
  }; } });
  const profile = withTracerEmployment({ _id: 'profile' }, { ...survey, status: 'Studying' });
  const saved = await model.updateProfile(profile, { employmentHistory: [], employmentUpdatedAt: new Date('2026-11-01') });
  assert.equal(saved.employmentStatus, 'Studying');
  assert.equal(saved.employmentRevision, 1);
});
