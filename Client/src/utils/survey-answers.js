import { isConsentQuestion, consentAccepted } from '../../../Shared/survey-journey.js';
export const OTHER_PREFIX = 'Other: ';

export function isSurveyAnswerComplete(question, answer) {
  if (isConsentQuestion(question)) return consentAccepted(question, answer);
  const values = (Array.isArray(answer) ? answer : [answer ?? '']).map(String);
  if (question.type === 'rating' && values.some(value => value.trim() && !/^[1-5]$/.test(value))) return false;
  if (question.allowOther && values.some(value => value.startsWith(OTHER_PREFIX) && !value.slice(OTHER_PREFIX.length).trim())) return false;
  return question.required === false || values.some(value => value.trim());
}

export function surveyCompletion(questions, answers) {
  const required = questions.map((question, index) => ({ question, index }))
    .filter(({ question }) => question.required !== false || isConsentQuestion(question));
  const answered = required.filter(({ question, index }) => isSurveyAnswerComplete(question, answers[index])).length;
  return { total: required.length, answered, percent: required.length ? Math.round(answered / required.length * 100) : 100,
    ready: questions.every((question, index) => isSurveyAnswerComplete(question, answers[index])) };
}
