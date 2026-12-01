import { useEffect, useRef } from 'react';
import { FilePenLine } from 'lucide-react';
import './SurveyDraftDialog.css';

export default function SurveyDraftDialog({ draft, onContinue, onDiscard, onNew }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    element.querySelector('.survey-draft-continue')?.focus();
    return () => { element.close(); document.body.style.overflow = previous; };
  }, []);
  return <dialog ref={dialog} className="survey-draft-dialog" aria-labelledby="survey-draft-title" aria-describedby="survey-draft-description"
    onCancel={event => { event.preventDefault(); onContinue(); }}>
    <div className="survey-draft-content">
      <span className="survey-draft-icon"><FilePenLine size={24} /></span>
      <h2 id="survey-draft-title">Continue your draft?</h2>
      <p id="survey-draft-description">You have unsaved {draft.surveyId ? 'changes to a tracer study' : 'work on a new tracer study'}. Pick up where you left off, or discard the draft.</p>
      <div className="survey-draft-details"><strong>{draft.form.title || 'Untitled tracer study'}</strong><span>Saved on this browser · {new Date(draft.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' })}</span></div>
      <div className="survey-draft-actions">
        <button type="button" className="survey-draft-discard" onClick={onDiscard}>{draft.surveyId ? 'Discard draft' : 'Start fresh'}</button>
        <button type="button" className="survey-draft-continue" onClick={onContinue} autoFocus>Continue editing</button>
      </div>
      {draft.surveyId && onNew && <button type="button" className="survey-draft-new" onClick={onNew}>Create a new form instead</button>}
    </div>
  </dialog>;
}
