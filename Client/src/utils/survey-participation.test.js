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
  assert.deepEqual(view.rows, [{ year: '2023-2024', target: 4, submitted: 2, legacy: 0 }]);
});

test('2025-2026 filters all chart and table data without pulling in another cohort', () => {
  const view = participationView(groups, alumni, { year: '2025-2026', program: 'IT' });
  assert.deepEqual(view.rows, []);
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

test('college combines with year and program filters before aggregating response rates', () => {
  const groups = [
    { year: '2025-2026', program: ' Bachelor of Science in Information Technology ', target: 3, submitted: 2 },
    { year: '2025-2026', program: 'BSCE', target: 2, submitted: 1 },
    { year: '2025-2026', program: 'BSA', target: 4, submitted: 4 },
    { year: '2024-2025', program: 'BSIT', target: 2, submitted: 0 },
  ];
  const filters = { year: '2025-2026', college: 'College of Engineering' };
  const view = participationView(groups, alumni, filters);
  assert.deepEqual(view.programs, [' Bachelor of Science in Information Technology ', 'BSCE', 'BSIT', 'IT']);
  assert.deepEqual(view.rows, [{ year: '2025-2026', target: 5, submitted: 3, legacy: 0 }]);
  assert.deepEqual(participationView(groups, alumni, { ...filters, program: 'BSCE' }).rows,
    [{ year: '2025-2026', target: 2, submitted: 1, legacy: 0 }]);
});

test('unmapped programs and missing program records can still be reported', () => {
  const groups = [
    { year: '2024-2025', program: 'Unassigned', target: 1, submitted: 0 },
    { year: '2024-2025', program: 'Legacy course', target: 2, submitted: 1 },
    { year: '2024-2025', program: 'Bachelor of Science in Biology - Botany', target: 3, submitted: 2 },
  ];
  const view = participationView(groups, [], { college: 'Other / unmapped programs' });
  assert.ok(view.colleges.includes('Other / unmapped programs'));
  assert.deepEqual(view.programs, ['Legacy course', 'Unassigned']);
  assert.deepEqual(view.rows, [{ year: '2024-2025', target: 3, submitted: 1, legacy: 0 }]);
  assert.equal(participationView(groups, [], { college: 'College of Science' }).rows[0].target, 3);
});
