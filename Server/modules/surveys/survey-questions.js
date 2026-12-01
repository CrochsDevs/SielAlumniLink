import { isConsentQuestion, consentAccepted } from '../../../Shared/survey-journey.js';
const questionTypes = new Set(['text', 'paragraph', 'choice', 'dropdown', 'checkbox', 'rating']);

// Page breaks belong to the following question so answers retain their indices.
export function normalizeSurveyQuestions(questions) {
  return Array.isArray(questions)
    ? questions.filter(q => q && q.text && String(q.text).trim()).map((q, index) => ({
        text: String(q.text).trim(),
        type: questionTypes.has(q.type) ? q.type : 'text',
        options: Array.isArray(q.options) ? q.options.filter(Boolean) : [],
        pageBreakBefore: index > 0 && q.pageBreakBefore === true,
        sectionTitle: typeof q.sectionTitle === 'string' ? q.sectionTitle.trim().slice(0, 255) : '',
        required: q.required !== false,
        allowOther: ['choice', 'checkbox', 'dropdown'].includes(q.type) && q.allowOther === true,
      }))
    : [];
}

export function normalizeSurveyAnswers(questions, answers) {
  if (!Array.isArray(answers)) throw Object.assign(new Error('Please provide answers'), { status: 400 });
  return (questions || []).map((question, index) => {
    if (isConsentQuestion(question) && !consentAccepted(question, answers[index])) {
      throw Object.assign(new Error('Consent is required to participate in this tracer study'), { status: 400 });
    }
    const answer = question.type === 'checkbox' && Array.isArray(answers[index])
      ? [...new Set(answers[index].map(value => String(value ?? '')).filter(value => value.trim()))]
      : String(answers[index] ?? '');
    const selections = Array.isArray(answer) ? answer : [answer];
    if (question.type === 'rating' && String(answer).trim() && !/^[1-5]$/.test(String(answer))) {
      throw Object.assign(new Error(`Choose a rating from 1 to 5 for question ${index + 1}`), { status: 400 });
    }
    const emptyOther = question.allowOther && selections.some(value => value.startsWith('Other: ') && !value.slice(7).trim());
    if (emptyOther) throw Object.assign(new Error(`Please specify Other for question ${index + 1}`), { status: 400 });
    if (question.required !== false && !selections.some(value => value.trim())) {
      throw Object.assign(new Error(`Please answer required question ${index + 1}`), { status: 400 });
    }
    return answer;
  });
}
