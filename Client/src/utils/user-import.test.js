import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { IMPORT_COLUMNS, workbookRows } from './user-import.js';
import { createUserImportTemplate } from './user-import-template.js';

test('formatted template survives Excel serialization and imports only completed rows', async () => {
  const workbook = createUserImportTemplate(ExcelJS);
  workbook.worksheets[0].getRow(2).values = row;
  const loaded = new ExcelJS.Workbook();
  await loaded.xlsx.load(await workbook.xlsx.writeBuffer());
  const sheet = loaded.worksheets[0];
  assert.equal(sheet.getCell('A2').numFmt, '@');
  assert.equal(sheet.getCell('H501').numFmt, '@');
  assert.equal(sheet.getCell('J2').numFmt, 'yyyy-mm-dd');
  assert.equal(sheet.getCell('E2').dataValidation.type, 'list');
  assert.equal(sheet.getCell('J501').dataValidation.type, 'date');
  const imported = workbookRows(sheet);
  assert.equal(imported.length, 1);
  assert.equal(imported[0].error, '');
  assert.equal(imported[0].data.student_number, '00123');
  assert.equal(imported[0].data.birthday, '2000-01-01');
});

const row = ['00123', 'Cruz', 'Ana', 'Maria', 'Female', 'BS Information Technology', ' ANA@example.test ', '09123456789', 'Manila', new Date('2000-01-01T00:00:00Z')];
test('reads an Excel round trip, preserves text IDs and normalizes dates and email', async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Users');
  sheet.addRow(IMPORT_COLUMNS); sheet.addRow(row);
  const loaded = new ExcelJS.Workbook();
  await loaded.xlsx.load(await workbook.xlsx.writeBuffer());
  const [result] = workbookRows(loaded.worksheets[0]);
  assert.equal(result.error, '');
  assert.equal(result.number, 2);
  assert.equal(result.data.email, 'ana@example.test');
  assert.equal(result.data.source_user_type, 'alumni');
  assert.equal(result.data.birthday, '2000-01-01');
  assert.equal(result.data.student_number, '00123');
  assert.equal(result.data.contact_no, '09123456789');
  assert.equal(result.data.sex, 'Female');
  assert.equal(result.data.program, 'BS Information Technology');
  assert.equal(result.data.middle_name, 'Maria');
});
test('flags duplicate emails, formulas, impossible birthdays and blank required fields', () => {
  const sheet = new ExcelJS.Workbook().addWorksheet('Users');
  sheet.addRow(IMPORT_COLUMNS);
  sheet.addRow(row); sheet.addRow(row);
  sheet.addRow(['00234', 'Cruz', 'Ana', '', '', '', 'other@example.test', '', '', '2000-02-30']);
  sheet.addRow([{ formula: '"Ana"', result: 'Ana' }, ...row.slice(1)]);
  const rows = workbookRows(sheet);
  assert.match(rows[1].error, /Duplicate/);
  assert.match(rows[2].error, /Missing required/);
  assert.match(rows[2].error, /YYYY-MM-DD/);
  assert.match(rows[3].error, /formulas/);
});
test('assigns the selected account type without adding a role column to Excel', () => {
  assert.deepEqual(IMPORT_COLUMNS, ['ID number', 'Last Name', 'First Name', 'Middle Name', 'Sex', 'Program/Course', 'Email', 'Contact Number', 'Address', 'Birthday (YYYY-MM-DD)']);
  const sheet = new ExcelJS.Workbook().addWorksheet('Users');
  sheet.addRow(IMPORT_COLUMNS); sheet.addRow(row);
  const [student] = workbookRows(sheet, 'student');
  assert.equal(student.error, '');
  assert.equal(student.data.source_user_type, 'student');
  assert.equal(student.data.status, 'Enrolled');
});
test('rejects missing headers and files over 500 rows', () => {
  const sheet = new ExcelJS.Workbook().addWorksheet('Users');
  sheet.addRow(['email']);
  assert.throws(() => workbookRows(sheet), /Missing columns/);
  sheet.getRow(1).values = IMPORT_COLUMNS;
  for (let index = 0; index < 501; index++) sheet.addRow(row);
  assert.throws(() => workbookRows(sheet), /Maximum 500/);
});
