import TableEmptyState from "../ui/TableEmptyState";
import { useId, useState } from "react";
import { Search } from "lucide-react";
import { TracerDetailsButton, TracerDetailsDialog, TracerStatusBadge } from "./TracerRecordUI";
import { TRACER_COLUMN_WIDTH } from "./tracerColumnWidths";
import { formatTracerStartMonth, jobAlignmentLabel } from "../../utils/tracerStudy";
import { formatStudyProgram, STUDY_LEVELS } from "../../../../Shared/study-program.js";
import { formatEmploymentAddress } from "../../../../Shared/employment-address.js";
import { employmentOrganizationName } from "../../../../Shared/employment-organization.js";
import { employmentHistoryEntries } from "../../../../Shared/employment-history.js";

const savedDate = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila",
});
const historyColumns = [
  ["savedOn", "Saved on", TRACER_COLUMN_WIDTH.date],
  ["employmentStatus", "Status", TRACER_COLUMN_WIDTH.status],
  ["organization", "Company / business / school", TRACER_COLUMN_WIDTH.organization],
  ["activity", "Position / course / job sought", TRACER_COLUMN_WIDTH.position],
  ["startMonth", "Start month", TRACER_COLUMN_WIDTH.month],
  ["endMonth", "End month", TRACER_COLUMN_WIDTH.month],
  ["expected", "Expected completion", TRACER_COLUMN_WIDTH.expectedCompletion],
  ["location", "Location", TRACER_COLUMN_WIDTH.location],
  ["industry", "Sector", TRACER_COLUMN_WIDTH.sector],
  ["salaryRange", "Salary / income", TRACER_COLUMN_WIDTH.income],
  ["alignment", "Program–job alignment", TRACER_COLUMN_WIDTH.alignment],
  ["alignmentExplanation", "Main duties and program relationship", TRACER_COLUMN_WIDTH.duties],
  ["sourceLabel", "Source", 160],
  ["period", "Reported period", TRACER_COLUMN_WIDTH.period],
];
const requiredColumns = new Set(["savedOn", "employmentStatus", "organization", "activity", "startMonth", "sourceLabel"]);
const sourceLabels = { employment: "Employment form", tracer: "Tracer", role: "Recorded role" };
const recordMetadata = new Set(["savedOn", "sourceLabel", "period"]);
const programDetails = new Set(["alignment", "alignmentExplanation"]);

function recordSections(row) {
  const fields = historyColumns.filter(([key]) => key !== "employmentStatus" && row[key]);
  const detailHeading = { Studying: "Current studies", Unemployed: "Job search", "Self-employed": "Business details" }[row.employmentStatus] || "Employment details";
  const detailFields = fields.filter(([key]) => !recordMetadata.has(key) && !programDetails.has(key));
  return [
    [detailHeading, detailFields.map(([key, label]) => [label, row[key]])],
    ["Work and program", fields.filter(([key]) => programDetails.has(key)).map(([key, label]) => [label, row[key], key === "alignmentExplanation" ? "paragraph" : undefined])],
    ["Record information", fields.filter(([key]) => recordMetadata.has(key)).map(([key, label]) => [label, row[key]])],
  ];
}

function tableValues(row) {
  const studying = row.employmentStatus === "Studying";
  const degree = STUDY_LEVELS.find(level => level.value === row.studyLevel)?.label;
  const study = formatStudyProgram(row.studyLevel, row.studyCourse) || row.studyProgram || row.studyCourse || degree;
  const savedAt = Date.parse(row.savedAt);

  return {
    ...row,
    organization: employmentOrganizationName(studying ? row.studySchool : row.company),
    activity: studying ? study : row.position || row.role || row.jobPreference,
    startMonth: formatTracerStartMonth(row.startDate),
    endMonth: row.current ? "Present" : formatTracerStartMonth(row.endDate),
    expected: formatTracerStartMonth(row.expectedCompletionMonth),
    location: row.location || (row.address?.country ? formatEmploymentAddress(row.address) : ""),
    alignment: row.jobAlignment ? jobAlignmentLabel(row.jobAlignment) : "",
    sourceLabel: sourceLabels[row.source],
    savedAt,
    savedOn: Number.isFinite(savedAt) ? savedDate.format(savedAt) : "",
  };
}

export default function EmploymentHistoryTable({ record, labelId, compact = false }) {
  const hintId = useId();
  const [query, setQuery] = useState("");
  const [selectedRow, setSelectedRow] = useState(null);
  const entries = record.historyEntries ?? employmentHistoryEntries(record, record.tracerSubmissions);

  const rows = entries.map(tableValues).sort((a, b) => {
    if (a.savedOn && b.savedOn) return b.savedAt - a.savedAt;
    if (a.savedOn || b.savedOn) return a.savedOn ? -1 : 1;
    return String(b.startDate || "").localeCompare(String(a.startDate || ""));
  });
  const columns = historyColumns.filter(([key]) => requiredColumns.has(key) || rows.some(row => row[key]));
  const columnWidth = width => compact ? Math.round(width * 0.86) : width;
  const actionsWidth = columnWidth(TRACER_COLUMN_WIDTH.actions);
  const tableWidth = columns.reduce((sum, [, , width]) => sum + columnWidth(width), actionsWidth);
  const search = query.trim().toLowerCase();
  const visibleRows = search ? rows.filter(row => columns.some(([key]) => String(row[key] ?? "").toLowerCase().includes(search))) : rows;

  return (
    <section aria-labelledby={labelId} className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
      <div className="shrink-0 border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
          <input type="search" aria-label="Search employment history" placeholder="Search status, company, school, or details…"
            value={query} onChange={event => setQuery(event.target.value)}
            className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-9 pr-3 text-[12.5px] text-zinc-900 outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:bg-zinc-800" />
        </div>
      </div>
      <p id={hintId} className="data-table-hint shrink-0 border-b border-zinc-200 px-4 py-2 text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
        {visibleRows.length} {visibleRows.length === 1 ? "record" : "records"} · Latest saves first. Scroll horizontally to view all columns.
      </p>
      <div role="region" aria-label="Employment history records" aria-describedby={hintId} tabIndex={0}
        className={`min-h-0 overflow-auto overscroll-contain [scrollbar-width:thin] [scrollbar-color:var(--table-scrollbar)_var(--table-surface)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary ${compact ? "flex-1" : "max-h-[600px]"}`}>
        <table className={`tracer-records-table table-fixed text-left text-[12.5px] ${compact ? "tracer-records-table-compact" : ""}`} style={{ width: tableWidth }}>
          <caption className="sr-only">Employment history ordered by most recent save</caption>
          <colgroup>
            {columns.map(([key, , width]) => <col key={key} style={{ width: columnWidth(width) }} />)}
            <col style={{ width: actionsWidth }} />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-zinc-50 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
            <tr>{columns.map(([key, label]) => (
              <th key={key} scope="col" aria-sort={key === "savedOn" ? "descending" : undefined}
                className="px-4 py-3.5 text-left font-semibold leading-snug">
                <span className="block whitespace-normal break-words">
                  {label}{key === "savedOn" && <span aria-hidden="true" className="ml-1">↓</span>}
                </span>
              </th>
            ))}<th scope="col" className="px-4 py-3.5 font-semibold">Actions</th></tr>
          </thead>
          <tbody>
            {visibleRows.map((row, index) => (
              <tr key={row.source + "-" + (row._id || index)} className={compact ? "h-16 align-middle" : "h-24 align-middle"}>
                <th scope="row" className="px-4 py-4 font-medium">
                  {row.savedOn ? <time dateTime={new Date(row.savedAt).toISOString()} className="line-clamp-2 break-words leading-5">{row.savedOn}</time> : "—"}
                </th>
                {columns.slice(1).map(([key]) => (
                  <td key={key} title={row[key] || undefined} className="px-4 py-4 text-zinc-700 dark:text-zinc-300">
                    {key === "employmentStatus" && row.employmentStatus
                      ? <TracerStatusBadge status={row.employmentStatus} />
                      : <span className="line-clamp-2 break-words leading-5">{row[key] || "—"}</span>}
                  </td>
                ))}
                <td className="whitespace-nowrap px-4 py-3">
                  <TracerDetailsButton label={`View details for ${row.employmentStatus || "employment"} record${row.savedOn ? ` saved on ${row.savedOn}` : ""}`} onClick={() => setSelectedRow(row)} />
                </td>
              </tr>
            ))}
            {!visibleRows.length && <tr><td colSpan={columns.length + 1}>
              <div className="sticky left-0 w-[min(480px,75vw)]">
                <TableEmptyState>{entries.length ? "No history records match your search." : "No employment history has been recorded."}</TableEmptyState>
              </div>
            </td></tr>}
          </tbody>
        </table>
      </div>
      {selectedRow && <TracerDetailsDialog title="Employment record details" status={selectedRow.employmentStatus}
        sections={recordSections(selectedRow)} onClose={() => setSelectedRow(null)} />}
    </section>
  );
}
