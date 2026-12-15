import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryDb, event, host, student, stranger } from '../meetings/meetings.fixture.js';
import { createActivityService, registrationId } from './events.registration.js';
import { createEvaluationService } from './evaluations.service.js';
import { createCertificateService } from '../development/certificates.service.js';
import { createMeetingService } from '../meetings/meetings.service.js';
import { validateEvent, validateRegistrationWindow } from './events.policy.js';
const id = String(event._id);
const activity = { ...event, startAt: new Date('2025-02-15T09:00:00+08:00'), endAt: new Date('2025-02-15T12:00:00+08:00'), registrationLimited: true, registrationOpensAt: new Date('2025-02-14T08:00:00+08:00'), registrationClosesAt: new Date('2025-02-15T08:00:00+08:00') };

test('event descriptions preserve rich text and distinguish legacy plain text', () => {
  const description = '<h2>Agenda</h2><ul><li><p><strong>Research seminar</strong></p></li></ul>';
  assert.deepEqual(validateEvent({ description, descriptionFormat: 'html' }, true), { description, descriptionFormat: 'html' });
  assert.deepEqual(validateEvent({ description: 'First line\nSecond line' }, true), { description: 'First line\nSecond line' });
  assert.throws(() => validateEvent({ descriptionFormat: 'unsupported' }, true), error => error.status === 400);
  // Formatting markup has a separate storage allowance from plain descriptions.
  assert.equal(validateEvent({ description: `<p>${'a'.repeat(6000)}</p>`, descriptionFormat: 'html' }, true).descriptionFormat, 'html');
  assert.throws(() => validateEvent({ description: 'a'.repeat(50001), descriptionFormat: 'html' }, true), error => error.status === 400);
});

test('published activity descriptions retain admin formatting in every audience listing', async () => {
  const { db, seed } = createMemoryDb();
  const description = '<h2>Seminar agenda</h2><p><strong>Welcome</strong><br><em>Bring your ID</em></p><ol start="3"><li><p>Registration</p></li></ol><p><a href="https://example.com">Details</a></p>';
  seed('events', { ...event, description, descriptionFormat: 'html' });
  const service = createActivityService(db);
  for (const user of [host, student, { ...stranger, role: 'alumni' }]) {
    const published = (await service.list(user))[0];
    assert.equal(published.description, description);
    assert.equal(published.descriptionFormat, 'html');
  }
});

test('activity listings put the newest post first regardless of schedule or later edits', async () => {
  const { db, seed } = createMemoryDb();
  seed('events', { ...event, title: 'Older post', createdAt: new Date('2026-11-01'), updatedAt: new Date('2026-11-10'), startAt: new Date('2026-11-09') });
  seed('events', { ...event, _id: '222222222222222222222222', title: 'Newest post', createdAt: new Date('2026-11-09'), startAt: new Date('2026-12-01') });
  seed('events', { ...event, _id: '333333333333333333333333', title: 'Middle post', createdAt: new Date('2026-11-05'), startAt: new Date('2026-10-01') });
  const service = createActivityService(db);
  for (const user of [host, student, { ...stranger, role: 'alumni' }]) {
    assert.deepEqual((await service.list(user)).map(item => item.title), ['Newest post', 'Middle post', 'Older post']);
  }
});

test('public events follow admin publishing changes and expose only listing fields', async () => {
  const { db, seed } = createMemoryDb();
  const published = { ...event, location: 'Registered attendees only', googleMeetUrl: 'private', createdBy: 'admin' };
  const draft = { ...event, _id: '111111111111111111111111', title: 'Draft', isActive: false };
  seed('events', published);
  seed('events', draft);
  seed('events', { ...event, _id: '222222222222222222222222', calendarDeleted: true });

  const service = createActivityService(db);
  const [entry, ...rest] = await service.listPublic();
  assert.deepEqual(rest, []);
  assert.deepEqual(Object.keys(entry).sort(), [
    '_id', 'activityType', 'deliveryMode', 'description', 'descriptionFormat',
    'endAt', 'organizer', 'startAt', 'title',
  ]);
  assert.equal(entry.title, published.title);

  const events = db.collection('events');
  await events.updateOne({ _id: draft._id }, { $set: { isActive: true } });
  await events.updateOne({ _id: published._id }, { $set: { isActive: false } });
  assert.deepEqual((await service.listPublic()).map(({ title }) => title), ['Draft']);
});

test('registration settings validate optional opening, required deadline, chronology, and activity end', () => {
  const input = { ...activity, startAt: activity.startAt.toISOString(), endAt: activity.endAt.toISOString(), registrationOpensAt: activity.registrationOpensAt.toISOString(), registrationClosesAt: activity.registrationClosesAt.toISOString() };
  assert.equal(validateEvent(input).registrationLimited, true);
  assert.equal(validateEvent({ ...input, registrationOpensAt: '' }).registrationOpensAt, null);
  for (const changes of [{ registrationLimited: 'yes' }, { registrationClosesAt: '' }, { registrationClosesAt: 'bad' }, { registrationClosesAt: '2025-02-16T00:00:00Z' }, { registrationOpensAt: input.registrationClosesAt }]) assert.throws(() => validateEvent({ ...input, ...changes }), error => error.status === 400);
  assert.deepEqual(validateEvent({ registrationLimited: false }, true), { registrationLimited: false, registrationOpensAt: null, registrationClosesAt: null });
  assert.throws(() => validateRegistrationWindow({ ...activity, registrationClosesAt: null }), error => error.status === 400);
});
test('only the registration period admits new registrations; exact cutoff and active meeting cannot bypass it', async () => {
  const { db, seed } = createMemoryDb(); seed('events', activity);
  let clock = new Date(activity.registrationOpensAt).getTime() - 1;
  const service = createActivityService(db, { now: () => clock });
  await assert.rejects(service.register(student, id), error => error.status === 400 && /not opened/.test(error.message));
  clock++;
  await service.register(student, id);
  clock = new Date(activity.registrationClosesAt).getTime();
  seed('event_meetings', { _id: id, state: 'active' });
  await assert.rejects(service.register(stranger, id), error => error.status === 400 && /closed/.test(error.message));
  assert.equal((await service.list(stranger))[0].registrationWindow.state, 'closed');
  assert.equal((await service.register(student, id)).authId, String(student._id));
  // Closing registration does not revoke an earlier eligible registration.
  const meetings = createMeetingService(db, { now: () => clock });
  await assert.rejects(meetings.join(student, id), error => error.status === 403);
  clock = new Date(activity.startAt).getTime() - 15 * 60000;
  assert.equal((await meetings.join(student, id)).name, student.name);
});
test('public listings show own registration only; meeting and venue details require registration; draft activities remain private', async () => {
  const { db, seed } = createMemoryDb(); seed('events', { ...event, location: 'Auditorium 2' });
  const service = createActivityService(db);
  assert.equal((await service.list(student))[0].location, '');
  await assert.rejects(service.details(student, id), error => error.status === 403);
  await assert.rejects(createMeetingService(db).details(student, id), error => error.status === 403);
  const docs = await Promise.all(Array.from({ length: 10 }, () => service.register(student, id.toUpperCase())));
  assert.equal(new Set(docs.map(doc => doc._id)).size, 1);
  assert.equal((await service.details(student, id)).location, 'Auditorium 2');
  assert.equal((await service.list(stranger))[0].registered, false);
  assert.equal((await service.list(stranger))[0].registration, null);
  seed('events', { ...event, isActive: false });
  assert.equal((await service.list(student, { all: true })).length, 0);
  assert.equal((await service.list(host, { all: true })).length, 1);
});
test('on-site check-in requires a registered participant and an admin, and preserves the first check-in', async () => {
  const { db, seed } = createMemoryDb(); seed('events', { ...activity, deliveryMode: 'onsite' });
  let clock = new Date(activity.registrationOpensAt).getTime();
  const service = createActivityService(db, { now: () => clock });
  await service.register(student, id);
  await assert.rejects(service.checkIn(host, id, student._id), error => error.status === 400);
  clock = new Date(activity.startAt).getTime();
  await assert.rejects(service.checkIn(student, id, student._id), error => error.status === 403);
  await assert.rejects(service.checkIn(host, id, stranger._id), error => error.status === 403);
  const first = await service.checkIn(host, id, student._id); const checkedAt = first.onsiteCheckedInAt.getTime();
  clock += 50000;
  assert.equal((await service.checkIn(host, id, student._id)).onsiteCheckedInAt.getTime(), checkedAt);
  assert.equal((await service.roster(host, id)).length, 1);
  await assert.rejects(service.certifyOnsite(host, id, student._id), error => error.status === 400);
  clock = new Date(activity.endAt).getTime();
  const evaluations = createEvaluationService(db, { now: () => clock });
  await evaluations.publish(host, id, { title: 'Evaluation', questions: [{ type: 'rating', prompt: 'Rate the activity' }] });
  await evaluations.submit(student, id, [5]);
  const certificate = await service.certifyOnsite(host, id, student._id);
  assert.equal(certificate.studentAuthId, String(student._id));
  assert.equal((await service.certifyOnsite(host, id, student._id))._id, certificate._id);
  await assert.rejects(service.certifyOnsite(host, id, stranger._id), error => error.status === 400);
});
test('disabling the custom period admits both activity modes until the activity ends', async () => {
  for (const deliveryMode of ['online', 'onsite']) {
    const { db, seed } = createMemoryDb(); seed('events', { ...activity, deliveryMode, registrationLimited: false });
    let clock = new Date(activity.startAt).getTime();
    const service = createActivityService(db, { now: () => clock });
    assert.equal((await service.register(student, id))._id, registrationId(id, student._id));
    clock = new Date(activity.endAt).getTime();
    await assert.rejects(service.register(stranger, id), error => error.status === 400);
  }
});

test('Google Meet access is limited and all issuance paths wait for the participant evaluation', async () => {
  const { db, seed } = createMemoryDb();
  const url = 'https://meet.google.com/abc-defg-hij';
  seed('events', { ...activity, googleMeetUrl: url });
  let clock = new Date(activity.registrationOpensAt).getTime();
  const service = createActivityService(db, { now: () => clock });
  const evaluations = createEvaluationService(db, { now: () => clock });
  const certificates = createCertificateService(db);
  const form = { title: 'Workshop evaluation', questions: [{ type: 'rating', prompt: 'Rate the workshop' }, { type: 'text', prompt: 'What did you learn?' }] };
  await assert.rejects(evaluations.publish(student, id, form), { status: 403 });
  await service.register(student, id);
  const earlyLink = await evaluations.getMine(student, id);
  assert.equal(earlyLink.form, null);
  assert.deepEqual(earlyLink.opensAt, activity.endAt);
  await assert.rejects(evaluations.getMine(stranger, id), { status: 403 });
  assert.equal((await service.details(student, id)).googleMeetUrl, null);
  assert.equal((await service.details(host, id)).googleMeetUrl, url);
  clock = activity.startAt.getTime() - 15 * 60000;
  assert.equal((await service.details(student, id)).googleMeetUrl, url);
  assert.equal((await service.list(stranger))[0].googleMeetUrl, null);
  await assert.rejects(service.checkIn(host, id, student._id), { status: 400 });
  clock = activity.startAt.getTime();
  await assert.rejects(service.checkIn(student, id, student._id), { status: 403 });
  const confirmed = await service.checkIn(host, id, student._id);
  assert.equal(confirmed.onlineConfirmedAt.getTime(), clock);
  assert.equal(confirmed.attendedSeconds, 0);
  const request = { eventId: id, type: 'training', organizer: activity.organizer, completed: true };
  await assert.rejects(evaluations.submit(student, id, [4, 'Accessibility']), { status: 400 });
  await assert.rejects(service.certifyParticipation(host, id, student._id), { status: 400 });
  clock = activity.endAt.getTime();
  assert.equal((await service.details(student, id)).googleMeetUrl, null);
  await assert.rejects(service.certifyParticipation(host, id, student._id), /Publish an evaluation form/);
  await evaluations.publish(host, id, form);
  assert.equal((await evaluations.getMine(student, id)).form.title, form.title);
  await assert.rejects(evaluations.publish(host, id, form), { status: 409 });
  await assert.rejects(evaluations.review(student, id), { status: 403 });
  assert.equal((await evaluations.listMine(student))[0].form.title, form.title);
  assert.deepEqual(await evaluations.listMine(stranger), []);
  await assert.rejects(evaluations.submit(stranger, id, [4, 'Accessibility']), { status: 403 });
  await assert.rejects(evaluations.submit(student, id, [6, 'Accessibility']), { status: 400 });
  await assert.rejects(evaluations.submit(student, id, [4, ' ']), { status: 400 });
  await assert.rejects(service.certifyParticipation(host, id, student._id), /submit the evaluation/);
  await assert.rejects(certificates.confirm(host, confirmed.attendanceId, request), /submit the evaluation/);
  await assert.rejects(certificates.issue(host, student._id, request), /submit the evaluation/);
  await assert.rejects(certificates.issue(host, student._id, { type: 'training', organizer: activity.organizer, completed: true, title: activity.title, date: '2025-02-15' }), /Select the scheduled activity/);
  assert.equal((await certificates.pending(host))[0].evaluationStatus, 'pending');
  const first = await evaluations.submit(student, id, [4, 'Accessibility']);
  assert.deepEqual((await evaluations.getMine(student, id)).submittedAt, first.submittedAt);
  clock += 1000;
  assert.deepEqual(await evaluations.submit(student, id, [1, 'Changed']), first);
  assert.deepEqual((await evaluations.review(host, id)).responses[0].answers, [4, 'Accessibility']);
  assert.equal((await certificates.pending(host))[0].evaluationStatus, 'submitted');
  const certificate = await service.certifyParticipation(host, id, student._id);
  assert.equal(certificate.studentAuthId, String(student._id));
  assert.equal((await certificates.issue(host, student._id, request))._id, certificate._id);
  assert.equal((await evaluations.getMine(student, id)).certificateIssued, true);
  assert.deepEqual(await evaluations.listMine(student), []);
});
