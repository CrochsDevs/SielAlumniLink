import { createHash } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { fail } from '../development/development.policy.js';
import { createCertificateService } from '../development/certificates.service.js';
import { meetingAccessWindow } from '../meetings/meetings.policy.js';

export const registrationId = (eventId, authId) => createHash('sha256').update(JSON.stringify([String(eventId).toLowerCase(), String(authId)])).digest('hex');
const adminOnly = user => { if (user.role !== 'admin') fail(403, 'Only administrators can manage attendance'); };

export function registrationWindow(event, meeting, now = Date.now()) {
  const limited = event.registrationLimited === true;
  const opensAt = limited ? event.registrationOpensAt || null : null;
  const explicitClose = limited ? event.registrationClosesAt : null;
  const activityEnd = event.endAt || event.startAt;
  const closesAt = explicitClose && new Date(explicitClose) < new Date(activityEnd) ? explicitClose : activityEnd;
  const state = meeting?.state === 'ended' || now >= new Date(closesAt).getTime() ? 'closed' : opensAt && now < new Date(opensAt).getTime() ? 'upcoming' : 'open';
  return { state, limited, opensAt, closesAt };
}

export function createActivityService(db, { now = () => Date.now() } = {}) {
  const events = db.collection('events'), registrations = db.collection('event_registrations'), sessions = db.collection('event_meetings');
  const certificates = createCertificateService(db);
  const eventFor = async (user, id) => {
    if (!ObjectId.isValid(String(id))) fail(404, 'Activity not found');
    const event = await events.findOne({ _id: new ObjectId(String(id)) });
    if (!event || event.calendarDeleted || (user.role !== 'admin' && !event.isActive)) fail(404, 'Activity not found');
    return event;
  };
  const registrationFor = (user, id) => registrations.findOne({ _id: registrationId(id, user._id) });
  const present = (user, event, registration) => {
    const { googleMeetUrl, calendarRevision, calendarLock, calendarLockUntil, calendarSyncAt, calendarEventId, calendarDeleted, ...activity } = event;
    const admin = user.role === 'admin';
    const online = event.deliveryMode === 'online';
    const meetingAccess = online ? meetingAccessWindow(event, null, now()) : null;
    return {
      ...activity,
      location: registration || admin ? event.location || '' : '',
      registered: !!registration,
      registration: registration && { ...registration, evaluationAnswers: undefined },
      registrationWindow: registrationWindow(event, null, now()),
      meetingAccess,
      googleMeetUrl: online && event.isActive && (admin || (registration && meetingAccess.state === 'open')) ? googleMeetUrl || null : null,
      ...(admin && { calendarSyncPending: !!calendarSyncAt }),
      hasStarted: now() >= new Date(event.startAt).getTime(),
      hasEnded: now() >= new Date(event.endAt || event.startAt).getTime(),
    };
  };
  const details = async (user, id) => {
    const event = await eventFor(user, id), registration = await registrationFor(user, id);
    if (user.role !== 'admin' && !registration) fail(403, 'Register for this activity from the Events page first');
    return present(user, event, registration);
  };
  return {
    eventFor, registrationFor, details,
    async listPublic() {
      const published = await events.find({ isActive: true, calendarDeleted: { $ne: true } })
        .sort({ startAt: -1, _id: -1 }).toArray();
      return published.map(({ _id, title, description, descriptionFormat, activityType, deliveryMode, organizer, startAt, endAt }) => ({
        _id, title, description, descriptionFormat, activityType, deliveryMode, organizer, startAt, endAt,
      }));
    },
    async list(user, { all = false } = {}) {
      const list = await events.find(user.role === 'admin' && all ? {} : { isActive: true }).sort({ createdAt: -1, _id: -1 }).toArray();
      const mine = await registrations.find({ authId: String(user._id) }).toArray();
      const byEvent = new Map(mine.map(registration => [registration.eventId, registration]));
      return list.filter(event => !event.calendarDeleted).map(event => present(user, event, byEvent.get(String(event._id)) || null));
    },
    async register(user, id) {
      if (!['student', 'alumni'].includes(user.role)) fail(403, 'Only students and alumni can register');
      const event = await eventFor(user, id);
      const existing = await registrationFor(user, id);
      // A retry after the deadline still returns the original registration.
      if (existing) return existing;
      const window = registrationWindow(event, null, now());
      if (window.state === 'upcoming') fail(400, 'Registration has not opened yet');
      if (window.state === 'closed') fail(400, 'Registration has closed for this activity');
      const profile = await db.collection('users').findOne({ $or: [{ authId: String(user._id) }, { authId: user._id }, { email: user.email }] });
      const doc = { _id: registrationId(id, user._id), eventId: String(event._id), authId: String(user._id), name: profile?.name || user.email, email: user.email, registeredAt: new Date(now()), attendedSeconds: 0 };
      try { await registrations.insertOne(doc); } catch (error) { if (error.code !== 11000) throw error; }
      return registrationFor(user, id);
    },
    async roster(user, id) {
      adminOnly(user); await eventFor(user, id);
      return registrations.find({ eventId: String(id) }, { projection: { evaluationAnswers: 0 } }).sort({ registeredAt: 1 }).toArray();
    },
    async checkIn(user, id, authId) {
      adminOnly(user);
      const event = await eventFor(user, id);
      const online = event.deliveryMode === 'online';
      if (new Date(event.startAt).getTime() > now()) fail(400, 'This activity has not started yet');
      const registration = await registrations.findOne({ _id: registrationId(id, authId) });
      if (!registration) fail(403, 'Only registered participants can be checked in');
      const date = new Date(event.startAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
      const field = online ? 'onlineConfirmedAt' : 'onsiteCheckedInAt';
      if (registration[field] || (online && registration.attendedSeconds > 0 && registration.attendanceId)) return registration;
      const record = new ObjectId(registration._id.slice(0, 24));
      const source = online ? 'Google Meet attendance confirmed by admin' : 'On-site attendance check-in';
      await db.collection('student_event_attendance').updateOne({ _id: record }, { $setOnInsert: { authId: String(authId), eventId: String(event._id), title: event.title, date, activityType: event.activityType || 'event', organizer: event.organizer || 'SielAlumni', source, recordedAt: new Date(now()) } }, { upsert: true });
      await registrations.updateOne({ _id: registration._id, [field]: { $exists: false } }, { $set: { [field]: new Date(now()), checkedInBy: String(user._id), attendanceId: String(record) } });
      return registrations.findOne({ _id: registration._id });
    },
    certifyOnsite: certifyParticipation,
    certifyParticipation,
  };

  async function certifyParticipation(user, id, authId) {
    adminOnly(user);
    const event = await eventFor(user, id);
    const registration = await registrations.findOne({ _id: registrationId(id, authId) });
    const online = event.deliveryMode === 'online';
    const legacy = online && registration?.attendedSeconds > 0 && !registration.onlineConfirmedAt;
    const ended = now() >= new Date(event.endAt || event.startAt).getTime()
      || (legacy && (await sessions.findOne({ _id: String(event._id) }))?.state === 'ended');
    if (!ended) fail(400, 'Wait for this activity to end before confirming participation');
    const attended = online ? registration?.onlineConfirmedAt || legacy : registration?.onsiteCheckedInAt;
    if (!attended || !registration?.attendanceId) fail(400, 'Record attendance before issuing a certificate');
    const record = await db.collection('student_event_attendance').findOne({
      _id: new ObjectId(registration.attendanceId),
      eventId: String(event._id),
      authId: String(authId),
    });
    if (!record) fail(404, 'Attendance record not found');
    return certificates.confirm(user, String(record._id), { type: record.activityType || 'event', organizer: record.organizer || 'SielAlumni', completed: true });
  }
}
