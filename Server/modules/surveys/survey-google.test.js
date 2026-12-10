import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { createGoogleSurveyHandlers } from './survey-google.js';

const env = { GOOGLE_SURVEY_CLIENT_ID: 'test-client', GOOGLE_SURVEY_CLIENT_SECRET: 'test-secret', JWT_SECRET: 'test-key-only-for-this-test' };
const surveyId = new ObjectId();
const otherId = new ObjectId();
const alumniId = new ObjectId();
const response = () => ({ cookies: {}, code: 200, cookie(name, value) { this.cookies[name] = value; }, clearCookie() {},
  redirect(location) { this.location = location; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; } });

test('shared surveys require verified Google sign-in and record one answer using the verified identity', async () => {
  const saved = new Map();
  const calls = [];
  let verified = false;
  const db = { collection(name) {
    if (name === 'surveys') return { findOne: async ({ _id }) => ({ _id, isActive: true, title: 'Tracer', questions: [{ text: 'Email', type: 'text' }] }) };
    if (name === 'auth') return { findOne: async ({ email }) => email === 'alumni@gmail.com' ? { _id: alumniId, role: 'alumni' } : null };
    return {
      findOne: async filter => saved.get(JSON.stringify(filter)),
      createIndex: async () => {},
      updateOne: async (filter, update) => { const key = JSON.stringify(filter); if (!saved.has(key)) saved.set(key, update.$setOnInsert); },
    };
  } };
  const handlers = createGoogleSurveyHandlers({ db, env, fetcher: async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => url.endsWith('/token') ? { access_token: 'fake-token' }
      : { sub: 'google-account', email: 'alumni@gmail.com', email_verified: verified } };
  } });
  const request = { params: { id: String(surveyId) }, query: {}, cookies: {}, body: { answers: ['someone-else@example.test'] } };
  let res = response();
  await handlers.open(request, res);
  assert.equal(res.body.data.signInRequired, true);
  assert.equal(res.body.data.survey.questions, undefined);
  res = response();
  await handlers.submit(request, res);
  assert.equal(res.code, 401);

  const start = response();
  await handlers.start(request, start);
  const url = new URL(start.location);
  const callback = { cookies: start.cookies, query: { code: 'fake-code', state: url.searchParams.get('state') } };
  res = response();
  await handlers.callback({ ...callback, query: { ...callback.query, state: 'wrong' } }, res);
  assert.equal(res.code, 400);
  assert.equal(calls.length, 0);
  res = response();
  await handlers.callback(callback, res);
  assert.match(res.location, /signin=failed$/);
  assert.deepEqual(res.cookies, {});

  verified = true;
  res = response();
  await handlers.callback(callback, res);
  assert.equal(new URL(res.location).pathname, `/survey-share/${surveyId}`);
  const verifier = calls.at(-2).options.body.get('code_verifier');
  assert.equal(url.searchParams.get('code_challenge'), createHash('sha256').update(verifier).digest('base64url'));
  const signedIn = { ...request, cookies: res.cookies };
  res = response();
  await handlers.open(signedIn, res);
  assert.equal(res.body.data.email, 'alumni@gmail.com');
  assert.equal(res.body.data.submitted, false);
  res = response();
  await handlers.submit({ ...signedIn, params: { id: String(otherId) } }, res);
  assert.equal(res.code, 401);
  await handlers.submit(signedIn, response());
  await handlers.submit(signedIn, response());
  assert.equal(saved.size, 1);
  const [answer] = [...saved.values()];
  assert.equal(answer.authId, alumniId);
  assert.deepEqual(answer.answers, ['alumni@gmail.com']);
  res = response();
  await handlers.open(signedIn, res);
  assert.equal(res.body.data.submitted, true);
});
