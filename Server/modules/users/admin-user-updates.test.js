import test from 'node:test';
import assert from 'node:assert/strict';
import { adminUserUpdates } from './admin-user-updates.js';

test('admin edits keep display names consistent and preserve unedited fields', () => {
  const existing = { firstName: 'Ana', middleName: 'Maria', lastName: 'Cruz', studentId: 'ST-001' };
  const result = adminUserUpdates({ lastName: 'Reyes', alumniId: 'AL-002', sex: 'Female', email: ' ANA@example.test ' }, existing);
  assert.equal(result.name, 'Ana Maria Reyes');
  assert.equal(result.alumniId, 'AL-002');
  assert.equal(result.email, 'ana@example.test');
  assert.equal(Object.hasOwn(result, 'studentId'), false);
  assert.equal(Object.hasOwn(result, 'firstName'), false);
});
test('admin edits validate values and exclude account and database operators', () => {
  assert.deepEqual(adminUserUpdates({ role: 'admin', password: 'secret', $set: { name: 'Injected' } }, {}), {});
  for (const body of [{ email: '' }, { firstName: '' }, { birthday: '2026-02-30' }, { name: { $ne: '' } }, { name: ' ' }]) {
    assert.throws(() => adminUserUpdates(body, { firstName: 'Ana', lastName: 'Cruz' }));
  }
  assert.deepEqual(adminUserUpdates({ middleName: '', birthday: '', address: '' }, { firstName: 'Ana', lastName: 'Cruz' }),
    { middleName: '', birthday: '', address: '', name: 'Ana Cruz' });
});

test('graduation academic year can be set or cleared but cannot be inferred from a lone year', () => {
  assert.deepEqual(adminUserUpdates({ graduationAcademicYear: '2023-2024' }, {}), { graduationAcademicYear: '2023-2024' });
  assert.deepEqual(adminUserUpdates({ graduationAcademicYear: '' }, {}), { graduationAcademicYear: '' });
  assert.throws(() => adminUserUpdates({ graduationAcademicYear: '2024' }, {}));
  assert.throws(() => adminUserUpdates({ graduationAcademicYear: '2023-2025' }, {}));
});
