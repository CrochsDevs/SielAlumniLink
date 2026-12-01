import test from 'node:test';
import assert from 'node:assert/strict';
import { Collection, ObjectId } from 'mongodb';

process.env.MONGO_URI ||= 'mongodb://127.0.0.1:27017/survey_types_fixture';
const { default: model } = await import('./surveys.models.js');

test('create and update persist every question type without changing it to short answer', async t => {
  const id = new ObjectId();
  let stored;
  t.mock.method(Collection.prototype, 'insertOne', async document => {
    stored = { ...document, _id: id };
    return { insertedId: id };
  });
  t.mock.method(Collection.prototype, 'updateOne', async (_filter, update) => {
    Object.assign(stored, update.$set);
    return { matchedCount: 1, modifiedCount: 1 };
  });
  t.mock.method(Collection.prototype, 'findOne', async () => stored);
  const types = ['text', 'paragraph', 'choice', 'dropdown', 'checkbox', 'rating'];
  await model.create({ title: 'All question types', questions: types.map(type => ({
    text: `${type} question`, type, options: ['A', 'B'],
  })) });
  assert.deepEqual((await model.findById(id)).questions.map(q => q.type), types);
  const updated = await model.updateById(id, { questions: stored.questions.map(q => ({ ...q, text: `Edited ${q.text}` })) });
  assert.deepEqual(updated.questions.map(q => q.type), types);
  assert.deepEqual((await model.findById(id)).questions.find(q => q.type === 'dropdown').options, ['A', 'B']);
});
