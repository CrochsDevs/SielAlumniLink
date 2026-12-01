import { useEffect, useMemo, useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import api from '../../utils/axios';
import { CLSU_PROGRAM_GROUPS } from '../../data/clsuPrograms';
import { canInviteRecipient, recipientStatus, recipientStatusLabel } from '../../utils/survey-recipients';
import './SendSurveyDialog.css';

const MAX_BATCH = 50;
const normalized = value => String(value || '').trim().toLowerCase();
const collegeFor = member => member.department || member.college || CLSU_PROGRAM_GROUPS.find(group => group.programs.some(program => normalized(program) === normalized(member.program)))?.college || 'Other / unmapped programs';
const dateLabel = value => value ? new Date(value).toLocaleString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';

export default function SendSurveyDialog({ survey, initialAuthId, onClose }) {
  const pending = useRef(false);
  const stop = useRef(false);
  const [surveys, setSurveys] = useState([]);
  const [surveyId, setSurveyId] = useState(survey?._id || '');
  const [members, setMembers] = useState([]);
  const [selected, setSelected] = useState(() => new Set(initialAuthId ? [String(initialAuthId)] : []));
  const [college, setCollege] = useState('');
  const [program, setProgram] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [statuses, setStatuses] = useState({});
  const [resend, setResend] = useState(false);
  const [loading, setLoading] = useState(true);
  const [statusLoading, setStatusLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [revision, setRevision] = useState(0);
  const [statusRevision, setStatusRevision] = useState(0);

  useEffect(() => () => { stop.current = true; }, []);
  useEffect(() => {
    if (!busy) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    Promise.all([api.get('/users', { params: { role: 'alumni' } }), api.get('/surveys', { params: { all: 'true' } })])
      .then(([users, forms]) => {
        if (!active) return;
        setMembers((users.data.data || []).filter(member => member.role === 'alumni' && member.authId && member.email));
        setSurveys((forms.data.data || []).filter(form => form.isActive));
      }).catch(err => { if (active) setError(err.response?.data?.message || 'Unable to load recipients. Please retry.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);
  useEffect(() => {
    if (!surveyId || busy) return;
    let active = true;
    let refreshing = false;
    const refresh = async () => {
      if (refreshing) return;
      refreshing = true; setStatusLoading(true);
      try {
        const response = await api.get(`/surveys/${surveyId}/invitations`);
        if (active) {
          const next = Object.fromEntries(response.data.data.map(row => [row.authId, row]));
          setStatuses(next);
          setSelected(previous => new Set([...previous].filter(id => canInviteRecipient(next[id], resend))));
        }
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Unable to load invitation statuses.');
      } finally { refreshing = false; if (active) setStatusLoading(false); }
    };
    void refresh();
    const interval = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => { active = false; clearInterval(interval); window.removeEventListener('focus', refresh); };
  }, [surveyId, revision, statusRevision, busy, resend]);

  const colleges = useMemo(() => [...new Set(members.map(collegeFor))].sort(), [members]);
  const programs = useMemo(() => [...new Set(members.filter(member => !college || collegeFor(member) === college).map(member => member.program).filter(Boolean))].sort(), [members, college]);
  const visible = members.filter(member => (!college || collegeFor(member) === college) && (!program || member.program === program)
    && (statusFilter === 'all' || recipientStatus(statuses[String(member.authId)]) === statusFilter)
    && normalized(`${member.name} ${member.email} ${member.program}`).includes(normalized(query)));
  const eligible = member => canInviteRecipient(statuses[String(member.authId)], resend);
  const recipients = members.filter(member => selected.has(String(member.authId)) && eligible(member));
  const toggle = member => setSelected(previous => {
    const next = new Set(previous), id = String(member.authId);
    if (next.has(id)) next.delete(id);
    else if (next.size < MAX_BATCH) next.add(id);
    return next;
  });
  const send = async () => {
    if (pending.current || loading || statusLoading || !surveyId || !recipients.length || error) return;
    pending.current = true; stop.current = false; setBusy(true); setError('');
    const batch = recipients.slice(0, MAX_BATCH);
    let completed = 0, sent = 0, failed = 0, skipped = 0;
    setProgress({ completed, total: batch.length, sent, failed, skipped });
    try {
      await api.post(`/surveys/${surveyId}/audience`, { authIds: batch.map(member => String(member.authId)) });
      for (const member of batch) {
        if (stop.current) break;
        const id = String(member.authId);
        try {
          const response = await api.post(`/surveys/${surveyId}/invitations`, { authId: id, resend });
          const row = response.data.data;
          setStatuses(previous => ({ ...previous, [id]: { ...previous[id], ...row } }));
          if (row.status === 'sent') sent++;
          else if (row.status === 'failed') failed++;
          else skipped++;
          if (row.status !== 'failed') setSelected(previous => { const next = new Set(previous); next.delete(id); return next; });
        } catch (err) {
          failed++;
          setStatuses(previous => ({ ...previous, [id]: { ...previous[id], status: 'error', message: err.response?.data?.message || 'Unable to confirm delivery. Refresh status before retrying.' } }));
          if ([401, 403, 429].includes(err.response?.status)) stop.current = true;
        }
        completed++;
        setProgress({ completed, total: batch.length, sent, failed, skipped });
      }
    } catch (err) { setError(err.response?.data?.message || 'Unable to save target audience. No emails were sent.'); }
    finally { pending.current = false; setBusy(false); }
  };

  return <section className="send-survey-page-panel" aria-label="Tracer study recipients">
    <div className="send-survey-body">
      <label className="send-survey-field">Tracer study<select value={surveyId} disabled={busy || loading || !!survey} onChange={event => { setSurveyId(event.target.value); setStatuses({}); setStatusLoading(!!event.target.value); setProgress(null); setSelected(new Set(initialAuthId ? [String(initialAuthId)] : [])); setResend(false); }}><option value="">Choose an active tracer study</option>{surveys.map(form => <option key={form._id} value={form._id}>{form.title}</option>)}</select></label>
      {!loading && !surveys.length && <p>No active tracer studies. Publish a study first.</p>}
      <div className="send-survey-filters">
        <label className="send-survey-field">Department / college<select value={college} disabled={busy} onChange={event => { setCollege(event.target.value); setProgram(''); }}><option value="">All departments / colleges</option>{colleges.map(value => <option key={value}>{value}</option>)}</select></label>
        <label className="send-survey-field">Program / course<select value={program} disabled={busy} onChange={event => setProgram(event.target.value)}><option value="">All programs</option>{programs.map(value => <option key={value}>{value}</option>)}</select></label>
      </div>
      <label className="send-survey-field">Find alumni<input type="search" value={query} disabled={busy} onChange={event => setQuery(event.target.value)} placeholder="Search by name, email or program" /></label>
      <label className="send-survey-field">Recipient status<select value={statusFilter} disabled={busy} onChange={event => { setStatusFilter(event.target.value); setSelected(new Set()); }}><option value="all">All recipients</option><option value="new">Not sent</option><option value="sent">Link sent · No response</option><option value="submitted">Responded</option><option value="failed">Delivery failed</option></select></label>
      <div className="send-survey-selection"><span>{recipients.length} selected · Up to {MAX_BATCH} per batch</span><div><button type="button" disabled={busy || !surveyId || statusLoading || loading || !visible.some(eligible)} onClick={() => setSelected(new Set(visible.filter(eligible).slice(0, MAX_BATCH).map(member => String(member.authId))))}>Select up to {MAX_BATCH}</button><button type="button" disabled={busy || !selected.size} onClick={() => setSelected(new Set())}>Clear selection</button><button type="button" disabled={busy || !surveyId || statusLoading} onClick={() => { setError(''); setStatusRevision(value => value + 1); }}>Refresh status</button></div></div>
      <div className="send-survey-recipients" aria-label="Alumni recipients" aria-busy={loading || statusLoading}>
        {loading ? <p>Loading alumni...</p> : !visible.length ? <p>No alumni match these filters.</p> : visible.map(member => {
          const id = String(member.authId), row = statuses[id];
          return <label key={id} className="send-survey-recipient"><input type="checkbox" checked={selected.has(id) && eligible(member)} disabled={busy || !surveyId || statusLoading || !eligible(member) || (!selected.has(id) && selected.size >= MAX_BATCH)} onChange={() => toggle(member)} /><span><strong>{member.name || member.email}</strong><span>{member.email}</span><small>{member.program || 'Program not provided'}</small></span><span className={`send-survey-status is-${recipientStatus(row)}`} title={row?.message}>{statusLoading ? 'Checking...' : recipientStatusLabel(row)}{row?.sentAt && <small>Last sent: {dateLabel(row.sentAt)}</small>}{row?.submittedAt && <small>Response: {dateLabel(row.submittedAt)}</small>}{row?.sentAt && Date.parse(row.expiresAt) < Date.now() && <small>Link expired · Resend required</small>}{row?.delivery === 'failed' && row?.sentAt && <small>Last resend failed</small>}{row?.message && <small>{row.message}</small>}</span></label>;
        })}
      </div>
      <label className="send-survey-resend"><input type="checkbox" checked={resend} disabled={busy} onChange={event => { setResend(event.target.checked); setSelected(new Set()); }} /> Allow repeat invitations, including alumni who already responded</label>
      <p className="send-survey-note">Selected recipients are saved as the target audience before sending, including failed or stopped deliveries. Graduation academic year is loaded automatically from their saved graduation batch. Previously sent links and completed responses are excluded by default, even after a link expires. Enable repeat invitations, then select recipients to send again. A successful resend replaces the previous link; a new response updates the existing answer. Sent means the email provider accepted delivery. Status refreshes every 30 seconds.</p>
      {error && <p role="alert" className="send-survey-error">{error} <button type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></p>}
      {progress && <p role="status" className="send-survey-progress">{busy ? 'Sending' : 'Batch finished'}: {progress.completed}/{progress.total} processed · {progress.sent} accepted · {progress.failed} failed · {progress.skipped} skipped{!busy && progress.completed < progress.total ? ' · Remaining recipients were not sent.' : ''}</p>}
    </div>
    <div className="send-survey-footer">{busy ? <button type="button" onClick={() => { stop.current = true; }}>Stop after current email</button> : <button type="button" onClick={onClose}>Back</button>}<button type="button" className="send-survey-submit" disabled={busy || loading || statusLoading || !!error || !surveyId || !recipients.length} onClick={send}><Mail size={17} />{busy ? 'Sending...' : `Send to ${recipients.length} alumni`}</button></div>
  </section>;
}
