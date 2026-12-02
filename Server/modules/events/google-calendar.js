import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { client } from '../../config/db.js';
import { fail } from '../development/development.policy.js';

const db = client.db('SielAlumni');
const settings = db.collection('google_calendar_settings');
const attempts = db.collection('google_calendar_oauth_attempts');
const events = db.collection('events');
const scope = 'https://www.googleapis.com/auth/calendar.events.owned';
const digest = value => createHash('sha256').update(value).digest();
const settingsId = 'school-calendar';
const timeZone = 'Asia/Manila';

function config() {
  const { GOOGLE_CALENDAR_ID: calendarId, GOOGLE_CALENDAR_CLIENT_ID: clientId,
    GOOGLE_CALENDAR_CLIENT_SECRET: secret, GOOGLE_CALENDAR_REDIRECT_URI: redirectUri,
    GOOGLE_CALENDAR_TOKEN_KEY: key } = process.env;
  if (!calendarId || !clientId || !secret || !redirectUri || !/^[a-f0-9]{64}$/i.test(key || '')) return null;
  return { calendarId, clientId, secret, redirectUri, key: Buffer.from(key, 'hex') };
}

function encrypt(token, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

function decrypt(value, key) {
  const data = Buffer.from(value, 'base64');
  const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString('utf8');
}

async function request(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(10000) });
  if (!response.ok) {
    const error = new Error('Google Calendar request failed');
    error.googleStatus = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

const tokenRequest = (cfg, fields) => request('https://oauth2.googleapis.com/token', {
  method: 'POST',
  body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.secret, ...fields }),
});

const calendarRequest = (cfg, accessToken) => (path, method = 'GET', body) =>
  request(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cfg.calendarId)}/events${path}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export async function googleCalendarStatus() {
  const cfg = config();
  const saved = cfg && await settings.findOne({ _id: settingsId, calendarId: cfg.calendarId });
  return { configured: !!cfg, connected: !!saved && !saved.reconnect };
}

export async function beginGoogleCalendar(user) {
  const cfg = config();
  if (!cfg) fail(503, 'Google Calendar is not configured on the server');
  const saved = await settings.findOne({ _id: settingsId });
  if (saved && saved.calendarId !== cfg.calendarId) fail(409, 'Restore the previously connected calendar ID before reconnecting');
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  await attempts.insertOne({
    _id: digest(state).toString('hex'),
    authId: String(user._id),
    verifier,
    expiresAt: new Date(Date.now() + 10 * 60000),
  });
  const query = new URLSearchParams({
    client_id: cfg.clientId, redirect_uri: cfg.redirectUri, response_type: 'code',
    scope, state, access_type: 'offline', prompt: 'consent',
    code_challenge: digest(verifier).toString('base64url'), code_challenge_method: 'S256',
  });
  return { url: `https://accounts.google.com/o/oauth2/v2/auth?${query}` };
}

export async function finishGoogleCalendar(user, { code, state }) {
  const cfg = config();
  if (!cfg) fail(503, 'Google Calendar is not configured on the server');
  if (typeof code !== 'string' || !code || code.length > 2048 || typeof state !== 'string' || !/^[\w-]{43}$/.test(state)) fail(400, 'Start a new Google Calendar connection');
  const attempt = await attempts.findOneAndDelete({
    _id: digest(state).toString('hex'),
    authId: String(user._id),
    expiresAt: { $gt: new Date() },
  });
  if (!attempt) fail(400, 'The Google Calendar connection expired. Start again.');
  let tokens, access;
  try {
    tokens = await tokenRequest(cfg, {
      code, redirect_uri: cfg.redirectUri, code_verifier: attempt.verifier, grant_type: 'authorization_code',
    });
    access = await calendarRequest(cfg, tokens.access_token)('?maxResults=1');
  } catch {
    fail(400, 'Google could not authorize this calendar. Sign in as the owner of the configured calendar.');
  }
  if (access.accessRole !== 'owner' || !tokens.refresh_token) fail(400, 'Authorize with the Google account that owns the configured calendar');
  await settings.updateOne({ _id: settingsId }, { $set: {
    calendarId: cfg.calendarId,
    refreshToken: encrypt(tokens.refresh_token, cfg.key),
    reconnect: false,
  } }, { upsert: true });
  await events.updateMany({
    isActive: true,
    calendarEventId: { $exists: false },
    $or: [{ endAt: { $gte: new Date() } }, { startAt: { $gte: new Date() } }],
  }, { $set: { calendarRevision: randomUUID(), calendarSyncAt: new Date() } });
  return { configured: true, connected: true };
}

export function googleMeetLink(value) {
  return typeof value === 'string' && /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(value) ? value : null;
}

function eventPayload(event, existing, id) {
  const start = new Date(event.startAt);
  const end = new Date(event.endAt || start.getTime() + 3600000);
  const body = {
    summary: event.title,
    start: { dateTime: start.toISOString(), timeZone },
    end: { dateTime: end.toISOString(), timeZone },
  };
  if (event.deliveryMode === 'online') {
    if (!googleMeetLink(existing?.hangoutLink) && existing?.conferenceData?.createRequest?.status?.statusCode !== 'pending') {
      body.conferenceData = {
        createRequest: { requestId: randomUUID(), conferenceSolutionKey: { type: 'hangoutsMeet' } },
      };
    }
  } else if (existing?.conferenceData) {
    body.conferenceData = null;
  }
  if (!existing) body.id = id;
  return body;
}

async function syncEvent(event, google) {
  const claim = { _id: event._id, calendarLock: event.calendarLock };
  const revision = { ...claim, calendarRevision: event.calendarRevision };
  const id = event.calendarEventId || randomUUID().replaceAll('-', '');
  const path = `/${id}?conferenceDataVersion=1&sendUpdates=none`;
  if (!event.isActive) {
    if (event.calendarEventId) {
      try { await google(path, 'DELETE'); }
      catch (error) { if (![404, 410].includes(error.googleStatus)) throw error; }
      await events.updateOne(claim, { $unset: { calendarEventId: '', googleMeetUrl: '' } });
    }
    if (event.calendarDeleted) await events.deleteOne(revision);
    else await events.updateOne(revision, { $unset: { calendarSyncAt: '' } });
    return;
  }
  if (!event.calendarEventId) await events.updateOne(claim, { $set: { calendarEventId: id } });
  let existing;
  try { existing = await google(`/${id}`); }
  catch (error) {
    if (![404, 410].includes(error.googleStatus)) throw error;
    if (error.googleStatus === 410) existing = { status: 'cancelled' };
  }
  if (existing?.status === 'cancelled') {
    await events.updateOne(claim, { $unset: { calendarEventId: '', googleMeetUrl: '' } });
    return;
  }
  let synced;
  try {
    const body = eventPayload(event, existing, id);
    synced = existing
      ? await google(path, 'PATCH', body)
      : await google('?conferenceDataVersion=1&sendUpdates=none', 'POST', body);
  } catch (error) {
    if (error.googleStatus !== 409) throw error;
    const found = await google(`/${id}`).catch(err => {
      if (err.googleStatus !== 410) throw err;
      return { status: 'cancelled' };
    });
    if (found.status === 'cancelled') {
      await events.updateOne(claim, { $unset: { calendarEventId: '', googleMeetUrl: '' } });
    }
    return;
  }
  const meetUrl = event.deliveryMode === 'online'
    ? googleMeetLink(synced.hangoutLink || synced.conferenceData?.entryPoints?.find(point => point.entryPointType === 'video')?.uri)
    : null;
  const pending = event.deliveryMode === 'online' && !meetUrl;
  const update = { $set: { googleMeetUrl: meetUrl } };
  if (pending) {
    const delay = synced.conferenceData?.createRequest?.status?.statusCode === 'pending' ? 5000 : 60000;
    update.$set.calendarSyncAt = new Date(Date.now() + delay);
  } else update.$unset = { calendarSyncAt: '' };
  await events.updateOne(revision, update);
}

export async function startGoogleCalendarSync() {
  if (!config()) return;
  await attempts.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await events.createIndex({ calendarSyncAt: 1 }, { sparse: true });
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const cfg = config();
      const saved = await settings.findOne({ _id: settingsId, calendarId: cfg.calendarId, reconnect: false });
      if (!saved || !await events.findOne({ calendarSyncAt: { $lte: new Date() } }, { projection: { _id: 1 } })) return;
      let tokens;
      try {
        tokens = await tokenRequest(cfg, { refresh_token: decrypt(saved.refreshToken, cfg.key), grant_type: 'refresh_token' });
      } catch (error) {
        if ([400, 401].includes(error.googleStatus)) await settings.updateOne({ _id: settingsId, refreshToken: saved.refreshToken }, { $set: { reconnect: true } });
        throw error;
      }
      const google = calendarRequest(cfg, tokens.access_token);
      for (let count = 0; count < 10; count++) {
        const event = await events.findOneAndUpdate({
          calendarSyncAt: { $lte: new Date() },
          $or: [{ calendarLockUntil: { $exists: false } }, { calendarLockUntil: { $lte: new Date() } }],
        }, { $set: { calendarLock: randomUUID(), calendarLockUntil: new Date(Date.now() + 120000) } },
        { sort: { calendarSyncAt: 1 }, returnDocument: 'after' });
        if (!event) break;
        const claim = { _id: event._id, calendarLock: event.calendarLock };
        try { await syncEvent(event, google); }
        catch (error) {
          await events.updateOne({ ...claim, calendarRevision: event.calendarRevision }, { $set: { calendarSyncAt: new Date(Date.now() + 60000) } });
          console.warn('Google Calendar event sync will retry', error.googleStatus || error.name);
        } finally {
          await events.updateOne(claim, { $unset: { calendarLock: '', calendarLockUntil: '' } });
        }
      }
    } catch (error) {
      console.warn('Google Calendar sync unavailable', error.googleStatus || error.name);
    } finally {
      running = false;
    }
  };
  setInterval(tick, 5000).unref();
  void tick();
}
