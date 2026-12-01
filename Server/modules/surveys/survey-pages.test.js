import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSurveyQuestions, normalizeSurveyAnswers } from './survey-questions.js';
import { surveyPages } from '../../../Client/src/utils/survey-pages.js';
import { isSurveyAnswerComplete } from '../../../Client/src/utils/survey-answers.js';

test('Other is saved separately from ordinary choices and supports checkbox answers', () => {
  const questions = normalizeSurveyQuestions([
    { text: 'Scholarship', type: 'choice', options: ['Scholarship A'], allowOther: true },
    { text: 'Activities', type: 'checkbox', options: ['Events'], allowOther: true },
    { text: 'Program', type: 'dropdown', options: ['BSIT'], allowOther: true },
  ]);
  assert.ok(questions.every(q => q.allowOther));
  assert.deepEqual(normalizeSurveyQuestions(questions), questions);
  const answers = ['Other: Local grant', ['Events', 'Other: Mentoring'], 'BSIT'];
  assert.deepEqual(normalizeSurveyAnswers(questions, answers), answers);
  assert.ok(questions.every((q, i) => isSurveyAnswerComplete(q, answers[i])));
  assert.equal(isSurveyAnswerComplete(questions[0], 'Other: '), false);
  assert.equal(isSurveyAnswerComplete(questions[1], ['Events', 'Other: ']), false);
  assert.throws(() => normalizeSurveyAnswers(questions, ['Other: ', ['Events'], 'BSIT']), error => error.status === 400);
  assert.throws(() => normalizeSurveyAnswers(questions, ['Scholarship A', [], 'BSIT']), error => error.status === 400);
  assert.deepEqual(normalizeSurveyAnswers([{ type: 'checkbox', required: false }], [[]]), [[]]);
  assert.equal(normalizeSurveyQuestions([{ text: 'Text', type: 'text', allowOther: true }])[0].allowOther, false);
});

test('all editor question types and their options survive repeated saves', () => {
  const types = ['text', 'paragraph', 'choice', 'dropdown', 'checkbox', 'rating'];
  const questions = normalizeSurveyQuestions(types.map(type => ({
    text: `${type} question`, type, options: ['First option', 'Second option'], required: false,
  })));
  assert.deepEqual(questions.map(q => q.type), types);
  assert.deepEqual(normalizeSurveyQuestions(questions), questions);
  assert.deepEqual(questions.find(q => q.type === 'dropdown').options, ['First option', 'Second option']);
  assert.equal(normalizeSurveyQuestions([{ text: 'Old question', type: 'unknown' }])[0].type, 'text');
});

test('existing forms stay on one page and keep answer indices unchanged', () => {
  const pages = surveyPages(normalizeSurveyQuestions([
    { text: 'Name' }, { text: 'Program', type: 'choice', options: ['A', 'B'] },
  ]));
  assert.equal(pages.length, 1);
  assert.deepEqual(pages[0].questions.map(item => item.index), [0, 1]);
});

test('required defaults preserve existing forms and optional flags survive saves', () => {
  const questions = normalizeSurveyQuestions([{ text: 'Name' }, { text: 'Feedback', required: false }]);
  assert.equal(questions[0].required, true);
  assert.equal(questions[1].required, false);
  assert.deepEqual(normalizeSurveyQuestions(questions), questions);
  assert.deepEqual(normalizeSurveyAnswers(questions, ['Ana', '']), ['Ana', '']);
  assert.deepEqual(normalizeSurveyAnswers(questions, ['Ana']), ['Ana', '']);
  assert.throws(() => normalizeSurveyAnswers(questions, ['', 'Some feedback']), error => error.status === 400);
});

test('fully optional forms accept empty answers and keep indices across pages', () => {
  const questions = [{ text: 'Optional first', required: false }, { text: 'Required next', pageBreakBefore: true }];
  assert.deepEqual(normalizeSurveyAnswers(questions, ['', 'Answered']), ['', 'Answered']);
  assert.deepEqual(normalizeSurveyAnswers([{ text: 'Optional', required: false }], []), ['']);
  assert.throws(() => normalizeSurveyAnswers(questions, ['', '  ']), error => error.status === 400);
  assert.throws(() => normalizeSurveyAnswers(questions, null), error => error.status === 400);
});

test('saved section boundaries and titles survive repeated normalization', () => {
  const questions = normalizeSurveyQuestions([
    { text: 'Name', pageBreakBefore: true, sectionTitle: ' Basic information ' },
    { text: 'Program' },
    { text: 'Role', pageBreakBefore: true, sectionTitle: 'Employment' },
    { text: 'Feedback', pageBreakBefore: true, sectionTitle: 'Next steps' },
  ]);
  assert.equal(questions[0].pageBreakBefore, false);
  assert.deepEqual(normalizeSurveyQuestions(questions), questions);
  const pages = surveyPages(questions);
  assert.deepEqual(pages.map(page => page.title), ['Basic information', 'Employment', 'Next steps']);
  assert.deepEqual(pages.map(page => page.questions.map(item => item.index)), [[0, 1], [2], [3]]);
});

test('only explicit boolean page breaks split forms; no empty pages are introduced', () => {
  const questions = normalizeSurveyQuestions([
    null, { text: ' ' }, { text: 'First', pageBreakBefore: 'true' },
    { text: 'Second', pageBreakBefore: true },
  ]);
  assert.equal(surveyPages(questions).length, 2);
  assert.deepEqual(surveyPages([]), []);
  assert.deepEqual(normalizeSurveyQuestions(null), []);
});
