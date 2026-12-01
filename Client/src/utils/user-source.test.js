import test from 'node:test';
import assert from 'node:assert/strict';
import { userSource } from './user-source.js';

test('registered users remain filterable with older directory responses', () => {
  for (const invitationStatus of ['not_sent', 'accepted', 'completed', 'failed', 'pending']) {
    assert.equal(userSource({ invitationStatus }), 'imported');
  }
  assert.equal(userSource({ userSource: 'imported' }), 'imported');
  assert.equal(userSource({ userSource: 'synced', invitationStatus: 'completed' }), 'synced');
  assert.equal(userSource({}), 'unknown');
});
