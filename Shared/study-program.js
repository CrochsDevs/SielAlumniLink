export const STUDY_LEVELS = [
  { value: 'masters', label: "Master's Degree", title: 'Master’s' },
  { value: 'doctoral', label: 'Doctoral Degree (PhD / EdD / DBA)', title: 'Doctoral Degree' },
  { value: 'postdoctoral', label: 'Postdoctoral Studies', title: 'Postdoctoral Studies' },
];

export const STUDY_COURSE_HINT = 'Type just the course name, like Information Technology. Use one space between words.';

const courseName = /^\p{L}[\p{L}\p{M}\p{N}]*(?:['’-][\p{L}\p{M}\p{N}]+)*(?: [\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’-][\p{L}\p{M}\p{N}]+)*)*$/u;
const degreePrefix = /^(?:master(?:['’]s|s|al)?|phd|edd|dba|doctor(?:ate|al)?|postdoctoral|ma|ms|msc|mba|mit|meng|in)(?: |$)/i;
const connector = /^(?:a|an|and|for|in|of|or|the|to)$/i;

export function normalizeStudyCourse(value) {
  const course = typeof value === 'string' ? value.trim() : '';
  if (course.length > 200 || !courseName.test(course) || degreePrefix.test(course)) return '';
  return course.split(' ').map((word, index) => {
    if (index > 0 && connector.test(word)) return word.toLowerCase();
    if (/^[A-Z]{2,5}$/.test(word)) return word;
    return word.split('-').map(part => part[0].toUpperCase() + part.slice(1).toLowerCase()).join('-');
  }).join(' ');
}

export function formatStudyProgram(level, course) {
  const title = level === 'phd' ? 'PhD' : STUDY_LEVELS.find(option => option.value === level)?.title;
  return title && course ? `${title} in ${course}` : '';
}
