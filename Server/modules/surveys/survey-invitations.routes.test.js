import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import { Collection, ObjectId } from 'mongodb';
import { createHash } from 'node:crypto';

process.env.MONGO_URI ||= 'mongodb://127.0.0.1:27017/survey_routes_fixture';
process.env.JWT_SECRET ||= 'survey-routes-test-only-secret';
const { default: routes } = await import('./surveys.routes.js');
const { signSessionToken } = await import('../auth/session-token.js');
const { community } = await import('../community/community.runtime.js');
const { protectApiResponses } = await import('../../middlewares/api-response-security.js');

async function withServer(operation) {
  const app = express();
  app.use(express.json()); app.use(cookieParser()); app.use(protectApiResponses);
  app.use('/api/surveys', routes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/surveys`;
  try { await operation(base); }
  finally { await new Promise(resolve => server.close(resolve)); }
}
const post = (base, path, data, headers = {}) => fetch(base + path, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data) });

test('HTTP public survey loads and submits without cookies; it never exposes saved answers', async t => {
  const sid = new ObjectId(), aid = new ObjectId(), token = 'a'.repeat(64);
  const survey = { _id: sid, title: 'Destinations', isActive: true, createdBy: 'private-admin-id', questions: [{ text: 'Current job' }] };
  const account = { _id: aid, role: 'alumni', email: 'person@example.test' };
  const invitation = { _id: `${sid}:${aid}`, surveyId: sid, authId: aid, email: account.email,
    tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 86400000), submittedAt: null };
  let saved;
  t.mock.method(Collection.prototype, 'findOneAndUpdate', async () => ({ count: 1 }));
  t.mock.method(Collection.prototype, 'createIndex', async () => 'fixture_index');
  t.mock.method(Collection.prototype, 'findOne', async function () {
    return { surveys: survey, auth: account, survey_invitations: invitation }[this.collectionName] || null;
  });
  t.mock.method(Collection.prototype, 'updateOne', async function (_query, update) {
    if (this.collectionName === 'survey_responses') saved = update;
    else Object.assign(invitation, update.$set);
    return { modifiedCount: 1 };
  });
  await withServer(async base => {
    const opened = await post(base, '/public/open', { token });
    assert.equal(opened.status, 200);
    assert.match(opened.headers.get('cache-control'), /no-store/);
    const body = await opened.json();
    assert.equal(body.data.survey.title, survey.title);
    assert.equal(body.data.survey.createdBy, undefined);
    assert.ok(!JSON.stringify(body).includes(account.email));
    const wrong = await post(base, '/public/answers', { token, email: 'wrong@example.test', answers: ['Engineer'] });
    assert.equal(wrong.status, 400); assert.equal(saved, undefined);
    const submitted = await post(base, '/public/answers', { token, email: account.email, answers: ['Engineer'] });
    assert.equal(submitted.status, 200);
    assert.deepEqual((await submitted.json()).data, { submitted: true });
    assert.deepEqual(saved.$set.answers, ['Engineer']);
    assert.equal(String(saved.$setOnInsert.authId), String(aid));
  });
});

test('HTTP management endpoints require login and reject alumni even with a valid session', async t => {
  const account = { _id: new ObjectId(), role: 'alumni', email: 'person@example.test' };
  t.mock.method(Collection.prototype, 'findOne', async () => account);
  t.mock.method(community, 'assertAllowed', async () => {});
  await withServer(async base => {
    const id = String(new ObjectId());
    assert.equal((await fetch(`${base}/${id}/invitations`)).status, 401);
    assert.equal((await post(base, `/${id}/invitations`, { authId: String(account._id) })).status, 401);
    const headers = { Cookie: `token=${signSessionToken(account)}` };
    assert.equal((await fetch(`${base}/${id}/invitations`, { headers })).status, 403);
    assert.equal((await post(base, `/${id}/invitations`, { authId: String(account._id) }, headers)).status, 403);
    assert.equal((await fetch(`${base}/${id}/results`)).status, 401);
    assert.equal((await fetch(`${base}/${id}/participation`)).status, 401);
    assert.equal((await fetch(`${base}/${id}/participation`, { headers })).status, 403);
    assert.equal((await post(base, `/${id}/audience`, { authIds: [String(account._id)] })).status, 401);
    assert.equal((await post(base, `/${id}/audience`, { authIds: [String(account._id)] }, headers)).status, 403);
  });
});

test('HTTP public endpoints enforce the shared rate limit before opening or accepting responses', async t => {
  t.mock.method(Collection.prototype, 'findOneAndUpdate', async () => ({ count: 121 }));
  await withServer(async base => {
    for (const path of ['/public/open', '/public/answers']) {
      const response = await post(base, path, { token: 'b'.repeat(64) });
      assert.equal(response.status, 429);
      assert.ok(Number(response.headers.get('retry-after')) > 0);
    }
  });
});

test('HTTP admin saves an audience without sending mail and reads cohort response rates', async t => {
  const admin = { _id: new ObjectId(), role: 'admin', email: 'admin@example.test' };
  const alumni = { _id: new ObjectId(), role: 'alumni', email: 'alumni@example.test' };
  const sid = new ObjectId();
  const audience = [];
  t.mock.method(community, 'assertAllowed', async () => {});
  t.mock.method(Collection.prototype, 'findOne', async function () {
    return this.collectionName === 'auth' ? admin : this.collectionName === 'surveys' ? { _id: sid, isActive: true } : null;
  });
  t.mock.method(Collection.prototype, 'find', function () {
    const data = { auth: [alumni], users: [{ authId: alumni._id, graduationAcademicYear: '2022-2023', program: 'IT' }], survey_audience: audience,
      survey_invitations: [], survey_responses: [{ authId: alumni._id }] };
    return { toArray: async () => data[this.collectionName] || [] };
  });
  t.mock.method(Collection.prototype, 'bulkWrite', async operations => {
    for (const operation of operations) audience.push(operation.updateOne.update.$setOnInsert);
  });
  await withServer(async base => {
    const headers = { Cookie: `token=${signSessionToken(admin)}` };
    const added = await post(base, `/${sid}/audience`, { authIds: [String(alumni._id)] }, headers);
    assert.equal(added.status, 200);
    assert.equal(audience.length, 1);
    const report = await fetch(`${base}/${sid}/participation`, { headers });
    assert.equal(report.status, 200);
    const data = (await report.json()).data;
    assert.equal(data.groups[0].year, '2022-2023');
    assert.equal(data.groups[0].percent, 100);
    assert.equal(data.outsideAudience, 0);
  });
});
