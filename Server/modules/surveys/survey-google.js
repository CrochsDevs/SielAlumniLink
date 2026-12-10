import { createHash, createHmac, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { ObjectId } from 'mongodb';
import { frontendOrigin } from '../../config/frontend-origin.js';
import { sessionCookieOptions } from '../../config/session-cookie.js';
import { activeAccount } from '../auth/session-token.js';
import { authEmail } from '../auth/auth.validation.js';
import { identityAnswers } from '../../../Shared/survey-journey.js';
import { normalizeSurveyAnswers } from './survey-questions.js';

const callbackPath = '/api/surveys/share/google/callback';
const stateCookie = 'survey_google_state';
const stateLifetime = 10 * 60;
const sessionLifetime = 2 * 60 * 60;
const validId = value => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const digest = value => createHash('sha256').update(value).digest('base64url');
const handle = operation => async (req, res) => {
  try { await operation(req, res); }
  catch (error) { res.status(error.status || 500).json({ success: false, message: error.status ? error.message : 'Unable to process this shared survey.' }); }
};

export function googleSurveyConfig(env) {
  const { GOOGLE_SURVEY_CLIENT_ID: clientId, GOOGLE_SURVEY_CLIENT_SECRET: secret, JWT_SECRET: signingKey } = env;
  if (!clientId || !secret || !signingKey) return null;
  const production = env.NODE_ENV === 'production' || env.RENDER === 'true';
  try {
    const redirect = new URL(env.GOOGLE_SURVEY_REDIRECT_URI || (production ? '' : `http://localhost:3002${callbackPath}`));
    if (redirect.pathname !== callbackPath || redirect.search || redirect.hash || redirect.username || redirect.password ||
        (redirect.protocol !== 'https:' && (production || redirect.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(redirect.hostname)))) return null;
    return { clientId, secret, redirect: redirect.href, secure: redirect.protocol === 'https:', key: createHmac('sha256', signingKey).update('survey-google').digest() };
  } catch { return null; }
}

const sign = (config, kind, payload, seconds) => jwt.sign(payload, config.key, {
  algorithm: 'HS256', issuer: 'alumnilink-survey', audience: kind, expiresIn: seconds,
});
const read = (config, kind, token) => {
  if (!config || !token) return null;
  try { return jwt.verify(token, config.key, { algorithms: ['HS256'], issuer: 'alumnilink-survey', audience: kind }); }
  catch { return null; }
};
const sessionCookie = id => `survey_google_${id}`;
const stateOptions = config => ({ httpOnly: true, sameSite: 'lax', secure: config.secure, path: callbackPath });

export function createGoogleSurveyHandlers({ db, env = process.env, fetcher = fetch }) {
  const surveys = db.collection('surveys');
  const responses = db.collection('survey_responses');
  let indexes;
  const ensureUniqueResponses = () => indexes ||= responses.createIndex({ surveyId: 1, authId: 1 }, { unique: true })
    .catch(error => { indexes = null; throw error; });
  async function activeSurvey(id) {
    const survey = validId(id) && await surveys.findOne({ _id: new ObjectId(id) });
    if (!survey?.isActive) fail(404, 'This survey is unavailable or no longer accepting responses.');
    return survey;
  }
  async function responseFilter(survey, identity) {
    const account = identity.authoritative && await db.collection('auth').findOne({ email: identity.email }, {
      projection: { _id: 1, role: 1, disabledAt: 1, sourceIsActive: 1, sourceDeletedAt: 1 },
    });
    return { surveyId: survey._id, authId: account?.role === 'alumni' && activeAccount(account) ? account._id : `google:${identity.sub}` };
  }
  async function exchange(config, code, verifier) {
    const result = await fetcher('https://oauth2.googleapis.com/token', {
      method: 'POST', signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({ code, grant_type: 'authorization_code', client_id: config.clientId,
        client_secret: config.secret, redirect_uri: config.redirect, code_verifier: verifier }),
    });
    if (!result.ok) throw new Error('Unable to exchange Google authorization code');
    const { access_token: accessToken } = await result.json();
    if (typeof accessToken !== 'string' || !accessToken) throw new Error('Missing Google access token');
    const info = await fetcher('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(10000),
    });
    if (!info.ok) throw new Error('Unable to verify Google account');
    const user = await info.json();
    const email = authEmail(user.email)?.toLowerCase();
    if (!email || user.email_verified !== true || typeof user.sub !== 'string' || !user.sub || user.sub.length > 255) {
      throw new Error('Google account email is not verified');
    }
    return { sub: user.sub, email, authoritative: email.endsWith('@gmail.com') || !!user.hd };
  }

  return {
    start: handle(async (req, res) => {
      const survey = await activeSurvey(req.params.id);
      const config = googleSurveyConfig(env);
      if (!config) fail(503, 'Google sign-in is unavailable for this survey.');
      const id = String(survey._id);
      const state = randomBytes(32).toString('base64url');
      const verifier = randomBytes(32).toString('base64url');
      const origin = frontendOrigin(env, req.query.origin);
      res.cookie(stateCookie, sign(config, 'survey-state', { id, state, verifier, origin }, stateLifetime),
        { ...stateOptions(config), maxAge: stateLifetime * 1000 });
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.search = new URLSearchParams({ client_id: config.clientId, redirect_uri: config.redirect, response_type: 'code',
        scope: 'openid email', state, code_challenge: digest(verifier), code_challenge_method: 'S256', prompt: 'select_account' });
      res.redirect(url.href);
    }),
    callback: handle(async (req, res) => {
      const config = googleSurveyConfig(env);
      const claims = read(config, 'survey-state', req.cookies?.[stateCookie]);
      if (!claims || !validId(claims.id) || claims.state !== req.query.state) fail(400, 'This sign-in request expired. Open the shared survey link again.');
      res.clearCookie(stateCookie, stateOptions(config));
      const url = new URL(`/survey-share/${claims.id}`, frontendOrigin(env, claims.origin));
      try {
        if (typeof req.query.code !== 'string' || !req.query.code) throw new Error('Sign-in was cancelled');
        const identity = await exchange(config, req.query.code, claims.verifier);
        res.cookie(sessionCookie(claims.id), sign(config, 'survey-session', { ...identity, id: claims.id }, sessionLifetime), {
          ...sessionCookieOptions({ persistent: false }), path: `/api/surveys/share/${claims.id}`, maxAge: sessionLifetime * 1000,
        });
      } catch { url.searchParams.set('signin', 'failed'); }
      res.redirect(url.href);
    }),
    open: handle(async (req, res) => {
      const survey = await activeSurvey(req.params.id);
      const id = String(survey._id);
      const config = googleSurveyConfig(env);
      const identity = read(config, 'survey-session', req.cookies?.[sessionCookie(id)]);
      const preview = { _id: id, title: survey.title, description: survey.description };
      if (identity?.id !== id) return res.json({ success: true, data: { survey: preview, signInRequired: true, googleAvailable: !!config } });
      const submitted = !!await responses.findOne(await responseFilter(survey, identity), { projection: { _id: 1 } });
      res.json({ success: true, data: { survey: { ...preview, questions: survey.questions }, email: identity.email, submitted } });
    }),
    submit: handle(async (req, res) => {
      const survey = await activeSurvey(req.params.id);
      const id = String(survey._id);
      const identity = read(googleSurveyConfig(env), 'survey-session', req.cookies?.[sessionCookie(id)]);
      if (identity?.id !== id) fail(401, 'Sign in with Google before submitting this survey.');
      if (!Array.isArray(req.body?.answers)) fail(400, 'Please provide answers.');
      const answers = normalizeSurveyAnswers(survey.questions, identityAnswers(survey.questions, req.body.answers, identity.email));
      const filter = await responseFilter(survey, identity);
      await ensureUniqueResponses();
      const now = new Date();
      try {
        await responses.updateOne(filter, { $setOnInsert: { ...filter, answers, email: identity.email, createdAt: now, updatedAt: now } }, { upsert: true });
      } catch (error) { if (error.code !== 11000) throw error; }
      res.json({ success: true, data: { submitted: true } });
    }),
  };
}
