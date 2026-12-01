import test from 'node:test';
import assert from 'node:assert/strict';
import { readSurveyDraft, saveSurveyDraft, removeSurveyDraft, latestSurveyDraft, consumeSurveyDraftResume } from '../../../Client/src/utils/survey-drafts.js';

test('draft storage separates accounts/forms, round-trips all editor settings and ignores damaged data', t => {
  const storage = {
    getItem(key) { return Object.hasOwn(this, key) && typeof this[key] === 'string' ? this[key] : null; },
    setItem(key, value) { this[key] = value; },
    removeItem(key) { delete this[key]; },
  };
  const previous = globalThis.localStorage;
  globalThis.localStorage = storage;
  t.after(() => { if (previous === undefined) delete globalThis.localStorage; else globalThis.localStorage = previous; });
  const form = { title: 'Draft', description: '', isActive: false, questions: [
    { text: 'Question', type: 'checkbox', options: ['One', 'Two'], required: false, pageBreakBefore: true, sectionTitle: 'Next page' },
  ] };
  assert.equal(saveSurveyDraft('admin-a', 'form-a', form), true);
  assert.deepEqual(readSurveyDraft('admin-a', 'form-a').form, form);
  assert.equal(readSurveyDraft('admin-b', 'form-a'), null);
  assert.equal(readSurveyDraft('admin-a', 'form-b'), null);
  assert.equal(readSurveyDraft('admin-a', null), null);
  saveSurveyDraft('admin-a', null, { ...form, title: 'New draft' });
  assert.ok(latestSurveyDraft('admin-a'));
  removeSurveyDraft('admin-a', 'form-a');
  assert.equal(readSurveyDraft('admin-a', 'form-a'), null);
  assert.equal(latestSurveyDraft('admin-a').form.title, 'New draft');
  storage['siel:survey-draft:v1:admin-a:broken'] = '{broken';
  storage['siel:survey-draft:v1:admin-a:bad'] = JSON.stringify({ version: 1, owner: 'admin-a', form: { questions: 'bad' } });
  assert.equal(readSurveyDraft('admin-a', 'broken'), null);
  assert.equal(latestSurveyDraft('admin-b'), null);
  assert.equal(latestSurveyDraft('admin-a').form.title, 'New draft');
});

test('draft resume is consumed once and blocked storage fails gracefully', t => {
  const previousLocal = globalThis.localStorage, previousSession = globalThis.sessionStorage;
  const used = new Map();
  globalThis.sessionStorage = { getItem: key => used.get(key), setItem: (key, value) => used.set(key, value) };
  t.after(() => {
    if (previousLocal === undefined) delete globalThis.localStorage; else globalThis.localStorage = previousLocal;
    if (previousSession === undefined) delete globalThis.sessionStorage; else globalThis.sessionStorage = previousSession;
  });
  assert.equal(consumeSurveyDraftResume('one'), true);
  assert.equal(consumeSurveyDraftResume('one'), false);
  globalThis.localStorage = { getItem() { throw new Error('Disabled'); }, setItem() { throw new Error('Full'); } };
  assert.equal(saveSurveyDraft('admin', null, {}), false);
  assert.equal(readSurveyDraft('admin', null), null);
});
