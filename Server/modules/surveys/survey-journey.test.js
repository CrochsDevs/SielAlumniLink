import test from 'node:test';
import assert from 'node:assert/strict';
import { journeyChapters, identityAnswers, isIdentityEmail, isConsentQuestion, consentAccepted, consentDeclined, estimatedMinutes } from '../../../Shared/survey-journey.js';
import { normalizeSurveyAnswers } from './survey-questions.js';

const consent = { text: 'Mark only one', type: 'choice', options: ['I give permission to CLSU to store and process my personal data.', 'I do not give permission to CLSU to store or process my personal data.'] };
test('chapters keep original answer indices, honor sections, and limit screens to four questions', () => {
  const questions = [{ text: 'Email', type: 'text' }, consent, ...Array.from({ length: 6 }, (_, i) => ({ text: 'Question ' + i, type: 'text' })), { text: 'Employer', type: 'text', pageBreakBefore: true, sectionTitle: 'Work' }];
  const chapters = journeyChapters(questions);
  assert.deepEqual(chapters.map(chapter => chapter.questions.map(q => q.index)), [[2, 3, 4, 5], [6, 7], [8]]);
  assert.equal(chapters[2].title, 'Work');
  assert.equal(questions.length, 9);
});
test('canonical invitation email fills only identity email slots without shifting answers', () => {
  const questions = [{ text: 'Your email address', type: 'text' }, { text: 'Employer email', type: 'text' }, { text: 'Experience', type: 'paragraph' }];
  assert.equal(isIdentityEmail(questions[1]), false);
  assert.deepEqual(identityAnswers(questions, ['spoof@example.com', 'boss@example.com', 'My story'], ' alumni@example.com '), ['alumni@example.com', 'boss@example.com', 'My story']);
});
test('declining, omitting, or forging consent cannot pass server validation', () => {
  assert.equal(isConsentQuestion(consent), true);
  assert.equal(consentDeclined(consent.options[1]), true);
  for (const answer of ['', consent.options[1], 'I give permission to someone else', consent.options]) {
    assert.equal(consentAccepted(consent, answer), false);
    assert.throws(() => normalizeSurveyAnswers([consent], [answer]), { status: 400 });
  }
  assert.deepEqual(normalizeSurveyAnswers([consent], [consent.options[0]]), [consent.options[0]]);
  assert.equal(isConsentQuestion({ type: 'choice', options: ['Yes', 'No'] }), false);
});
test('ratings accept only whole values from one to five, with optional blank allowed', () => {
  for (const value of ['0', '6', '3.5', 'great']) assert.throws(() => normalizeSurveyAnswers([{ type: 'rating' }], [value]), { status: 400 });
  for (const value of [1, '5']) assert.deepEqual(normalizeSurveyAnswers([{ type: 'rating' }], [value]), [String(value)]);
  assert.deepEqual(normalizeSurveyAnswers([{ type: 'rating', required: false }], ['']), ['']);
  assert.throws(() => normalizeSurveyAnswers([{ type: 'rating' }], ['']), { status: 400 });
});
test('time estimate grows with writing effort and excludes duplicated email', () => {
  assert.equal(estimatedMinutes([]), 1);
  assert.equal(estimatedMinutes([{ text: 'Email', type: 'text' }]), 1);
  assert.ok(estimatedMinutes(Array(8).fill({ type: 'paragraph' })) > estimatedMinutes(Array(8).fill({ type: 'choice' })));
});
