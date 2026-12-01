import test from 'node:test';
import assert from 'node:assert/strict';
import { participationView } from './survey-participation.js';

const alumni = [
  { role: 'alumni', graduationAcademicYear: '2025-2026', program: 'IT' },
  { role: 'alumni', graduationAcademicYear: '2023-2024', program: 'Education' },
  { role: 'student', graduationAcademicYear: '2026-2027', program: 'IT' },
];
const groups = [{ year: '2023-2024', program: 'Education', target: 4, submitted: 2 }];

test('academic year options include Users years without questionnaire targets', () => {
  const view = participationView(groups, alumni);
  assert.deepEqual(view.years, ['2025-2026', '2023-2024']);
  assert.deepEqual(view.rows[0], { year: '2025-2026', target: 0, submitted: 0, legacy: 0 });
  assert.equal(view.rows[1].submitted, 2);
});

test('2025-2026 filters all chart and table data without pulling in another cohort', () => {
  const view = participationView(groups, alumni, { year: '2025-2026', program: 'IT' });
  assert.equal(view.rows.length, 1);
  assert.equal(view.rows[0].year, '2025-2026');
  assert.equal(view.rows[0].target, 0);
  assert.equal(participationView(groups, alumni, { year: '2025-2026', program: 'Education' }).rows.length, 0);
});

test('matching target programs are aggregated once and snapshot-only years remain available', () => {
  const view = participationView([
    ...groups,
    { year: '2025-2026', program: 'IT', target: 3, submitted: 2 },
    { year: '2025-2026', program: 'Education', target: 2, submitted: 1 },
    { year: '2022-2023', program: 'IT', target: 1, submitted: 1 },
  ], alumni, { year: '2025-2026' });
  assert.equal(view.rows[0].target, 5);
  assert.equal(view.rows[0].submitted, 3);
  assert.ok(view.years.includes('2022-2023'));
  assert.deepEqual(participationView([], []).rows, []);
});
