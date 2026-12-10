import test from 'node:test';
import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import { createSurveyInvitations } from './survey-invitations.js';
import { surveyInvitationEmail } from '../../utils/email-templates.js';
import { canInviteRecipient, recipientStatus, recipientStatusLabel } from '../../../Client/src/utils/survey-recipients.js';

const equal = (left, right) => left instanceof ObjectId || right instanceof ObjectId ? String(left) === String(right)
  : left instanceof Date || right instanceof Date ? +left === +right : left === right;
const matches = (row, query) => Object.entries(query).every(([key, value]) => {
  if (key === '$or') return value.some(part => matches(row, part));
  if (value && typeof value === 'object' && '$lte' in value) return row[key] != null && row[key] <= value.$lte;
  return value === null ? row[key] == null : equal(row[key], value);
});

function fixture() {
  const survey = { _id: new ObjectId(), title: 'Graduate destinations', description: 'Annual study', isActive: true,
    questions: [{ text: 'Employment', required: true }, { text: 'Feedback', required: false }] };
  const account = { _id: new ObjectId(), email: 'alumni@example.com', role: 'alumni' };
  const rows = { surveys: [survey], auth: [account], survey_invitations: [], survey_responses: [] };
  let time = new Date('2026-11-27T00:00:00Z'), delivery = true, deliveryCode, writeError = false;
  const emails = [];
  const indexes = [];
  const db = { collection: name => ({
    async createIndex(keys, options) { indexes.push({ name, keys, options }); },
    async findOne(query) { const row = rows[name].find(row => matches(row, query)); return row ? { ...row } : null; },
    find(query) { return { toArray: async () => rows[name].filter(row => matches(row, query)).map(row => ({ ...row })) }; },
    async updateOne(query, update, options = {}) {
      if (name === 'survey_responses' && writeError) throw new Error('Database unavailable');
      let row = rows[name].find(value => matches(value, query));
      if (!row && options.upsert) { row = { ...query, ...update.$setOnInsert }; rows[name].push(row); }
      if (!row) return { modifiedCount: 0 };
      Object.assign(row, update.$set);
      return { modifiedCount: 1 };
    },
    async findOneAndUpdate(query, update) {
      let row = rows[name].find(value => matches(value, query));
      if (!row && rows[name].some(value => value._id === query._id)) throw Object.assign(new Error('Duplicate key'), { code: 11000 });
      if (!row) { row = { _id: query._id }; rows[name].push(row); }
      Object.assign(row, update.$set);
      return { ...row };
    },
  }) };
  const service = createSurveyInvitations({ db, now: () => time, frontendUrl: () => 'https://alumni.example.com',
    sendEmail: async (email, url, title, { onDelivery }) => {
      emails.push({ email, url, title });
      onDelivery({ deliveryCode });
      return { success: delivery };
    } });
  return { service, survey, account, rows, emails, indexes,
    sid: String(survey._id), aid: String(account._id),
    token: () => new URLSearchParams(new URL(emails.at(-1).url).hash.slice(1)).get('token'),
    advance: milliseconds => { time = new Date(+time + milliseconds); },
    failDelivery: code => { delivery = false; deliveryCode = code; },
    restoreDelivery: () => { delivery = true; deliveryCode = undefined; },
    failWrites: value => { writeError = value; },
  };
}

test('invitation emails use personal links, store only hashes, and expose no recipient or account secrets publicly', async () => {
  const f = fixture();
  const sent = await f.service.send(f.sid, f.aid);
  assert.equal(sent.authId, f.aid);
  assert.equal(sent.status, 'sent');
  assert.equal(+sent.expiresAt - +sent.sentAt, 30 * 86400000);
  const token = f.token();
  assert.match(token, /^[a-f\d]{64}$/);
  assert.ok(!JSON.stringify(f.rows).includes(token));
  assert.equal(f.emails[0].email, f.account.email);
  const opened = await f.service.open(token);
  assert.equal(opened.survey.title, f.survey.title);
  assert.deepEqual(Object.keys(opened).sort(), ['submitted', 'survey']);
  assert.equal(opened.survey.createdBy, undefined);
  assert.ok(!JSON.stringify(opened).includes(f.account.email));
  assert.ok(!JSON.stringify(await f.service.list(f.sid)).includes(f.rows.survey_invitations[0].tokenHash));
  assert.ok(f.indexes.some(index => index.name === 'survey_responses' && index.options.unique));
});

test('requires matching scalar email and required answers before consuming the link', async () => {
  const f = fixture(); await f.service.send(f.sid, f.aid);
  for (const email of ['wrong@example.com', { $ne: null }, null]) {
    await assert.rejects(f.service.submit(f.token(), email, ['Employed']), error => error.status === 400);
  }
  await assert.rejects(f.service.submit(f.token(), f.account.email, ['']), error => error.status === 400);
  assert.equal(f.rows.survey_invitations[0].submittedAt, null);
  await f.service.submit(f.token(), ' ALUMNI@EXAMPLE.COM ', ['Employed', '']);
  assert.equal(f.rows.survey_responses.length, 1);
  assert.deepEqual(f.rows.survey_responses[0].answers, ['Employed', '']);
  assert.ok(equal(f.rows.survey_responses[0].authId, f.account._id));
  assert.equal((await f.service.list(f.sid))[0].status, 'submitted');
});

test('simultaneous public submissions consume the invitation once and preserve one response', async () => {
  const f = fixture(); await f.service.send(f.sid, f.aid);
  const results = await Promise.allSettled([
    f.service.submit(f.token(), f.account.email, ['First']),
    f.service.submit(f.token(), f.account.email, ['Second']),
  ]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.find(result => result.status === 'rejected').reason.status, 409);
  assert.equal(f.rows.survey_responses.length, 1);
  assert.equal((await f.service.open(f.token())).submitted, true);
});

test('public response updates an existing logged-in response for the same survey/account', async () => {
  const f = fixture(); await f.service.send(f.sid, f.aid);
  f.rows.survey_responses.push({ surveyId: f.survey._id, authId: f.account._id, answers: ['Earlier'], createdAt: new Date() });
  await f.service.submit(f.token(), f.account.email, ['Updated']);
  assert.equal(f.rows.survey_responses.length, 1);
  assert.equal(f.rows.survey_responses[0].answers[0], 'Updated');
});

test('failed response writes leave invitation retryable', async () => {
  const f = fixture(); await f.service.send(f.sid, f.aid); f.failWrites(true);
  await assert.rejects(f.service.submit(f.token(), f.account.email, ['Answer']));
  assert.equal(f.rows.survey_invitations[0].submittedAt, null);
  f.failWrites(false);
  await f.service.submit(f.token(), f.account.email, ['Retry']);
  assert.equal(f.rows.survey_responses.length, 1);
});

test('expired, invalid, closed, disabled and changed-email invitations cannot be used', async () => {
  const f = fixture(); await f.service.send(f.sid, f.aid);
  for (const token of ['', { $ne: null }, 'a'.repeat(64)]) await assert.rejects(f.service.open(token), error => error.status === 404);
  f.survey.isActive = false;
  await assert.rejects(f.service.submit(f.token(), f.account.email, ['Answer']), error => error.status === 403);
  f.survey.isActive = true; f.account.disabledAt = new Date();
  await assert.rejects(f.service.open(f.token()), error => error.status === 400);
  f.account.disabledAt = null; f.account.email = 'changed@example.com';
  await assert.rejects(f.service.open(f.token()), error => error.status === 403);
  f.account.email = 'alumni@example.com'; f.advance(30 * 86400000);
  await assert.rejects(f.service.open(f.token()), error => error.status === 404);
  assert.equal(f.rows.survey_responses.length, 0);
});

test('skips already-invited/completed accounts, supports explicit resend, and reports delivery failure', async () => {
  const f = fixture(); await f.service.send(f.sid, f.aid);
  const previousToken = f.token();
  assert.equal((await f.service.send(f.sid, f.aid)).status, 'skipped');
  assert.equal(f.emails.length, 1);
  await f.service.send(f.sid, f.aid, { resend: true });
  assert.notEqual(f.token(), previousToken);
  await assert.rejects(f.service.open(previousToken), error => error.status === 404);
  await f.service.submit(f.token(), f.account.email, ['Answer']);
  assert.equal((await f.service.send(f.sid, f.aid)).status, 'submitted');
  assert.equal((await f.service.send(f.sid, f.aid, { resend: true })).status, 'sent');
  await f.service.submit(f.token(), f.account.email, ['Updated answer']);
  assert.equal(f.rows.survey_responses.length, 1);
  assert.equal(f.rows.survey_responses[0].answers[0], 'Updated answer');
  const failed = fixture(); failed.failDelivery();
  assert.equal((await failed.service.send(failed.sid, failed.aid)).status, 'failed');
  assert.equal((await failed.service.list(failed.sid))[0].status, 'failed');
});

test('only existing active alumni can be invited and malformed ids never reach Mongo queries', async () => {
  const f = fixture();
  for (const id of [null, { $ne: null }, 'invalid']) await assert.rejects(f.service.send(f.sid, id), error => error.status === 400);
  f.account.role = 'student';
  await assert.rejects(f.service.send(f.sid, f.aid), error => error.status === 400);
  f.account.role = 'alumni'; f.account.sourceIsActive = false;
  await assert.rejects(f.service.send(f.sid, f.aid), error => error.status === 400);
  assert.equal(f.emails.length, 0);
});

test('the admin can see the provider configuration failure after refresh and retry the recipient', async () => {
  const f = fixture();
  f.failDelivery('EIPNOTALLOWED');
  const result = await f.service.send(f.sid, f.aid);
  assert.match(result.message, /Brevo blocked this server/);
  assert.equal((await f.service.list(f.sid))[0].message, result.message);
  assert.equal(canInviteRecipient(result), true);
  f.restoreDelivery();
  assert.equal((await f.service.send(f.sid, f.aid)).status, 'sent');
  assert.equal((await f.service.list(f.sid))[0].message, undefined);
});

test('concurrent send attempts share a lease and send only one email', async () => {
  const f = fixture();
  const results = await Promise.allSettled([f.service.send(f.sid, f.aid), f.service.send(f.sid, f.aid)]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.find(result => result.status === 'rejected').reason.status, 409);
  assert.equal(f.emails.length, 1);
  assert.equal(f.rows.survey_invitations.length, 1);
});

test('survey email escapes untrusted titles and explains public link scope', () => {
  const email = surveyInvitationEmail('https://example.com/survey-invitations#token=abc', '<img src=x onerror=alert(1)>');
  assert.ok(email.html.includes('&lt;img'));
  assert.ok(!email.html.includes('<img src=x'));
  assert.match(email.text, /No login is required/);
  assert.match(email.text, /30 days/);
});

test('saved status includes responses without invitations', async () => {
  const f = fixture();
  f.rows.survey_responses.push({ surveyId: f.survey._id, authId: f.account._id, email: f.account.email, updatedAt: new Date() });
  const rows = await f.service.list(f.sid);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'submitted');
  assert.equal(rows[0].sentAt, null);
  assert.ok(rows[0].submittedAt);
  assert.equal((await f.service.send(f.sid, f.aid)).status, 'submitted');
  assert.equal(f.emails.length, 0);
});

test('expired links remain excluded until an explicit resend is requested', async () => {
  const f = fixture(); await f.service.send(f.sid, f.aid);
  f.advance(31 * 86400000);
  const status = (await f.service.list(f.sid))[0];
  assert.equal(status.status, 'sent');
  assert.equal(canInviteRecipient(status), false);
  assert.equal((await f.service.send(f.sid, f.aid)).status, 'skipped');
  assert.equal(f.emails.length, 1);
  assert.equal((await f.service.send(f.sid, f.aid, { resend: true })).status, 'sent');
  assert.equal(f.emails.length, 2);
});

test('failed resend retains the previous link and sent history, preventing an automatic duplicate', async () => {
  const f = fixture(); await f.service.send(f.sid, f.aid);
  const previousToken = f.token();
  const previousSent = (await f.service.list(f.sid))[0].sentAt;
  f.failDelivery();
  assert.equal((await f.service.send(f.sid, f.aid, { resend: true })).status, 'failed');
  assert.equal((await f.service.open(previousToken)).submitted, false);
  const row = (await f.service.list(f.sid))[0];
  assert.equal(+row.sentAt, +previousSent);
  assert.equal(row.delivery, 'failed');
  assert.equal(recipientStatus(row), 'sent');
  assert.equal(canInviteRecipient(row), false);
  assert.equal((await f.service.send(f.sid, f.aid)).status, 'skipped');
  assert.equal(f.emails.length, 2);
});

test('recipient labels and eligibility distinguish unsent, pending response, completed and unknown delivery', () => {
  assert.equal(recipientStatusLabel(), 'Not sent');
  assert.equal(recipientStatusLabel({ status: 'sent' }), 'Link sent · No response');
  assert.equal(recipientStatusLabel({ status: 'submitted' }), 'Responded');
  for (const row of [{ status: 'sent' }, { status: 'skipped' }, { status: 'submitted' }, { status: 'failed', sentAt: new Date() }]) {
    assert.equal(canInviteRecipient(row), false);
    assert.equal(canInviteRecipient(row, true), true);
  }
  for (const row of [undefined, { status: 'failed' }]) assert.equal(canInviteRecipient(row), true);
  for (const row of [{ status: 'sending' }, { status: 'error' }]) {
    assert.equal(canInviteRecipient(row), false);
    assert.equal(canInviteRecipient(row, true), false);
  }
});
