import { ObjectId } from 'mongodb';
import { fail, text } from '../development/development.policy.js';

const participantRoles = ['student', 'alumni'];
export const activityHasEnded = (event, now = Date.now()) => {
  const end = new Date(event.endAt || event.startAt).getTime();
  return Number.isFinite(end) && end <= now;
};

function validateForm(input) {
  const title = text(input?.title, 'Form title', 120, true);
  const questions = input?.questions;
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 15) {
    fail(400, 'Add between 1 and 15 evaluation questions');
  }
  return {
    title,
    questions: questions.map(question => {
      if (!['rating', 'text'].includes(question?.type)) fail(400, 'Choose a valid question type');
      return { prompt: text(question.prompt, 'Question', 300, true), type: question.type };
    }),
  };
}

export function createEvaluationService(db, { now = Date.now } = {}) {
  const events = db.collection('events');
  const forms = db.collection('event_evaluations');
  const registrations = db.collection('event_registrations');
  const eventFor = async id => {
    if (!ObjectId.isValid(String(id))) fail(404, 'Activity not found');
    const event = await events.findOne({ _id: new ObjectId(String(id)), calendarDeleted: { $ne: true } });
    if (!event) fail(404, 'Activity not found');
    return event;
  };
  const adminOnly = user => {
    if (user.role !== 'admin') fail(403, 'Only administrators can manage evaluation forms');
  };
  const participantOnly = user => {
    if (!participantRoles.includes(user.role)) fail(403, 'Only participants can submit evaluations');
  };

  return {
    async publish(user, id, input) {
      adminOnly(user);
      const event = await eventFor(id);
      const form = { _id: String(event._id), ...validateForm(input), publishedAt: new Date(now()) };
      try {
        await forms.insertOne(form);
      } catch (error) {
        if (error.code === 11000) fail(409, 'This activity already has a published evaluation');
        throw error;
      }
      return form;
    },
    async review(user, id) {
      adminOnly(user);
      const event = await eventFor(id);
      const eventId = String(event._id);
      const form = await forms.findOne({ _id: eventId });
      if (!form) return { form: null, responses: [] };
      const responses = await registrations.find({ eventId, evaluationSubmittedAt: { $exists: true } }, {
        projection: { name: 1, evaluationSubmittedAt: 1, evaluationAnswers: 1 },
      }).sort({ evaluationSubmittedAt: -1 }).toArray();
      return { form, responses: responses.map(({ _id, name, evaluationSubmittedAt, evaluationAnswers }) => ({ _id, name, submittedAt: evaluationSubmittedAt, answers: evaluationAnswers })) };
    },
    async listMine(user) {
      participantOnly(user);
      const mine = await registrations.find({ authId: String(user._id) }, {
        projection: { eventId: 1, evaluationSubmittedAt: 1, certificateId: 1 },
      }).toArray();
      const byEvent = new Map(mine.map(record => [record.eventId, record]));
      const ids = [...byEvent.keys()].filter(id => ObjectId.isValid(id));
      if (!ids.length) return [];
      const [activities, published] = await Promise.all([
        events.find({ _id: { $in: ids.map(id => new ObjectId(id)) }, calendarDeleted: { $ne: true } }, {
          projection: { title: 1, startAt: 1, endAt: 1 },
        }).sort({ startAt: -1 }).toArray(),
        forms.find({ _id: { $in: ids } }).toArray(),
      ]);
      const formByEvent = new Map(published.map(form => [form._id, form]));
      return activities.filter(event => activityHasEnded(event, now())).map(event => {
        const eventId = String(event._id);
        const record = byEvent.get(eventId);
        return {
          eventId,
          eventTitle: event.title,
          form: record.evaluationSubmittedAt ? null : formByEvent.get(eventId) || null,
          submittedAt: record.evaluationSubmittedAt || null,
          certificateIssued: !!record.certificateId,
        };
      }).filter(item => !item.certificateIssued);
    },
    async getMine(user, id) {
      participantOnly(user);
      const event = await eventFor(id);
      const eventId = String(event._id);
      const registration = await registrations.findOne({ eventId, authId: String(user._id) });
      if (!registration) fail(403, 'Register for this activity before opening its evaluation');
      const closed = !activityHasEnded(event, now());
      const submittedAt = registration.evaluationSubmittedAt || null;
      const certificateIssued = !!registration.certificateId;
      const form = closed || submittedAt || certificateIssued ? null : await forms.findOne({ _id: eventId });
      return { eventId, eventTitle: event.title, form, submittedAt, certificateIssued, opensAt: closed ? event.endAt || event.startAt : null };
    },
    async submit(user, id, answers) {
      participantOnly(user);
      const event = await eventFor(id);
      const eventId = String(event._id);
      const registration = await registrations.findOne({ eventId, authId: String(user._id) });
      if (!registration) fail(403, 'Register for the activity before submitting its evaluation');
      if (registration.evaluationSubmittedAt) return { submittedAt: registration.evaluationSubmittedAt };
      if (!activityHasEnded(event, now())) fail(400, 'The evaluation opens after the activity ends');
      const form = await forms.findOne({ _id: eventId });
      if (!form) fail(404, 'The evaluation has not been published');
      if (!Array.isArray(answers) || answers.length !== form.questions.length) fail(400, 'Answer every evaluation question');
      const evaluationAnswers = form.questions.map((question, index) => {
        const answer = answers[index];
        if (question.type === 'text') return text(answer, `Answer ${index + 1}`, 1000, true);
        if (!Number.isInteger(answer) || answer < 1 || answer > 5) fail(400, `Choose a rating from 1 to 5 for question ${index + 1}`);
        return answer;
      });
      const submittedAt = new Date(now());
      const result = await registrations.updateOne(
        { _id: registration._id, evaluationSubmittedAt: { $exists: false } },
        { $set: { evaluationSubmittedAt: submittedAt, evaluationAnswers } },
      );
      if (result.matchedCount) return { submittedAt };
      const saved = await registrations.findOne({ _id: registration._id });
      if (!saved?.evaluationSubmittedAt) fail(409, 'Could not save the evaluation. Please try again.');
      return { submittedAt: saved.evaluationSubmittedAt };
    },
  };
}
