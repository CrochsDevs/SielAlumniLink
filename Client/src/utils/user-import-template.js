import { IMPORT_COLUMNS } from './user-import.js';

export function createUserImportTemplate(Excel) {
  const workbook = new Excel.Workbook();
  const sheet = workbook.addWorksheet('Users');
  const widths = [18, 22, 22, 22, 13, 32, 34, 22, 38, 28];
  const guides = [
    'Keep ID numbers as text to preserve leading zeros, e.g. 00123.',
    'Required. Enter the last name.',
    'Required. Enter the first name.',
    'Optional. Enter the middle name, or leave blank.',
    'Optional. Select Male or Female, or leave blank.',
    'Enter the program or course, e.g. BS Information Technology.',
    'Required. Enter a valid email address. Existing emails will be skipped.',
    'Keep contact numbers as text to preserve leading zeros, e.g. 09123456789.',
    'Required. Enter the complete address.',
    'Required. Enter a real date, e.g. 2000-01-31. It displays as YYYY-MM-DD.',
  ];
  sheet.columns = IMPORT_COLUMNS.map((header, index) => ({
    header, width: widths[index], style: {
      numFmt: index === 9 ? 'yyyy-mm-dd' : '@',
      font: { name: 'Calibri', size: 11 },
    },
  }));
  sheet.views = [{ showGridLines: true, zoomScale: 100, activeCell: 'A2' }];
  sheet.autoFilter = 'A1:J501';
  for (let number = 2; number <= 501; number++) {
    const row = sheet.getRow(number);
    for (let index = 1; index <= 10; index++) {
      const cell = row.getCell(index);
      cell.dataValidation = {
        type: 'textLength', operator: 'lessThanOrEqual', formulae: [index === 9 ? 1000 : index === 8 ? 20 : 255],
        allowBlank: true, showInputMessage: false,
        showErrorMessage: true, errorStyle: 'stop', errorTitle: 'Value too long', error: 'Please shorten this value.',
      };
    }
    row.getCell(5).dataValidation = {
      type: 'list', allowBlank: true, formulae: ['"Male,Female"'],
      showInputMessage: false,
      showErrorMessage: true, errorStyle: 'stop', errorTitle: 'Choose from the list', error: 'Select Male or Female, or leave this optional field blank.',
    };
    row.getCell(10).dataValidation = {
      type: 'date', operator: 'between', allowBlank: true,
      formulae: [new Date('1900-01-01T00:00:00Z'), 'TODAY()'],
      showInputMessage: false,
      showErrorMessage: true, errorStyle: 'stop', errorTitle: 'Invalid birthday', error: 'Enter a valid date from 1900-01-01 through today.',
    };
  }
  const instructions = workbook.addWorksheet('Instructions');
  instructions.views = [{ showGridLines: true, zoomScale: 100 }];
  instructions.columns = [{ width: 25 }, { width: 100 }];
  instructions.addRow(['User import template', 'How to fill in your workbook']);
  instructions.addRow(['Start here', 'Enter users in the Users sheet, starting on row 2. Up to 500 users. Keep the 10 headers unchanged.']);
  instructions.addRow(['Required fields', 'Last Name, First Name, Email, Address, Birthday. Blank template rows are ignored.']);
  instructions.addRow(['Account type', 'Choose Alumni or Student in the import modal before uploading.']);
  IMPORT_COLUMNS.forEach((header, index) => instructions.addRow([header, guides[index]]));
  instructions.addRow(['Before uploading', 'Save as .xlsx. Review the rows in the import modal. Correct any errors and upload again.']);
  return workbook;
}
