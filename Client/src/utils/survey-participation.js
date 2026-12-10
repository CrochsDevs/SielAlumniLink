import { collegeFilterOptions, collegeForProgram } from '../data/clsuPrograms.js';

const yearOrder = (a, b) => a === b ? 0 : a === 'Unassigned' ? 1 : b === 'Unassigned' ? -1 : b.localeCompare(a);

export function participationView(groups, alumni, { year = '', college = '', program = '' } = {}) {
  const members = alumni.filter(member => member.role === 'alumni');
  const memberYear = member => member.graduationAcademicYear || 'Unassigned';
  const years = [...new Set([...groups.map(row => row.year), ...members.map(memberYear)])].sort(yearOrder);
  const availablePrograms = [...new Set([...groups, ...members].map(member => member.program || 'Unassigned'))];
  const colleges = collegeFilterOptions(availablePrograms, college);
  const matchesCollege = value => !college || collegeForProgram(value) === college;
  const programs = availablePrograms.filter(matchesCollege).sort();
  const grouped = new Map();
  const include = (rowYear, rowProgram) => (!year || year === rowYear) && (!program || program === rowProgram) && matchesCollege(rowProgram);
  for (const row of groups) {
    if (!include(row.year, row.program)) continue;
    const item = grouped.get(row.year) || { year: row.year, target: 0, submitted: 0, legacy: 0 };
    item.target += row.target;
    item.submitted += row.submitted;
    item.legacy += row.legacy || 0;
    grouped.set(row.year, item);
  }
  return { years, colleges, programs, rows: [...grouped.values()].sort((a, b) => yearOrder(a.year, b.year)) };
}
