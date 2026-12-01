export function academicYear(value) {
  if (value == null || value === '') return '';
  if (typeof value !== 'string') throw new TypeError('Academic year must use YYYY-YYYY.');
  const year = value.trim();
  if (!year) return '';
  if (!/^\d{4}-\d{4}$/.test(year) || Number(year.slice(0, 4)) < 1900 || Number(year.slice(5)) !== Number(year.slice(0, 4)) + 1)
    throw new TypeError('Academic year must use consecutive years, for example 2023-2024.');
  return year;
}

// Batch is the graduation year, which ends the academic year.
export function academicYearFromBatch(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const batch = String(value).trim();
  if (/^\d{4}$/.test(batch)) {
    const year = Number(batch);
    return year > 1900 && year <= new Date().getFullYear() ? `${year - 1}-${year}` : '';
  }
  try { return academicYear(batch); } catch { return ''; }
}
