import { ObjectId } from 'mongodb';
import { activeAccount } from '../auth/session-token.js';
import { academicYear, academicYearFromBatch } from '../../../Shared/academic-year.js';
import { withGraduationCohorts } from '../users/graduation-cohort.js';

const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const id = value => {
  if (!/^[a-f\d]{24}$/i.test(String(value))) fail(400, 'Invalid survey or account ID.');
  return new ObjectId(String(value));
};

// Only recorded targets and invitations enter the denominator. Current saved
// graduation batches resolve their academic-year grouping when reports are read.
export function participationSummary(targets, invitations, responses) {
  const audience = new Map();
  for (const row of invitations) audience.set(String(row.authId), { authId: row.authId, graduationAcademicYear: '', program: '', legacy: true });
  for (const row of targets) audience.set(String(row.authId), row);
  const submitted = new Set(responses.map(row => String(row.authId)));
  const groups = new Map();
  for (const [authId, member] of audience) {
    const year = member.graduationAcademicYear || 'Unassigned';
    const program = member.program || 'Unassigned';
    const key = JSON.stringify([year, program]);
    const group = groups.get(key) || { year, program, target: 0, submitted: 0, legacy: 0 };
    group.target++;
    if (submitted.has(authId)) group.submitted++;
    if (member.legacy) group.legacy++;
    groups.set(key, group);
  }
  return { groups: [...groups.values()].map(row => ({ ...row, notSubmitted: row.target - row.submitted,
    percent: Math.round(row.submitted / row.target * 1000) / 10 })),
    outsideAudience: [...submitted].filter(authId => !audience.has(authId)).length };
}

export function createSurveyParticipation(db) {
  const targets = db.collection('survey_audience');
  const surveyFor = async surveyId => {
    const survey = await db.collection('surveys').findOne({ _id: id(surveyId) });
    if (!survey) fail(404, 'Questionnaire not found.');
    return survey;
  };
  return {
    async add(surveyId, authIds) {
      const survey = await surveyFor(surveyId);
      if (!survey.isActive) fail(400, 'This questionnaire is no longer accepting recipients.');
      if (!Array.isArray(authIds) || !authIds.length || authIds.length > 50) fail(400, 'Select 1 to 50 recipients.');
      const ids = [...new Set(authIds.map(value => String(id(value))))].map(value => id(value));
      const accounts = await db.collection('auth').find({ _id: { $in: ids } }).toArray();
      if (accounts.length !== ids.length || accounts.some(account => account.role !== 'alumni' || !activeAccount(account))) fail(400, 'Select active alumni accounts only.');
      const profiles = await withGraduationCohorts(db, await db.collection('users').find({ authId: { $in: [...ids, ...ids.map(String)] } },
        { projection: { authId: 1, batch: 1, graduationAcademicYear: 1, program: 1 } }).toArray());
      const byId = new Map(profiles.map(profile => [String(profile.authId), profile]));
      const operations = accounts.map(account => {
        const profile = byId.get(String(account._id));
        let year = '';
        try { year = academicYear(profile?.graduationAcademicYear); } catch { /* Unverified years remain unassigned. */ }
        return { updateOne: { filter: { _id: `${survey._id}:${account._id}` }, update: { $setOnInsert: {
          surveyId: survey._id, authId: account._id, graduationAcademicYear: year,
          program: profile?.program || '', createdAt: new Date(),
        } }, upsert: true } };
      });
      // Deterministic IDs keep repeat selections from changing the snapshot.
      try { await targets.bulkWrite(operations, { ordered: false }); }
      catch (error) { if (!error.writeErrors?.length || error.writeErrors.some(item => item.code !== 11000)) throw error; }
      return { selected: ids.length };
    },
    async report(surveyId) {
      const survey = await surveyFor(surveyId);
      const filter = { surveyId: survey._id };
      const yearIndex = survey.questions?.findIndex(question =>
        /^(year of graduation|graduation year)$/i.test(question.text?.trim())) ?? -1;
      const [audience, invitations, responses] = await Promise.all([
        targets.find(filter).toArray(),
        db.collection('survey_invitations').find(filter, { projection: { authId: 1 } }).toArray(),
        db.collection('survey_responses').find(filter, { projection: {
          authId: 1, ...(yearIndex >= 0 && { answers: { $slice: [yearIndex, 1] } }),
        } }).toArray(),
      ]);
      const memberIds = [...new Set([...audience, ...invitations].map(row => String(row.authId)))];
      if (!memberIds.length) return participationSummary(audience, invitations, responses);
      const values = memberIds.flatMap(value => ObjectId.isValid(value) ? [value, new ObjectId(value)] : [value]);
      const profiles = await withGraduationCohorts(db, await db.collection('users').find({ authId: { $in: values } },
        { projection: { authId: 1, batch: 1, graduationAcademicYear: 1, program: 1 } }).toArray());
      const byId = new Map(profiles.map(profile => [String(profile.authId), profile]));
      const existing = new Map(audience.map(row => [String(row.authId), row]));
      const answerYears = new Map(responses.map(row => [String(row.authId), academicYearFromBatch(row.answers?.[0])]));
      const resolved = memberIds.map(authId => {
        const profile = byId.get(authId);
        const snapshot = existing.get(authId);
        return { ...snapshot, authId,
          graduationAcademicYear: profile?.graduationAcademicYear || snapshot?.graduationAcademicYear || answerYears.get(authId) || '',
          program: snapshot?.program || profile?.program || '',
          legacy: !snapshot && !profile?.graduationAcademicYear && !answerYears.get(authId),
        };
      });
      return participationSummary(resolved, invitations, responses);
    },
  };
}
