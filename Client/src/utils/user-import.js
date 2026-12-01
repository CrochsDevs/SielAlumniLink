export const IMPORT_COLUMNS = ['ID number', 'Last Name', 'First Name', 'Middle Name', 'Sex',
  'Program/Course', 'Email', 'Contact Number', 'Address', 'Birthday (YYYY-MM-DD)'];
export const REQUIRED_COLUMNS = ['first_name', 'last_name', 'email', 'address', 'birthday'];
const allowed = ['first_name', 'last_name', 'email', 'source_user_type', 'address', 'birthday',
  'middle_name', 'extension_name', 'contact_no', 'student_number', 'sex', 'program', 'year_level', 'section', 'status'];
const aliases = { account_type: 'source_user_type', role: 'source_user_type', id_number: 'student_number',
  'birthday_(yyyy-mm-dd)': 'birthday',
  program_course: 'program', email_address: 'email', contact_number: 'contact_no', student_id: 'student_number', academic_status: 'status' };

export function workbookRows(sheet, accountType = 'alumni') {
  const columns = new Map();
  const found = new Set();
  sheet.getRow(1).eachCell((cell, index) => {
    const label = cell.text.trim().replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase().replace(/[\s/]+/g, '_');
    const key = aliases[label] || label;
    if (!allowed.includes(key)) return;
    if (found.has(key)) throw new Error(`Duplicate column: ${key}`);
    found.add(key);
    columns.set(index, key);
  });
  const missing = REQUIRED_COLUMNS.filter(key => !found.has(key));
  if (missing.length) throw new Error(`Missing columns: ${missing.join(', ')}. Use the template.`);
  const rows = [];
  sheet.eachRow((row, number) => {
    if (number === 1) return;
    const data = {};
    let formula = false;
    for (const [index, key] of columns) {
      const cell = row.getCell(index);
      if (cell.type === 6) formula = true;
      data[key] = key === 'birthday' && cell.value instanceof Date
        ? cell.value.toISOString().slice(0, 10) : cell.text.trim();
    }
    if (!Object.values(data).some(Boolean)) return;
    if (rows.length >= 500) throw new Error('Maximum 500 users per file. Split the workbook into smaller files.');
    data.email = data.email.toLowerCase();
    data.source_user_type = (data.source_user_type || accountType).toLowerCase();
    data.status ||= data.source_user_type === 'alumni' ? 'Graduated' : 'Enrolled';
    const errors = [];
    if (formula) errors.push('Replace formulas with plain values.');
    if (REQUIRED_COLUMNS.some(key => !data[key])) errors.push('Missing required fields.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.push('Invalid email.');
    if (!['student', 'alumni'].includes(data.source_user_type)) errors.push('Account type must be student or alumni.');
    const birthday = new Date(`${data.birthday}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.birthday) || !Number.isFinite(+birthday)
      || birthday.toISOString().slice(0, 10) !== data.birthday) errors.push('Birthday must be YYYY-MM-DD.');
    if (Object.values(data).some(value => value.length > 1000)) errors.push('A field exceeds 1,000 characters.');
    rows.push({ number, data, error: errors.join(' ') });
  });
  const emails = new Set();
  for (const row of rows) {
    if (emails.has(row.data.email)) row.error ||= 'Duplicate email in file.';
    if (!row.error) emails.add(row.data.email);
  }
  if (!rows.length) throw new Error('The worksheet contains no users.');
  return rows;
}

export function downloadFile(contents, filename, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
