import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Plus, Trash2, X, FileText, ArrowLeft, BarChart3, Users, RefreshCw, Save, Check, AlignLeft, AlignJustify, CircleDot, SquareCheck, CircleChevronDown, Star, BetweenHorizontalStart } from "lucide-react";
import { gooeyToast as toast } from "goey-toast";
import AdminSidebar from "../../layout/sidebar/admin/adminSidebar";
import AdminTopbar from "../../layout/topbar/alumni/adminTopbar";
import { AdminButton, AdminSwitch } from "../../components/admin/AdminUI";
import ContentSkeleton from "../../components/ui/Skeleton";
import DataPagination from "../../components/ui/data-pagination";
import AutoGrowTextarea from "../../components/ui/AutoGrowTextarea";
import SurveyDraftDialog from "./SurveyDraftDialog";
import SurveyRecipients from "./SurveyRecipients";
import { invitationTotals, responseAnchor } from "../../utils/survey-recipients";
import { ADMIN_ROWS_PER_PAGE } from "../../utils/admin-pagination";
import { readSurveyDraft, saveSurveyDraft, removeSurveyDraft, consumeSurveyDraftResume } from "../../utils/survey-drafts";
import { useAuth } from "../../context/useAuth";
import api from "../../utils/axios";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import "./AdminSurveyFormPage.css";

function ResponseCellText({ text }) {
  const [expanded, setExpanded] = useState(false);
  return <button type="button" className={`study-response-cell-text${expanded ? ' is-expanded' : ''}`}
    aria-expanded={expanded} aria-label={`${expanded ? 'Collapse' : 'Expand'}: ${text}`}
    title={expanded ? 'Click to collapse' : text}
    onClick={() => setExpanded(value => !value)}>{text}</button>;
}

function SurveyResponseSummary({ form, count, label }) {
  return <div className="study-surface study-response-summary">
    <div><span className="study-eyebrow">GENERAL SURVEY</span><h2>{form.title}</h2><p>{form.description || 'Answers submitted by your alumni.'}</p></div>
    <div className="study-response-total"><strong>{count ?? '—'}</strong><span>{label}</span></div>
  </div>;
}

const EMPTY_FORM = {
  title: "",
  description: "",
  campaignAcademicYear: "",
  isActive: true,
  questions: [{ text: "", type: "text", options: [] }],
};

const QUESTION_TYPES = [
  { value: "text", label: "Short answer", icon: AlignLeft },
  { value: "paragraph", label: "Paragraph", icon: AlignJustify },
  { value: "choice", label: "Multiple choice", icon: CircleDot },
  { value: "dropdown", label: "Dropdown", icon: CircleChevronDown },
  { value: "checkbox", label: "Checkboxes", icon: SquareCheck },
  { value: "rating", label: "Rating (1-5)", icon: Star },
];

export default function AdminSurveyFormPage() {
  const { user } = useAuth();
  const { surveyId } = useParams();
  const { pathname, search, hash, state: navigationState } = useLocation();
  const navigate = useNavigate();
  const responsesView = pathname.endsWith('/responses');
  const recipientsView = responsesView && new URLSearchParams(search).get('view') === 'recipients';
  const responsesPath = `/admin/surveys/${surveyId}/responses`;
  const editing = Boolean(surveyId);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [form, setFormState] = useState(EMPTY_FORM);
  const [draftRecovery, setDraftRecovery] = useState(null);
  const [draftStatus, setDraftStatus] = useState('');
  const formRef = useRef(EMPTY_FORM);
  const baseline = useRef('');
  const resumeDecision = useRef(null);
  const initializedDraftKey = useRef(null);
  const owner = user?.authId || user?._id;
  const draftKey = `${owner}:${surveyId || 'new'}`;
  const initializeForm = useCallback(next => {
    formRef.current = next;
    setFormState(next);
    baseline.current = JSON.stringify(next);
    setDraftRecovery(null); setDraftStatus('');
    initializedDraftKey.current = responsesView ? null : `${owner}:${surveyId || 'new'}`;
    if (responsesView) return;
    const draft = readSurveyDraft(owner, surveyId);
    if (!draft) return;
    if (JSON.stringify(draft.form) === baseline.current) { removeSurveyDraft(owner, surveyId); return; }
    const resumeKey = `${owner}:${surveyId || 'new'}:${navigationState?.resumeDraftToken || ''}`;
    if (resumeDecision.current?.key !== resumeKey) {
      resumeDecision.current = { key: resumeKey, resume: consumeSurveyDraftResume(navigationState?.resumeDraftToken) };
    }
    if (resumeDecision.current.resume) {
      formRef.current = draft.form; setFormState(draft.form); setDraftStatus('Draft restored on this browser');
    } else setDraftRecovery(draft);
  }, [owner, surveyId, responsesView, navigationState?.resumeDraftToken]);
  const setForm = update => {
    const next = typeof update === 'function' ? update(formRef.current) : update;
    formRef.current = next;
    setFormState(next);
    if (initializedDraftKey.current !== draftKey || responsesView || draftRecovery) return;
    if (JSON.stringify(next) === baseline.current) {
      removeSurveyDraft(owner, surveyId); setDraftStatus('');
    } else {
      setDraftStatus(saveSurveyDraft(owner, surveyId, next) ? 'Draft saved on this browser' : 'Draft could not be saved on this browser. Save your changes before leaving.');
    }
  };
  const continueDraft = () => {
    formRef.current = draftRecovery.form;
    setFormState(draftRecovery.form);
    setDraftRecovery(null); setDraftStatus('Draft restored on this browser');
  };
  const discardDraft = () => {
    removeSurveyDraft(owner, surveyId);
    setDraftRecovery(null); setDraftStatus('');
  };
  const [responses, setResponses] = useState([]);
  const [responsePage, setResponsePage] = useState(1);
  const [responsesPerPage, setResponsesPerPage] = useState(ADMIN_ROWS_PER_PAGE);
  const responsePages = Math.max(1, Math.ceil(responses.length / responsesPerPage));
  const linkedResponseIndex = hash.startsWith('#survey-answer-')
    ? responses.findIndex((response, index) => `#${responseAnchor(response, index)}` === hash)
    : -1;
  const activeResponsePage = linkedResponseIndex >= 0 ? Math.floor(linkedResponseIndex / responsesPerPage) + 1 : Math.min(responsePage, responsePages);
  const responseOffset = (activeResponsePage - 1) * responsesPerPage;
  const changeResponsePage = page => {
    setResponsePage(page);
    if (hash) navigate({ pathname, search }, { replace: true });
  };
  const [loading, setLoading] = useState(Boolean(surveyId));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [revision, setRevision] = useState(0);
  const [invitationResult, setInvitationResult] = useState(null);
  const invitationKey = `${surveyId}:${revision}`;
  const invitationData = invitationResult?.key === invitationKey ? invitationResult : null;
  const totals = invitationData?.rows ? invitationTotals(invitationData.rows) : null;
  const recipientCount = totals?.sent ?? null;
  const responseCount = totals?.submitted ?? (responsesView && !loading && !error ? responses.length : null);
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    initializedDraftKey.current = null;
    setDraftRecovery(null);
    setError(''); setSaveError('');
    if (!surveyId) { initializeForm(EMPTY_FORM); setLoading(false); return () => controller.abort(); }
    setLoading(true);
    const endpoint = responsesView ? `/surveys/${surveyId}/results` : `/surveys/${surveyId}`;
    api.get(endpoint, { signal: controller.signal }).then(response => {
      if (!active) return;
      const data = responsesView ? response.data.data.survey : response.data.data;
      if (!data?._id) throw new Error('Tracer study not found.');
      initializeForm({ campaignAcademicYear: data.campaignAcademicYear || '', title: data.title || '', description: data.description || '', isActive: data.isActive !== false,
        questions: data.questions?.length ? data.questions.map(q => ({ ...q, options: [...(q.options || [])] })) : [{ text: '', type: 'text', options: [] }] });
      setResponses(responsesView ? response.data.data.responses || [] : []);
    }).catch(err => {
      if (active) setError(err.response?.status === 404 ? 'Tracer study not found.' : err.response?.data?.message || 'Unable to load this survey. Please try again.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [surveyId, responsesView, revision, initializeForm]);
  useEffect(() => {
    if (!surveyId) return;
    const controller = new AbortController();
    api.get(`/surveys/${surveyId}/invitations`, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setInvitationResult({ key: invitationKey, rows: data.data || [] });
      })
      .catch(err => {
        if (!controller.signal.aborted) setInvitationResult({ key: invitationKey, error: err.response?.data?.message || 'Unable to load survey recipients.' });
      });
    return () => controller.abort();
  }, [surveyId, invitationKey]);
  useEffect(() => {
    if (!responsesView || recipientsView || loading || !hash.startsWith('#survey-answer-')) return;
    const row = document.getElementById(hash.slice(1));
    if (!row) return;
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'start', inline: 'nearest' });
  }, [activeResponsePage, hash, loading, recipientsView, responsesView]);
  const setQuestion = (i, patch) => {
    setForm((prev) => ({
      ...prev,
      questions: prev.questions.map((q, j) =>
        j === i ? { ...q, ...patch } : q,
      ),
    }));
  };

  const addQuestion = () => {
    setForm((prev) => ({
      ...prev,
      questions: [...prev.questions, { text: "", type: "text", options: [] }],
    }));
  };

  const addSection = () => {
    setForm(previous => ({ ...previous, questions: [...previous.questions,
      { text: '', type: 'text', options: [], pageBreakBefore: true,
        sectionTitle: `Section ${previous.questions.filter(q => q.pageBreakBefore).length + 2}` }] }));
  };

  const removeQuestion = (i) => {
    setForm(previous => {
      const questions = previous.questions.map(question => ({ ...question }));
      const removed = questions[i];
      const next = questions[i + 1];
      if (next && !next.pageBreakBefore && (i === 0 || removed.pageBreakBefore)) {
        next.pageBreakBefore = i > 0;
        next.sectionTitle = removed.sectionTitle || '';
      }
      return { ...previous, questions: questions.filter((_, index) => index !== i) };
    });
  };

  const addOption = (qi) => {
    setForm((prev) => ({
      ...prev,
      questions: prev.questions.map((q, j) =>
        j === qi ? { ...q, options: [...(q.options || []), ""] } : q,
      ),
    }));
  };

  const setOption = (qi, oi, val) => {
    setForm((prev) => ({
      ...prev,
      questions: prev.questions.map((q, j) =>
        j === qi
          ? { ...q, options: q.options.map((o, k) => (k === oi ? val : o)) }
          : q,
      ),
    }));
  };

  const removeOption = (qi, oi) => {
    setForm((prev) => ({
      ...prev,
      questions: prev.questions.map((q, j) =>
        j === qi ? { ...q, options: q.options.filter((_, k) => k !== oi) } : q,
      ),
    }));
  };

  const handleSave = async event => {
    event.preventDefault();
    if (pending.current) return;
    if (form.questions.some(q => q.pageBreakBefore && !q.text.trim())) {
      setSaveError('Add a question to each new section before saving.'); return;
    }
    const questions = form.questions.filter(q => q.text.trim());
    if (!form.title.trim() || !questions.length) { setSaveError('Add a title and at least one question.'); return; }
    pending.current = true; setSaving(true); setSaveError('');
    try {
      const payload = { ...form, title: form.title.trim(), questions };
      const response = editing ? await api.put(`/surveys/${surveyId}`, payload) : await api.post('/surveys', payload);
      removeSurveyDraft(owner, surveyId);
      const savedData = response.data.data || payload;
      const savedForm = { campaignAcademicYear: savedData.campaignAcademicYear || '', title: savedData.title || '', description: savedData.description || '',
        isActive: savedData.isActive !== false, questions: savedData.questions || questions };
      baseline.current = JSON.stringify(savedForm);
      formRef.current = savedForm; setFormState(savedForm); setDraftStatus('');
      toast.success('Tracer study saved');
      if (!editing) navigate(`/admin/surveys/${response.data.data._id}/edit`, { replace: true });
    } catch (err) { setSaveError(err.response?.data?.message || 'Unable to save. Your changes are still here. Please try again.'); }
    finally { pending.current = false; setSaving(false); }
  };
  return <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
    {!responsesView && draftRecovery && <SurveyDraftDialog draft={draftRecovery} onContinue={continueDraft} onDiscard={discardDraft}
      onNew={() => { setDraftRecovery(null); navigate('/admin/surveys/new'); }} />}
    <AdminSidebar user={user} mobileOpen={sidebarOpen} setMobileOpen={setSidebarOpen} />
    <div className="lg:pl-64">
      <AdminTopbar user={user} title="General Survey" onMenuClick={() => setSidebarOpen(true)} />
      <main className={`workspace-page study-workspace mx-auto ${responsesView ? 'study-response-workspace' : ''}`}>
        <div className="study-topline">
          <Link to="/admin/surveys" className="study-button study-button-secondary"><ArrowLeft size={17} aria-hidden="true" /> Back to surveys</Link>
          <span className="study-mode">{recipientsView ? 'Form recipients' : responsesView ? 'Form responses' : editing ? 'Form editor' : 'New form'}</span>
        </div>
        <header className="study-page-heading">
          <div className="study-heading-copy">
            <h1>{recipientsView ? 'Recipients' : responsesView ? 'Responses' : editing ? 'Edit survey' : 'Create survey'}</h1>
            <p>{recipientsView ? 'Track invitations and see who has responded.' : responsesView ? 'Review the answers submitted for this survey.' : 'Make it easy for alumni to share their experience.'}</p>
          </div>
          {!loading && !error && (responsesView ? <button type="button" className="study-button study-button-secondary" onClick={() => setRevision(value => value + 1)}><RefreshCw size={16} /> Refresh</button> :
            <button type="submit" form="tracer-study-editor" className="study-button study-button-primary" disabled={saving}><Save size={16} />{saving ? 'Saving...' : editing ? 'Save changes' : 'Create survey'}</button>)}
        </header>
        <nav aria-label="Form views" className="study-view-tabs">
          <button type="button" aria-current={!responsesView ? 'page' : undefined} disabled={saving} onClick={() => { if (responsesView) navigate(`/admin/surveys/${surveyId}/edit`); }}><FileText size={16} /> Questions</button>
          {editing && <>
            <button type="button" aria-current={responsesView && !recipientsView ? 'page' : undefined} disabled={saving} onClick={() => { if (!responsesView || recipientsView) navigate(responsesPath); }}><BarChart3 size={16} /> Responses {responseCount !== null && <span>{responseCount}</span>}</button>
            <button type="button" aria-current={recipientsView ? 'page' : undefined} disabled={saving} onClick={() => { if (!recipientsView) navigate(`${responsesPath}?view=recipients`); }}><Users size={16} /> Recipients {recipientCount !== null && <span>{recipientCount}</span>}</button>
          </>}
          {!loading && !error && <span className="study-tab-note">{form.questions.length} {form.questions.length === 1 ? 'question' : 'questions'}</span>}
        </nav>
        <div className={`study-canvas ${responsesView ? 'study-responses-canvas' : ''}`}>
          {loading ? <ContentSkeleton variant="cards" count={3} label="Loading survey..." /> : error ? <div role="alert" className="study-surface study-error"><p>{error}</p><AdminButton variant="secondary" onClick={() => setRevision(value => value + 1)}>Retry</AdminButton></div> : responsesView ? (
            <section aria-label={recipientsView ? 'Form recipients' : 'Form responses'} className="study-response-list">
              <SurveyResponseSummary form={form} count={recipientsView ? recipientCount : responses.length}
                label={recipientsView ? 'Total recipients' : responses.length === 1 ? 'response' : 'responses'} />
              {recipientsView ? <SurveyRecipients key={invitationKey} surveyId={surveyId} responses={responses}
                invitations={invitationData?.rows || []} sent={recipientCount} loading={!invitationData}
                error={invitationData?.error} onRetry={() => setRevision(value => value + 1)} /> : (
              <div className="admin-panel admin-data-table study-response-table-panel">
                <div className="study-response-table-scroll" role="region" aria-label="Scrollable responses table" tabIndex={0}>
                  <table className="study-response-table" aria-label="Tracer study responses" style={{ minWidth: 500 + form.questions.length * 260 }}>
                    <caption className="sr-only">Responses to {form.title}. One row per respondent.</caption>
                    <colgroup><col style={{ width: 260 }} /><col style={{ width: 240 }} />{form.questions.map((_, index) => <col key={index} style={{ width: 260 }} />)}</colgroup>
                    <thead><tr>
                      <th scope="col">Email</th>
                      <th scope="col">Last submitted</th>
                      {form.questions.map((question, index) => <th key={index} scope="col"><span className="study-response-question-label">Question {index + 1}</span><ResponseCellText text={question.text} /></th>)}
                    </tr></thead>
                    <tbody>
                      {responses.length === 0 ? <tr><td colSpan={form.questions.length + 2} className="study-response-empty-cell">
                        <div className="study-response-empty-content">
                          <FileText size={36} strokeWidth={1.5} aria-hidden="true" />
                          <span>No responses yet. Submitted answers will appear here.</span>
                        </div>
                      </td></tr> : responses.slice(responseOffset, responseOffset + responsesPerPage).map((response, pageIndex) => {
                        const index = responseOffset + pageIndex;
                        const dateValue = response.updatedAt || response.createdAt;
                        const date = dateValue ? new Date(dateValue) : null;
                        return <tr key={response._id || index} id={responseAnchor(response, index)} className="scroll-mt-24 target:outline-2 target:-outline-offset-2 target:outline-brand" tabIndex={-1}>
                          <th scope="row">{response.email || 'Respondent'}</th>
                          <td>{date && Number.isFinite(+date) ? date.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' }) : 'Not available'}</td>
                          {form.questions.map((_, questionIndex) => <td key={questionIndex}><ResponseCellText text={Array.isArray(response.answers?.[questionIndex]) ? response.answers[questionIndex].join(', ') || 'No answer' : String(response.answers?.[questionIndex] ?? '') || 'No answer'} /></td>)}
                        </tr>;
                      })}
                    </tbody>
                  </table>
                </div>
                <DataPagination page={activeResponsePage} totalPages={responsePages} onPageChange={changeResponsePage}
                  perPage={responsesPerPage} onPerPageChange={value => { setResponsesPerPage(value); changeResponsePage(1); }}
                  totalItems={responses.length} itemLabel="responses" />
              </div>
              )}
            </section>
          ) : <form id="tracer-study-editor" onSubmit={handleSave} className="study-editor">
            {saveError && <p role="alert" className="study-save-error">{saveError}</p>}
            <fieldset disabled={saving}>
              <section className="study-surface study-intro">
                <div className="study-intro-caption"><span className="study-eyebrow">FORM DETAILS</span><span className={`study-status ${form.isActive ? 'is-active' : ''}`}>{form.isActive && <Check size={12} />}{form.isActive ? 'Active' : 'Draft'}</span></div>
                <label className="study-field-label" htmlFor="study-title">Form title</label>
                <AutoGrowTextarea id="study-title" className="study-title-input" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} aria-label="Survey title" placeholder="Untitled survey" required />
                <label className="study-field-label" htmlFor="study-academic-year">Questionnaire academic year (optional)</label>
                <input id="study-academic-year" className="study-description-input" placeholder="2025-2026" maxLength={9} pattern="[0-9]{4}-[0-9]{4}" value={form.campaignAcademicYear || ''} onChange={event => setForm({ ...form, campaignAcademicYear: event.target.value })} />
                <label className="study-field-label study-description-label" htmlFor="study-description">Description <span>(optional)</span></label>
                <AutoGrowTextarea id="study-description" className="study-description-input" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} aria-label="Form description" placeholder="Tell alumni what this form is about..." rows={2} />
              </section>
              <div className="study-questions-heading"><h2>Questions</h2><span>Add sections to split the form into pages.</span></div>
              <div className="study-question-list">
                {form.questions.map((q, i) => <div key={i} className="study-question-group">
                  {(i === 0 || q.pageBreakBefore) && <section className="study-section-divider" aria-label={`Section starting at question ${i + 1}`}>
                    <div className="study-section-caption"><span><BetweenHorizontalStart size={16} /> Section {form.questions.slice(0, i + 1).filter((item, index) => index === 0 || item.pageBreakBefore).length}</span>
                      {i > 0 && <button type="button" onClick={() => setQuestion(i, { pageBreakBefore: false, sectionTitle: '' })} aria-label={`Remove page break before question ${i + 1}`}>Remove page break</button>}
                    </div>
                    <AutoGrowTextarea aria-label={`Section title before question ${i + 1}`} placeholder="Section title" value={q.sectionTitle || ''} maxLength={255} onChange={e => setQuestion(i, { sectionTitle: e.target.value })} />
                    <p>{i === 0 ? 'Alumni start on this page.' : 'Alumni select Next to continue to this page.'}</p>
                  </section>}
                  <section key={i} className="study-surface study-question" aria-label={`Question ${i + 1} card`}>
                  <div className="study-question-toolbar"><span className="study-question-number">Question {i + 1}</span>
                    <div className="study-type-control">
                      <Select value={q.type} onValueChange={type => setQuestion(i, { type })} disabled={saving}>
                        <SelectTrigger aria-label={`Question ${i + 1} type`} className="study-type-trigger"><SelectValue /></SelectTrigger>
                        <SelectContent align="end" className="study-type-menu">
                          {QUESTION_TYPES.map(({ value, label, icon: Icon }) => <SelectItem key={value} value={value} className="study-type-option"><span className="flex items-center gap-2.5"><Icon size={16} aria-hidden="true" />{label}</span></SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <label className="sr-only" htmlFor={`study-question-${i}`}>Question {i + 1}</label>
                  <AutoGrowTextarea id={`study-question-${i}`} className="study-question-input" value={q.text} onChange={e => setQuestion(i, { text: e.target.value })} placeholder="Type your question here" />
                  {['choice', 'dropdown', 'checkbox'].includes(q.type) ? <div className="study-options">
                    {(q.options || []).map((option, oi) => <div key={oi} className="study-option-row">
                      <span aria-hidden="true" className={`study-option-marker ${q.type === 'checkbox' ? 'is-square' : ''}`} />
                      <AutoGrowTextarea aria-label={`Question ${i + 1} option ${oi + 1}`} value={option} placeholder={`Option ${oi + 1}`} onChange={e => setOption(i, oi, e.target.value)} />
                      {(q.options || []).length > 1 && <button type="button" className="study-icon-button" onClick={() => removeOption(i, oi)} aria-label={`Remove option ${oi + 1} from question ${i + 1}`}><X size={16} /></button>}
                    </div>)}
                    {q.allowOther && <div className="study-option-row study-other-preview">
                      <span aria-hidden="true" className={`study-option-marker ${q.type === 'checkbox' ? 'is-square' : ''}`} />
                      <span className="study-other-answer">Other: <span>Alumni can write their own answer</span></span>
                      <button type="button" className="study-icon-button" aria-label={`Remove Other from question ${i + 1}`} onClick={() => setQuestion(i, { allowOther: false })}><X size={16} /></button>
                    </div>}
                    <div className="study-option-actions">
                      <button type="button" className="study-add-option" onClick={() => addOption(i)}><Plus size={15} /> Add option</button>
                      {!q.allowOther && <button type="button" className="study-add-option" onClick={() => setQuestion(i, { allowOther: true })}><Plus size={15} /> Other</button>}
                    </div>
                  </div> : q.type === 'rating' ? <div className="study-rating-preview" aria-label="Rating preview">{[1, 2, 3, 4, 5].map(n => <span key={n}>{n}</span>)}</div> : <div className={`study-answer-preview ${q.type === 'paragraph' ? 'is-paragraph' : ''}`} aria-hidden="true"><span>{q.type === 'paragraph' ? 'Long answer text' : 'Short answer text'}</span><div /></div>}
                  <div className="study-question-footer"><span>{QUESTION_TYPES.find(type => type.value === q.type)?.label}</span>
                    <div className="study-required-control"><AdminSwitch label="Required" checked={q.required !== false} onChange={required => setQuestion(i, { required })} disabled={saving} /></div>
                    {i > 0 && !q.pageBreakBefore && <button type="button" className="study-break-button" onClick={() => setQuestion(i, { pageBreakBefore: true })}><BetweenHorizontalStart size={15} /> Start new page</button>}
                    {form.questions.length > 1 && <button type="button" className="study-delete-question" aria-label={`Remove question ${i + 1}`} onClick={() => removeQuestion(i)}><Trash2 size={15} /> Remove</button>}
                  </div>
                </section></div>)}
              </div>
              <div className="study-add-controls">
                <button type="button" className="study-add-question" onClick={addQuestion}><span><Plus size={19} /></span> Add question</button>
                <button type="button" className="study-add-question" onClick={addSection}><span><BetweenHorizontalStart size={19} /></span> Add section</button>
              </div>
              <section className="study-surface study-publish-settings">
                <div><h2>Form availability</h2><p>Control whether alumni can answer this form.</p></div>
                <label><input type="checkbox" checked={form.isActive} onChange={e => setForm({ ...form, isActive: e.target.checked })} /> Visible to alumni</label>
              </section>
              {draftStatus && <p role="status" className="study-draft-status">{draftStatus}</p>}
              <div className="study-editor-footer"><span>{form.questions.length} {form.questions.length === 1 ? 'question' : 'questions'} in this form</span><button type="button" className="study-button study-button-secondary" onClick={() => navigate('/admin/surveys')}>Cancel</button></div>
            </fieldset>
          </form>}
        </div>
      </main>
    </div>
  </div>;
}
