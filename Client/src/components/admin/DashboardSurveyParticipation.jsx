import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../utils/axios';
import DataPagination from '../ui/data-pagination';
import TableEmptyState from '../ui/TableEmptyState';
import ContentSkeleton from '../ui/Skeleton';
import { ADMIN_ROWS_PER_PAGE } from '../../utils/admin-pagination';
import { AdminSummaryCards } from './AdminUI';
import { dashboardPanel } from './DashboardOverview';
import { participationView } from '../../utils/survey-participation';

const selectClass = 'mt-1 w-full rounded-lg border border-zinc-300 bg-white p-2 text-sm dark:border-zinc-700 dark:bg-zinc-900';

function ResponseRateChart({ rows }) {
  return <figure className="rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4 sm:p-6 dark:border-zinc-700 dark:bg-zinc-950/30">
    <figcaption className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="font-semibold">Response rate by academic year</h3><p className="mt-1 text-xs text-zinc-500">Percentage of target alumni who submitted the selected questionnaire.</p></div>
      <div className="flex flex-wrap gap-4 text-xs text-zinc-500"><span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />Submitted</span><span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-zinc-200 dark:bg-zinc-700" />Not submitted</span></div>
    </figcaption>
    <div className="mt-6 max-h-[32rem] space-y-5 overflow-y-auto pr-2" aria-label="Response percentage graph">
      {rows.map(row => {
        const percent = Math.round(row.submitted / row.target * 1000) / 10;
        return <div key={row.year}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm"><strong className="font-medium">{row.year}</strong><span className="text-xs tabular-nums text-zinc-500">{row.submitted.toLocaleString()} / {row.target.toLocaleString()} submitted <strong className="ml-2 text-sm text-emerald-700 dark:text-emerald-400">{percent}%</strong></span></div>
          <div role="img" aria-label={`${row.year}: ${percent}% submitted, ${row.submitted} of ${row.target} target alumni; ${row.target - row.submitted} not submitted.`} title={`${row.year}: ${row.submitted} submitted / ${row.target} targets`} className="relative h-8 overflow-hidden rounded-md bg-zinc-200 dark:bg-zinc-700">
            <div className="absolute inset-0 flex justify-evenly" aria-hidden="true">{[25, 50, 75].map(tick => <span key={tick} className="h-full border-l border-white/60 dark:border-zinc-900/40" />)}</div>
            <div className="relative h-full rounded-md bg-emerald-600 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${percent}%` }} />
          </div>
        </div>;
      })}
    </div>
    <div className="mt-3 flex justify-between text-[11px] tabular-nums text-zinc-500" aria-hidden="true">{[0, 25, 50, 75, 100].map(value => <span key={value}>{value}%</span>)}</div>
    <p className="mt-4 text-xs text-zinc-500">Only academic years with questionnaire recipients are shown.</p>
  </figure>;
}

export default function DashboardSurveyParticipation({ revision }) {
  const [surveys, setSurveys] = useState([]);
  const [surveyId, setSurveyId] = useState('');
  const [alumni, setAlumni] = useState([]);
  const [year, setYear] = useState('');
  const [college, setCollege] = useState('');
  const [program, setProgram] = useState('');
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(ADMIN_ROWS_PER_PAGE);
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    Promise.all([api.get('/surveys', { params: { all: 'true' } }), api.get('/users', { params: { role: 'alumni' } })]).then(([response, users]) => {
      if (!active) return;
      const forms = response.data.data || [];
      setSurveys(forms);
      setAlumni(users.data.data || []);
      setSurveyId(previous => forms.some(form => form._id === previous) ? previous : forms[0]?._id || '');
    }).catch(() => { if (active) setError('Unable to load questionnaires or alumni academic years.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision, retry]);
  useEffect(() => {
    let active = true;
    setReport(null); setPage(1);
    if (!surveyId) return;
    setError('');
    api.get(`/surveys/${surveyId}/participation`).then(response => {
      if (active) setReport(response.data.data);
    }).catch(err => { if (active) setError(err.response?.data?.message || 'Unable to load response rates.'); });
    return () => { active = false; };
  }, [surveyId, revision, retry]);
  const groups = report?.groups || [];
  const { rows, years, colleges, programs } = participationView(groups, alumni, { year, college, program });
  const total = rows.reduce((sum, row) => ({ target: sum.target + row.target, submitted: sum.submitted + row.submitted }), { target: 0, submitted: 0 });
  const rate = (row, fixedDecimals = false) => row.target
    ? `${fixedDecimals ? (row.submitted / row.target * 100).toFixed(2) : Math.round(row.submitted / row.target * 1000) / 10}%`
    : '—';
  const pages = Math.max(1, Math.ceil(rows.length / perPage));
  const currentPage = Math.min(page, pages);
  return <section className={dashboardPanel + ' space-y-5'}>
    <div><h2 className="text-lg font-semibold">Questionnaire responses</h2><p className="mt-1 text-sm text-zinc-500">View submitted responses by academic year, college, and program.</p></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <label className="text-sm">Questionnaire<select className={selectClass} value={surveyId} onChange={event => setSurveyId(event.target.value)}><option value="">Choose questionnaire</option>{surveys.map(form => <option key={form._id} value={form._id}>{form.title}</option>)}</select></label>
      <label className="text-sm">Academic year<select className={selectClass} value={year} onChange={event => { setYear(event.target.value); setPage(1); }}><option value="">All academic years</option>{years.map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="text-sm">College<select className={selectClass} value={college} onChange={event => { setCollege(event.target.value); setProgram(''); setPage(1); }}><option value="">All colleges</option>{colleges.map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="text-sm">Program / course<select className={selectClass} value={program} onChange={event => { setProgram(event.target.value); setPage(1); }}><option value="">All programs</option>{programs.map(value => <option key={value}>{value}</option>)}</select></label>
    </div>
    {error ? <p role="alert">{error} <button className="underline" onClick={() => setRetry(value => value + 1)}>Retry</button></p> : loading || (surveyId && !report) ? (
      <ContentSkeleton variant="cards" count={4} label="Loading questionnaire response rates" />
    ) : !surveyId ? <p>Choose a questionnaire to view its response rate.</p> : <>
      <AdminSummaryCards items={[
        { label: 'Target alumni', value: total.target },
        { label: 'Submitted', value: total.submitted },
        { label: 'Not submitted', value: total.target - total.submitted },
        { label: 'Response rate', value: rate(total, true) },
      ]} />
      {!rows.length ? <TableEmptyState>This questionnaire has no recipients matching the selected filters. Manage recipients on <Link className="text-emerald-600 underline" to="/admin/surveys">General Survey</Link> to establish the questionnaire audience.</TableEmptyState> : <>
        <ResponseRateChart rows={rows} />
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Response rates by graduation academic year</caption><thead><tr>{['Academic year', 'Target alumni', 'Submitted', 'Not submitted', 'Response rate'].map(label => <th className="whitespace-nowrap p-3" scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{rows.slice((currentPage - 1) * perPage, currentPage * perPage).map(row => <tr className="border-t border-zinc-200 dark:border-zinc-700" key={row.year}><th scope="row" className="p-3 font-medium">{row.year}</th><td className="p-3">{row.target}</td><td className="p-3">{row.submitted}</td><td className="p-3">{row.target - row.submitted}</td><td className="min-w-40 p-3"><div className="flex items-center gap-3">{row.target > 0 && <progress className="w-24 accent-emerald-600" aria-label={`${row.year} response rate`} max={row.target} value={row.submitted} />}<strong>{rate(row)}</strong></div></td></tr>)}</tbody></table></div>
        <DataPagination page={currentPage} totalPages={pages} onPageChange={setPage} perPage={perPage} onPerPageChange={value => { setPerPage(value); setPage(1); }} totalItems={rows.length} itemLabel="academic years" />
      </>}
      <div className="space-y-2 text-xs text-zinc-500">
        <p>Unassigned means a recipient has no recorded graduation year.</p>
        {!!report?.outsideAudience && <p>{report.outsideAudience} additional respondent(s) submitted outside the recorded target audience. This questionnaire-wide count is excluded from the response rate and the filters above.</p>}
      </div>
    </>}
  </section>;
}
