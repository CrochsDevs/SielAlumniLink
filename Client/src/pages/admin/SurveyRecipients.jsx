import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ADMIN_ROWS_PER_PAGE } from '../../utils/admin-pagination';
import { recipientStatus, responseAnchor } from '../../utils/survey-recipients';
import ContentSkeleton from '../../components/ui/Skeleton';
import DataPagination from '../../components/ui/data-pagination';
import { AdminButton } from '../../components/admin/AdminUI';

const dateFormat = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila',
});
const formatDate = value => Number.isFinite(Date.parse(value)) ? dateFormat.format(Date.parse(value)) : '—';
const filterClass = 'h-10 rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-900';
const responseLabels = {
  submitted: 'Responded', sent: 'Awaiting response', failed: 'Delivery failed', sending: 'Sending', error: 'Delivery unconfirmed', new: 'No response',
};

function recipientRows(invitations, responses) {
  const rows = new Map(invitations.map((row, index) => [row.authId ? `account-${row.authId}` : `invitation-${index}`, row]));
  responses.forEach((response, answerIndex) => {
    const key = response.authId ? `account-${response.authId}` : `answer-${answerIndex}`;
    const invite = rows.get(key);
    if (invite?.answerAnchor) return;
    rows.set(key, {
      ...invite,
      email: invite?.email || response.email,
      status: 'submitted',
      submittedAt: response.updatedAt || response.createdAt || invite?.submittedAt,
      answerAnchor: responseAnchor(response, answerIndex),
    });
  });
  return [...rows].map(([key, row]) => ({ ...row, key }));
}

export default function SurveyRecipients({ surveyId, responses, invitations, sent, loading, error, onRetry }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(ADMIN_ROWS_PER_PAGE);

  const rows = recipientRows(invitations, responses);
  const matching = rows.filter(row => (!filter || recipientStatus(row) === filter) && (row.email || '').toLowerCase().includes(query.trim().toLowerCase()));
  const responded = rows.filter(row => recipientStatus(row) === 'submitted').length;
  const awaiting = rows.filter(row => recipientStatus(row) === 'sent').length;
  const totalPages = Math.max(1, Math.ceil(matching.length / perPage));
  const currentPage = Math.min(page, totalPages);

  return <section aria-labelledby="survey-recipients-heading" className="admin-panel admin-data-table overflow-hidden">
    <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:px-5">
      <div>
        <h2 id="survey-recipients-heading" className="text-base font-semibold">Recipients</h2>
        {!loading && !error && <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">{sent} sent · {responded} responded · {awaiting} awaiting response</p>}
      </div>
      {!loading && !error && <div className="flex w-full flex-wrap gap-2 sm:w-auto">
        <input type="search" aria-label="Search recipient email" placeholder="Search recipient email" value={query}
          onChange={event => { setQuery(event.target.value); setPage(1); }} className={`${filterClass} min-w-0 flex-1`} />
        <select aria-label="Filter recipients by status" value={filter} onChange={event => { setFilter(event.target.value); setPage(1); }} className={filterClass}>
          <option value="">All statuses</option>
          {['submitted', 'sent', 'failed', 'sending'].map(value => <option key={value} value={value}>{responseLabels[value]}</option>)}
        </select>
      </div>}
    </div>
    {loading ? <div className="px-5 pb-4"><ContentSkeleton variant="table" count={3} label="Loading survey recipients" /></div>
      : error ? <div role="alert" className="flex flex-wrap items-center gap-3 px-5 pb-4 text-sm">
        <p>{error}</p><AdminButton variant="secondary" onClick={onRetry}>Retry</AdminButton>
      </div> : <>
        <div className="overflow-x-auto" role="region" aria-label="Survey recipients" tabIndex={0}>
          <table className="study-response-table" style={{ minWidth: 780 }}>
            <colgroup><col style={{ width: '32%' }} /><col style={{ width: '19%' }} /><col style={{ width: '19%' }} /><col style={{ width: '19%' }} /><col style={{ width: '11%' }} /></colgroup>
            <thead><tr>{['Email', 'Sent on', 'Status', 'Last submitted', 'Actions'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>
              {matching.slice((currentPage - 1) * perPage, currentPage * perPage).map(row => {
                const status = recipientStatus(row);
                return <tr key={row.key}>
                  <th scope="row">{row.email || 'Email unavailable'}</th>
                  <td>{formatDate(row.sentAt)}</td>
                  <td><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${status === 'submitted'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : status === 'failed'
                    ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'}`}>{responseLabels[status]}</span></td>
                  <td>{formatDate(row.submittedAt)}</td>
                  <td>{row.answerAnchor && <Link to={{ pathname: `/admin/surveys/${surveyId}/responses`, hash: `#${row.answerAnchor}` }} aria-label={`View response from ${row.email || 'respondent'}`}
                    className="font-semibold text-brand underline-offset-2 hover:underline">View response</Link>}</td>
                </tr>;
              })}
              {!matching.length && <tr><td colSpan={5} className="study-response-empty-cell">{rows.length ? 'No recipients match your filters.' : 'No invitations or responses recorded yet.'}</td></tr>}
            </tbody>
          </table>
        </div>
        <DataPagination page={currentPage} totalPages={totalPages} onPageChange={setPage} perPage={perPage}
          onPerPageChange={value => { setPerPage(value); setPage(1); }} totalItems={matching.length} itemLabel="recipients" />
      </>}
  </section>;
}
