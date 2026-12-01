const clean = value => String(value || '').trim().toLowerCase();
export const isIdentityEmail = question => ['text', 'paragraph', 'email', undefined].includes(question.type)
  && /^(?:your\s+)?e[ -]?mail(?:\s+address)?\s*[:*]?$/.test(clean(question.text));
const declines = value => /\b(?:do not|don't|does not) (?:give|grant|provide) (?:my )?(?:permission|consent)\b|\bi (?:decline|do not consent|don't consent)\b/.test(clean(value));
const accepts = value => /\bi (?:give|grant|provide) (?:my )?(?:permission|consent)\b|\bi consent\b/.test(clean(value));
export function isConsentQuestion(question) {
  return ['choice', 'dropdown', 'checkbox'].includes(question.type)
    && (question.options || []).some(declines) && (question.options || []).some(accepts);
}
export function consentAccepted(question, answer) {
  const values = Array.isArray(answer) ? answer : [answer];
  return values.some(value => question.options?.includes(value) && accepts(value)) && !values.some(declines);
}
export const consentDeclined = answer => (Array.isArray(answer) ? answer : [answer]).some(declines);
export function identityAnswers(questions, answers, email) {
  return questions.map((question, index) => isIdentityEmail(question) ? String(email || '').trim() : answers[index] ?? '');
}
const chapterTitle = items => {
  const text = items.map(({ question }) => question.text).join(' ').toLowerCase();
  if (/employ|company|occupation|salary|workplace|job|career/.test(text)) return 'Your career today';
  if (/curriculum|satisf|competenc|skill|recommend|feedback|training/.test(text)) return 'Looking back at CLSU';
  if (/further stud|postgraduate|master|doctor|after graduat/.test(text)) return 'Life after graduation';
  if (/name|address|birth|gender|sex|civil status|program|degree|graduat|contact/.test(text)) return 'About you';
  return 'Your alumni story';
};

export function journeyChapters(questions) {
  const chapters = [];
  let current = null, explicitTitle = '';
  questions.forEach((question, index) => {
    if (question.pageBreakBefore || index === 0) { current = null; explicitTitle = question.sectionTitle || ''; }
    if (isIdentityEmail(question) || isConsentQuestion(question)) return;
    if (!current || current.questions.length >= 4) {
      current = { questions: [], title: explicitTitle };
      chapters.push(current);
    }
    current.questions.push({ question, index });
  });
  return chapters.map(chapter => ({ ...chapter, title: chapter.title || chapterTitle(chapter.questions) }));
}
export function estimatedMinutes(questions) {
  const seconds = questions.reduce((total, question) => total + (isIdentityEmail(question) ? 0 : isConsentQuestion(question) ? 35 : question.type === 'paragraph' ? 50 : question.type === 'text' ? 25 : 15), 45);
  return Math.max(1, Math.ceil(seconds / 60));
}
