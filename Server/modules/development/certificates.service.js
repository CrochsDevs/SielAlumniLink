import { createHash } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { fail, pastDate, text } from '../development/development.policy.js';
import { activityHasEnded } from '../events/evaluations.service.js';

const types = ['event', 'training', 'seminar'];
const ids = value => ObjectId.isValid(String(value)) ? [String(value), new ObjectId(String(value))] : [String(value)];
const dayInManila = value => new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
// Keep legacy certificates consistent with the current CLSU numbering format.
const formatCertificate = certificate => ({ ...certificate, certificateNumber: certificate.certificateNumber?.replace(/^SL-/, 'CLSU-') });
export function validateParticipation(input) {
  if (!types.includes(input.type)) fail(400, 'Choose event, training, or seminar');
  if (input.completed !== true) fail(400, 'Confirm completed participation before issuing a certificate');
  return { type: input.type, title: text(input.title, 'Activity title', 300, true), date: pastDate(input.date, 'Participation date'), organizer: text(input.organizer, 'Organizer', 200, true) };
}

export function createCertificateService(db) {
  const certificates = db.collection('digital_certificates');
  const attendance = db.collection('student_event_attendance');
  const registrations = db.collection('event_registrations');
  const evaluations = db.collection('event_evaluations');
  const adminOnly = user => { if (user.role !== 'admin') fail(403, 'Only administrators can confirm participation'); };
  const accountFor = id => db.collection('auth').findOne({ _id: { $in: ids(id) }, role: { $in: ['student', 'alumni'] } });
  const profileFor = account => db.collection('users').findOne({ $or: [{ authId: { $in: ids(account._id) } }, { email: account.email }] });
  const profilesFor = async accounts => {
    if (!accounts.length) return new Map();
    const profiles = await db.collection('users').find({ $or: [
      { authId: { $in: accounts.flatMap(account => ids(account._id)) } },
      { email: { $in: accounts.map(account => account.email).filter(Boolean) } },
    ] }, { projection: { authId: 1, email: 1, name: 1, program: 1 } }).toArray();
    const byId = new Map(), byEmail = new Map();
    for (const profile of profiles) {
      if (profile.authId && !byId.has(String(profile.authId))) byId.set(String(profile.authId), profile);
      if (profile.email && !byEmail.has(profile.email)) byEmail.set(profile.email, profile);
    }
    return new Map(accounts.map(account => [String(account._id), byId.get(String(account._id)) || byEmail.get(account.email)]));
  };
  const listMine = async user => (await certificates.find({ studentAuthId: String(user._id) }).sort({ issuedAt: -1 }).toArray()).map(formatCertificate);
  const issue = async (admin, studentId, input, existingAttendance = null) => {
    adminOnly(admin);
    if (!ObjectId.isValid(String(studentId))) fail(400, 'Choose a valid student');
    const account = await accountFor(studentId);
    if (!account) fail(404, 'Student account not found');
    const profile = await profileFor(account);
    const recipientName = text(profile?.name, 'Student profile name', 200, true);
    let source = '';
    let draft = input;
    let registration;
    if (input.eventId) {
      if (!ObjectId.isValid(String(input.eventId))) fail(400, 'Choose a valid scheduled activity');
      const event = await db.collection('events').findOne({ _id: { $in: ids(input.eventId) } });
      if (!event) fail(404, 'Scheduled activity not found');
      registration = await registrations.findOne({ eventId: String(event._id), authId: String(account._id) });
      if (!registration) fail(403, 'Only registered participants can receive a certificate for this activity');
      if (!activityHasEnded(event)) fail(400, 'The scheduled activity has not ended');
      if (!registration.attendanceId) fail(400, 'Record attendance before issuing a certificate');
      existingAttendance = await attendance.findOne({
        _id: { $in: ids(registration.attendanceId) },
        eventId: String(event._id),
        authId: String(account._id),
      });
      if (!existingAttendance) fail(400, 'Record attendance before issuing a certificate');
      draft = { ...input, title: event.title, date: dayInManila(event.startAt), type: event.activityType || input.type, organizer: event.organizer || input.organizer };
      source = `event:${String(event._id)}`;
    }
    const data = validateParticipation(draft);
    const authId = String(account._id);
    if (!input.eventId && !existingAttendance) {
      const registered = await registrations.find({ authId }, { projection: { eventId: 1 } }).toArray();
      const eventIds = registered.filter(record => ObjectId.isValid(record.eventId)).flatMap(record => ids(record.eventId));
      if (eventIds.length) {
        const scheduled = await db.collection('events').find({ _id: { $in: eventIds } }, { projection: { title: 1, startAt: 1 } }).toArray();
        if (scheduled.some(event => event.title.trim().toLowerCase() === data.title.toLowerCase() && dayInManila(event.startAt) === data.date)) {
          fail(409, 'Select the scheduled activity to issue its certificate');
        }
      }
    }
    const attendanceId = existingAttendance?._id || new ObjectId(createHash('sha256').update(JSON.stringify([authId, data.title.toLowerCase(), data.date])).digest('hex').slice(0, 24));
    const sourceKey = source || `attendance:${String(attendanceId)}`;
    const _id = createHash('sha256').update(JSON.stringify([authId, String(attendanceId)])).digest('hex');
    if (existingAttendance?.eventId) {
      registration ||= await registrations.findOne({ eventId: String(existingAttendance.eventId), authId });
      if (!registration) fail(403, 'Only registered participants can receive a certificate for this activity');
      if (!registration.evaluationSubmittedAt) {
        const issued = await certificates.findOne({ _id });
        if (issued) return formatCertificate(issued);
        if (!await evaluations.findOne({ _id: String(existingAttendance.eventId) })) fail(409, 'Publish an evaluation form for this activity before issuing certificates');
        fail(409, 'The participant must submit the evaluation before receiving a certificate');
      }
      if (registration.attendanceId !== String(attendanceId)) fail(400, 'Record attendance for this activity before issuing a certificate');
    }
    const now = new Date();
    const doc = { _id, studentAuthId: authId, recipientName, title: data.title, activityType: data.type, participationDate: data.date, organizer: data.organizer, sourceKey, attendanceId: String(attendanceId), issuedBy: String(admin._id), issuedAt: now, certificateNumber: `CLSU-${_id.slice(0, 16).toUpperCase()}`, templateVersion: 2 };
    try { await certificates.insertOne(doc); }
    catch (error) { if (error.code !== 11000) throw error; }
    const certificate = await certificates.findOne({ _id });
    await attendance.updateOne({ _id: attendanceId }, { $set: { authId, title: certificate.title, date: certificate.participationDate, activityType: certificate.activityType, source: 'Admin-confirmed participation', certificateId: certificate._id, confirmedBy: certificate.issuedBy, confirmedAt: certificate.issuedAt }, $setOnInsert: { recordedAt: now } }, { upsert: true });
    if (registration) await registrations.updateOne({ _id: registration._id }, { $set: { certificateId: certificate._id } });
    return formatCertificate(certificate);
  };
  return {
    listMine,
    issue,
    async get(user, id) {
      const certificate = await certificates.findOne({ _id: String(id) });
      if (!certificate) fail(404, 'Certificate not found');
      if (user.role !== 'admin' && certificate.studentAuthId !== String(user._id)) fail(403, 'You cannot access another student certificate');
      return formatCertificate(certificate);
    },
    async participants(user) {
      adminOnly(user);
      const accounts = await db.collection('auth').find({ role: { $in: ['student', 'alumni'] } }, { projection: { email: 1, role: 1 } }).toArray();
      const profiles = await profilesFor(accounts);
      return accounts.map(account => {
        const profile = profiles.get(String(account._id));
        return { authId: String(account._id), name: profile?.name || account.email, email: account.email, program: profile?.program || '', role: account.role };
      });
    },
    async pending(user) {
      adminOnly(user);
      const records = await attendance.find({ certificateId: { $exists: false } }).sort({ date: -1 }).toArray();
      if (!records.length) return [];
      const accountIds = [...new Set(records.map(record => String(record.authId)))].flatMap(id => ids(id));
      const accounts = await db.collection('auth').find({ _id: { $in: accountIds }, role: { $in: ['student', 'alumni'] } }, { projection: { email: 1, role: 1 } }).toArray();
      const profiles = await profilesFor(accounts);
      const byId = new Map(accounts.map(account => [String(account._id), account]));
      const eventIds = [...new Set(records.filter(record => record.eventId).map(record => String(record.eventId)))];
      const [evaluated, forms] = eventIds.length ? await Promise.all([
        registrations.find({ eventId: { $in: eventIds }, evaluationSubmittedAt: { $exists: true } }, { projection: { eventId: 1, authId: 1 } }).toArray(),
        evaluations.find({ _id: { $in: eventIds } }, { projection: { _id: 1 } }).toArray(),
      ]) : [[], []];
      const submitted = new Set(evaluated.map(record => `${record.eventId}:${record.authId}`));
      const published = new Set(forms.map(form => form._id));
      const result = [];
      for (const record of records) {
        const account = byId.get(String(record.authId));
        if (!account) continue;
        const profile = profiles.get(String(account._id));
        const evaluationStatus = !record.eventId ? null
          : submitted.has(`${record.eventId}:${record.authId}`) ? 'submitted'
            : published.has(String(record.eventId)) ? 'pending' : 'unpublished';
        result.push({ ...record, evaluationStatus, studentName: profile?.name || account.email, studentEmail: account.email });
      }
      return result;
    },
    async all(user) { adminOnly(user); return (await certificates.find({}).sort({ issuedAt: -1 }).toArray()).map(formatCertificate); },
    async confirm(user, id, input) {
      adminOnly(user);
      if (!ObjectId.isValid(String(id))) fail(404, 'Attendance record not found');
      const record = await attendance.findOne({ _id: { $in: ids(id) } });
      if (!record) fail(404, 'Attendance record not found');
      return issue(user, record.authId, { type: input.type, organizer: input.organizer, completed: input.completed, title: record.title, date: record.date }, record);
    },
  };
}
