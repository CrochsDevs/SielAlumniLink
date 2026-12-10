import { createHash, randomBytes } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { authEmail } from '../auth/auth.validation.js';
import { activeAccount } from '../auth/session-token.js';
import { normalizeSurveyAnswers } from './survey-questions.js';
import { identityAnswers } from '../../../Shared/survey-journey.js';

const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const objectId = value => {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) fail(400, 'Invalid recipient or survey');
  return new ObjectId(value);
};
const digest = token => createHash('sha256').update(token).digest('hex');
const publicSurvey = survey => ({ _id: survey._id, title: survey.title, description: survey.description, questions: survey.questions });
const deliveryMessages = new Map([
  ['EIPNOTALLOWED', 'Brevo blocked this server’s IP address. Authorize it in Brevo Security and retry.'],
  ['EAUTH', 'The email provider denied access. Check the server’s email credentials and permissions.'],
  ['ECONFIG', 'The server’s email provider is missing required settings.'],
  ['ERATELIMIT', 'The email provider is rate limiting requests. Wait before retrying.'],
  ['EPROVIDER', 'The email provider returned a temporary error. Try again later.'],
  ['EREQUEST', 'The email provider rejected the request. Check the sender configuration.'],
]);
const deliveryMessage = code => deliveryMessages.get(code) || 'Delivery reason unavailable. Check the server’s email configuration and logs before retrying.';

export function createSurveyInvitations({ db, sendEmail, frontendUrl, now = () => new Date() }) {
  const invitations = db.collection('survey_invitations');
  const responses = db.collection('survey_responses');
  let indexes;
  const ensureIndexes = () => indexes ||= Promise.all([
    invitations.createIndex({ tokenHash: 1 }, { unique: true, sparse: true }),
    responses.createIndex({ surveyId: 1, authId: 1 }, { unique: true }),
  ]).catch(error => { indexes = null; throw error; });
  const surveyFor = async id => {
    const survey = await db.collection('surveys').findOne({ _id: objectId(id) });
    if (!survey) fail(404, 'Survey not found');
    if (!survey.isActive) fail(403, 'This survey is no longer accepting responses');
    return survey;
  };
  const recipientFor = async id => {
    const account = await db.collection('auth').findOne({ _id: objectId(id) });
    if (!account || account.role !== 'alumni' || !activeAccount(account) || !authEmail(account.email)) {
      fail(400, 'Recipient must be an active alumni account with a valid email');
    }
    return account;
  };
  const invitationFor = async token => {
    if (typeof token !== 'string' || !/^[a-f\d]{64}$/.test(token)) fail(404, 'This survey link is invalid or has expired');
    const invitation = await invitations.findOne({ tokenHash: digest(token) });
    if (!invitation || invitation.expiresAt <= now()) fail(404, 'This survey link is invalid or has expired');
    const survey = await surveyFor(String(invitation.surveyId));
    const account = await recipientFor(String(invitation.authId));
    if (account.email.trim().toLowerCase() !== invitation.email) fail(403, 'This invitation is no longer valid. Please request a new link.');
    return { invitation, survey };
  };

  return {
    async list(surveyId) {
      const sid = objectId(surveyId);
      const [sent, submitted] = await Promise.all([
        invitations.find({ surveyId: sid }, { projection: { tokenHash: 0 } }).toArray(),
        responses.find({ surveyId: sid }, { projection: { authId: 1, email: 1, updatedAt: 1 } }).toArray(),
      ]);
      const byAccount = new Map(submitted.map(row => [String(row.authId), row.updatedAt]));
      const result = sent.map(row => ({ authId: String(row.authId), email: row.email,
        status: byAccount.has(String(row.authId)) ? 'submitted' : row.delivery,
        delivery: row.delivery, sentAt: row.sentAt, expiresAt: row.expiresAt,
        ...(row.delivery === 'failed' ? { message: deliveryMessage(row.deliveryCode) } : {}),
        submittedAt: byAccount.get(String(row.authId)) || null }));
      const invited = new Set(result.map(row => row.authId));
      for (const row of submitted) {
        if (!invited.has(String(row.authId))) result.push({ authId: String(row.authId), email: row.email,
          status: 'submitted', delivery: null, sentAt: null, expiresAt: null, submittedAt: row.updatedAt });
      }
      return result;
    },
    async send(surveyId, authId, { resend = false, origin } = {}) {
      const survey = await surveyFor(surveyId);
      const account = await recipientFor(authId);
      await ensureIndexes();
      const _id = `${survey._id}:${account._id}`;
      const existing = await invitations.findOne({ _id });
      const response = await responses.findOne({ surveyId: survey._id, authId: account._id });
      if (!resend && response) return { authId, status: 'submitted', submittedAt: response.updatedAt, sentAt: existing?.sentAt || null };
      // Expiry and a failed resend do not erase the fact that a link was sent.
      if (!resend && (existing?.sentAt || existing?.delivery === 'sent')) return { authId, status: 'skipped', sentAt: existing.sentAt, expiresAt: existing.expiresAt };
      const token = randomBytes(32).toString('hex');
      const tokenHash = digest(token);
      const time = now();
      const expiresAt = new Date(+time + 30 * 24 * 60 * 60 * 1000);
      // One leased record per survey/account prevents concurrent duplicate emails.
      try {
        const claimed = await invitations.findOneAndUpdate(
          { _id, ...(!resend ? { sentAt: null } : {}), $or: [{ sendingUntil: { $lte: time } }, { sendingUntil: null }] },
          { $set: { surveyId: survey._id, authId: account._id, email: account.email.trim().toLowerCase(),
            tokenHash, expiresAt, delivery: 'sending', submittedAt: null,
            sendingUntil: new Date(+time + 60000) } },
          { upsert: true, returnDocument: 'after' },
        );
        if (!claimed) fail(409, 'An invitation is already being sent. Please wait.');
      } catch (error) {
        if (error.code === 11000) fail(409, 'An invitation is already being sent. Please wait.');
        throw error;
      }
      let accepted = false;
      let deliveryCode;
      try {
        const url = `${frontendUrl(origin)}/survey-invitations#token=${token}`;
        accepted = (await sendEmail(account.email, url, survey.title, {
          onDelivery: result => { deliveryCode = result.deliveryCode; },
        }))?.success === true;
      } finally {
        await invitations.updateOne({ _id, tokenHash }, { $set: {
          delivery: accepted ? 'sent' : 'failed', sendingUntil: null,
          deliveryCode: accepted ? null : deliveryCode || null,
          // Keep the last delivered link usable if its replacement fails.
          ...(!accepted && existing?.tokenHash ? { tokenHash: existing.tokenHash,
            expiresAt: existing.expiresAt, email: existing.email, submittedAt: existing.submittedAt || null } : {}),
          ...(accepted ? { sentAt: now() } : {}),
        } });
      }
      return { authId, status: accepted ? 'sent' : 'failed',
        delivery: accepted ? 'sent' : 'failed', message: accepted ? null : deliveryMessage(deliveryCode),
        expiresAt: accepted ? expiresAt : existing?.expiresAt || expiresAt,
        sentAt: accepted ? now() : existing?.sentAt || null,
        submittedAt: response?.updatedAt || null };
    },
    async open(token) {
      const { invitation, survey } = await invitationFor(token);
      return { survey: publicSurvey(survey), submitted: !!invitation.submittedAt };
    },
    async submit(token, email, answers) {
      const { invitation, survey } = await invitationFor(token);
      if (!authEmail(email) || email.trim().toLowerCase() !== invitation.email) fail(400, 'Enter the same email address that received this invitation');
      if (!Array.isArray(answers)) fail(400, 'Please provide answers');
      const normalized = normalizeSurveyAnswers(survey.questions, identityAnswers(survey.questions, answers, invitation.email));
      await ensureIndexes();
      const time = now();
      const claimed = await invitations.updateOne(
        { _id: invitation._id, tokenHash: invitation.tokenHash, submittedAt: null },
        { $set: { submittedAt: time } },
      );
      if (!claimed.modifiedCount) fail(409, 'Your response has already been recorded');
      try {
        await responses.updateOne({ surveyId: survey._id, authId: invitation.authId }, {
          $set: { answers: normalized, email: invitation.email, updatedAt: time },
          $setOnInsert: { surveyId: survey._id, authId: invitation.authId, createdAt: time },
        }, { upsert: true });
      } catch (error) {
        await invitations.updateOne({ _id: invitation._id, tokenHash: invitation.tokenHash, submittedAt: time }, { $set: { submittedAt: null } });
        throw error;
      }
      return { submitted: true };
    },
  };
}
