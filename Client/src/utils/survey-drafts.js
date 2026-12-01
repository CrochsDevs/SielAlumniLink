const prefix = owner => `siel:survey-draft:v1:${encodeURIComponent(owner)}:`;
const key = (owner, surveyId) => `${prefix(owner)}${surveyId || 'new'}`;

function validDraft(draft, owner) {
  return draft?.version === 1 && draft.owner === String(owner) &&
    (draft.surveyId === null || typeof draft.surveyId === 'string') &&
    Number.isFinite(Date.parse(draft.updatedAt)) &&
    typeof draft.form?.title === 'string' && typeof draft.form.description === 'string' &&
    typeof draft.form.isActive === 'boolean' && Array.isArray(draft.form.questions) &&
    draft.form.questions.every(q => q && typeof q.text === 'string' && typeof q.type === 'string' &&
      Array.isArray(q.options) && q.options.every(option => typeof option === 'string'));
}

export function readSurveyDraft(owner, surveyId) {
  if (!owner) return null;
  try {
    const draft = JSON.parse(localStorage.getItem(key(owner, surveyId)));
    return validDraft(draft, owner) && draft.surveyId === (surveyId || null) ? draft : null;
  } catch { return null; }
}

export function saveSurveyDraft(owner, surveyId, form) {
  if (!owner) return false;
  try {
    localStorage.setItem(key(owner, surveyId), JSON.stringify({
      version: 1, owner: String(owner), surveyId: surveyId || null, form, updatedAt: new Date().toISOString(),
    }));
    return true;
  } catch { return false; }
}

export function removeSurveyDraft(owner, surveyId) {
  if (!owner) return;
  try { localStorage.removeItem(key(owner, surveyId)); } catch { /* Storage may be disabled. */ }
}

export function latestSurveyDraft(owner) {
  if (!owner) return null;
  try {
    const drafts = Object.keys(localStorage).filter(item => item.startsWith(prefix(owner)))
      .map(item => { try { return JSON.parse(localStorage.getItem(item)); } catch { return null; } })
      .filter(draft => validDraft(draft, owner));
    return drafts.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0] || null;
  } catch { return null; }
}

// A choice made in the library restores once; a later refresh asks again.
export function consumeSurveyDraftResume(token) {
  if (!token || typeof token !== 'string') return false;
  try {
    const resumeKey = `siel:survey-draft:resume:${token}`;
    if (sessionStorage.getItem(resumeKey)) return false;
    sessionStorage.setItem(resumeKey, 'used');
    return true;
  } catch { return false; }
}
