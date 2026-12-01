import test from 'node:test';
import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import { createSurveyParticipation, participationSummary } from './survey-participation.js';
import { academicYear, academicYearFromBatch } from '../../../Shared/academic-year.js';
import { withGraduationCohorts } from '../users/graduation-cohort.js';
import { surveyCompletion } from '../../../Client/src/utils/survey-answers.js';

test('completion counts required answers, validates Other and ratings, and falls when an answer is cleared', () => {
  const questions = [{ type: 'text' }, { type: 'checkbox', allowOther: true }, { type: 'rating' }, { type: 'text', required: false }];
  assert.deepEqual(surveyCompletion(questions, ['Yes', ['Other: '], '6']), { total: 3, answered: 1, percent: 33, ready: false });
  assert.deepEqual(surveyCompletion(questions, ['Yes', ['Other: Engineer'], '5']), { total: 3, answered: 3, percent: 100, ready: true });
  assert.equal(surveyCompletion(questions, ['', ['Other: Engineer'], '5']).percent, 67);
  assert.deepEqual(surveyCompletion([{ required: false }], []), { total: 0, answered: 0, percent: 100, ready: true });
  assert.equal(surveyCompletion([{ required: false, allowOther: true }], ['Other: ']).ready, false);
});

test('consent cannot count as completed when declined, even if marked optional', () => {
  const question = { type: 'choice', required: false, options: ['I consent', 'I decline'] };
  assert.equal(surveyCompletion([question], ['I decline']).percent, 0);
  assert.equal(surveyCompletion([question], ['I consent']).percent, 100);
});

test('response rate uses unique target accounts, includes failed invitations, and excludes outside responses', () => {
  const targets = [{ authId: 'a', graduationAcademicYear: '2023-2024', program: 'IT' }, { authId: 'b', graduationAcademicYear: '2023-2024', program: 'IT' }];
  const result = participationSummary(targets, [{ authId: 'a' }, { authId: 'c', delivery: 'failed' }], [{ authId: 'a' }, { authId: 'a' }, { authId: 'outside' }]);
  assert.deepEqual(result.groups.find(row => row.year === '2023-2024'), { year: '2023-2024', program: 'IT', target: 2, submitted: 1, legacy: 0, notSubmitted: 1, percent: 50 });
  assert.equal(result.groups.find(row => row.year === 'Unassigned').target, 1);
  assert.equal(result.outsideAudience, 1);
  assert.deepEqual(participationSummary([], [], []), { groups: [], outsideAudience: 0 });
});

test('academic years are explicit consecutive pairs', () => {
  assert.equal(academicYear(' 2023-2024 '), '2023-2024');
  assert.equal(academicYear(undefined), '');
  for (const value of ['2024', '2024-2026', 2024, 'bad']) assert.throws(() => academicYear(value));
});

test('user batch maps to its ending academic year without guessing from identifiers', async () => {
  assert.equal(academicYearFromBatch(2024), '2023-2024');
  assert.equal(academicYearFromBatch('2023-2024'), '2023-2024');
  for (const value of ['', '2024-2026', 'ST2024', 9999, {}, null]) assert.equal(academicYearFromBatch(value), '');
  const db = { collection: () => ({ find: () => ({ toArray: async () => [{ authId: 'a', batch: '2022' }, { authId: 'b', batch: '2020' }] }) }) };
  const result = await withGraduationCohorts(db, [{ authId: 'a', batch: 2024 }, { authId: 'b' }, { authId: 'c', studentId: '2024' }]);
  assert.equal(result[0].graduationAcademicYear, '2023-2024');
  assert.equal(result[1].graduationAcademicYear, '2019-2020');
  assert.equal(result[2].graduationAcademicYear, undefined);
});

test('existing targets and legacy invitations automatically resolve user batch on report reads', async () => {
  const sid = new ObjectId(), aid = new ObjectId(), legacy = new ObjectId();
  const profiles = [{ authId: aid, batch: '2024', program: 'IT' }, { authId: legacy, batch: '2023', program: 'IT' }];
  const tables = { users: profiles, survey_audience: [{ authId: aid, graduationAcademicYear: '' }],
    survey_invitations: [{ authId: aid }, { authId: legacy }], survey_responses: [{ authId: aid }, { authId: aid }], tracer_responses: [] };
  const db = { collection: name => ({ findOne: async () => ({ _id: sid }), find: () => ({ toArray: async () => tables[name] || [] }) }) };
  const report = await createSurveyParticipation(db).report(String(sid));
  assert.equal(report.groups.find(row => row.year === '2023-2024').percent, 100);
  assert.equal(report.groups.find(row => row.year === '2022-2023').percent, 0);
  assert.equal(report.groups.reduce((sum, row) => sum + row.target, 0), 2);
  assert.equal(report.outsideAudience, 0);
});

test('audience is saved before delivery, idempotent, and keeps its initial cohort snapshot', async () => {
  const sid = new ObjectId(), aid = new ObjectId();
  const profile = { authId: aid, graduationAcademicYear: '2023-2024', program: 'IT' };
  const saved = new Map();
  const db = { collection(name) { return {
    findOne: async () => ({ _id: sid, isActive: true }),
    find: () => ({ toArray: async () => name === 'auth' ? [{ _id: aid, role: 'alumni' }] : name === 'users' ? [profile] : [] }),
    bulkWrite: async operations => operations.forEach(({ updateOne: operation }) => {
      if (!saved.has(operation.filter._id)) saved.set(operation.filter._id, operation.update.$setOnInsert);
    }),
  }; } };
  const service = createSurveyParticipation(db);
  await service.add(String(sid), [String(aid), String(aid)]);
  profile.graduationAcademicYear = '2024-2025';
  await service.add(String(sid), [String(aid)]);
  assert.equal(saved.size, 1);
  assert.equal([...saved.values()][0].graduationAcademicYear, '2023-2024');
  await assert.rejects(service.add(String(sid), []), { status: 400 });
  await assert.rejects(service.add(String(sid), ['invalid']), { status: 400 });
  await assert.rejects(service.add(String(sid), Array(51).fill(String(aid))), { status: 400 });
});
