import { ADMIN_ROWS_PER_PAGE } from "../../utils/admin-pagination";
import ContentSkeleton from "../ui/Skeleton";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from "@tanstack/react-table";
import AdminStatCard from "../admin/AdminStatCard";
import { AdminStatGrid } from "../admin/AdminUI";
import { useEffect, useMemo, useState } from "react";
import { gooeyToast as toast } from "goey-toast";
import {
  Search,
  ClipboardCheck,
  ClipboardList,
  Briefcase,
  GraduationCap,
  TrendingUp,
  Download,
} from "lucide-react";
import DataPagination from "../ui/data-pagination";
import ProfileAvatar from "../profile/ProfileAvatar";
import EmploymentHistoryDetails from "./EmploymentHistoryDetails";
import { TracerDetailsButton, TracerDetailsDialog, TracerStatusBadge } from "./TracerRecordUI";
import { TRACER_COLUMN_WIDTH } from "./tracerColumnWidths";
import { collegeFilterOptions, collegeForProgram } from "../../data/clsuPrograms";
import ColumnFilter from "../ui/ColumnFilter";
import { filterOptions, manilaDate, matchesTextFilter } from "../../utils/tableFilters";
import api from "../../utils/axios";
import { employmentOrganizationName } from "../../../../Shared/employment-organization.js";
import { isWorking, matchesEmploymentRole } from "../../../../Shared/employment-history.js";
import { useSearchParams } from "react-router-dom";
import {
  TRACER_STATUS_DETAILS,
  normalizeTracerDetails,
  formatTracerStartMonth,
  jobAlignmentLabel,
} from "../../utils/tracerStudy";

const FILTERS = ["all", "Employed", "Self-employed", "Unemployed", "Studying"];
const tracerFilterLabel = "min-w-0 text-xs font-semibold text-zinc-600 dark:text-zinc-300";
const tracerFilterSelect = "mt-1.5 block h-10 w-full min-w-0 rounded-xl border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100";
const programLabel = row => row.program?.trim() || "Program not reported";
const QUARTERS = [['1', 'Q1 · Jan–Mar'], ['2', 'Q2 · Apr–Jun'], ['3', 'Q3 · Jul–Sep'], ['4', 'Q4 · Oct–Dec']];
const responsePeriod = row => {
  if (row.tracingYear && row.tracingQuarter) return { year: Number(row.tracingYear), quarter: Number(row.tracingQuarter) };
  const value = row.updatedAt || row.respondedAt;
  const date = value ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) return null;
  const local = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return { year: local.getUTCFullYear(), quarter: Math.floor(local.getUTCMonth() / 3) + 1 };
};

const formatDate = (value, includeTime = false) =>
  value
    ? new Date(value).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        ...(includeTime && { hour: "numeric", minute: "2-digit" }),
        timeZone: "Asia/Manila",
      })
    : "—";

const TABLE_COLUMNS = [
  ["Graduate", 280],
  ["Batch", 120],
  ["Tracing Period", TRACER_COLUMN_WIDTH.period],
  ["Program", 340],
  ["Status", TRACER_COLUMN_WIDTH.status],
  ["Company / Business / School", TRACER_COLUMN_WIDTH.organization],
  ["Job / Business / Course", TRACER_COLUMN_WIDTH.position],
  ["Salary / Income", TRACER_COLUMN_WIDTH.income],
  ["Employment Sector", TRACER_COLUMN_WIDTH.sector],
  ["Start Month", TRACER_COLUMN_WIDTH.month],
  ["Expected Completion", TRACER_COLUMN_WIDTH.expectedCompletion],
  ["Location", TRACER_COLUMN_WIDTH.location],
  ["Job or Industry Sought", 240],
  ["Program–Job Alignment", TRACER_COLUMN_WIDTH.alignment],
  ["Main Duties and Program Relationship", TRACER_COLUMN_WIDTH.duties],
  ["Responded", TRACER_COLUMN_WIDTH.date],
  ["Updated", TRACER_COLUMN_WIDTH.date],
  ["Actions", TRACER_COLUMN_WIDTH.actions],
];
const TABLE_WIDTH = TABLE_COLUMNS.reduce(
  (total, [, width]) => total + width,
  0,
);

const startField = response => response.status === "Studying" ? "studyStartMonth" : response.status === "Unemployed" ? "unemployedSince" : "employmentDate";
const monthFields = new Set(["employmentDate", "studyStartMonth", "expectedCompletionMonth", "unemployedSince"]);
const updateTime = row => Date.parse(row.employmentUpdatedAt || row.updatedAt || row.respondedAt) || 0;

function mergeEmploymentReport(rows, alumni) {
  const byAccount = new Map(alumni.filter(person => person.authId).map(person => [String(person.authId), person]));
  return rows.map(row => {
    const person = byAccount.get(String(row.authId));
    const status = person?.employmentStatus;
    if (!person?.employmentUpdatedAt || !FILTERS.includes(status)) return row;
    const time = Date.parse(person.employmentUpdatedAt);
    if (!Number.isFinite(time) || time < updateTime(row) || (time === updateTime(row) && status === row.status)) return row;

    const study = status === "Studying" ? person.studies : null;
    const working = isWorking(status);
    const sameJob = working && status === row.status &&
      matchesEmploymentRole({ company: person.currentCompany, position: person.position }, row.company, row.position) &&
      (!row.employmentDate || String(row.employmentDate).slice(0, 7) === person.startDate);
    return {
      ...row, status, employmentUpdatedAt: person.employmentUpdatedAt,
      company: working ? person.currentCompany : study?.school || "",
      position: working ? person.position : study?.program || "",
      industry: working ? person.industry : "",
      location: working ? person.location : study?.location || "",
      employmentDate: working ? person.startDate : "",
      studyStartMonth: study?.startDate || "",
      expectedCompletionMonth: study?.expectedCompletionMonth || "",
      unemployedSince: "", jobPreference: "",
      salaryRange: sameJob ? row.salaryRange : "",
      jobAlignment: sameJob ? row.jobAlignment : "",
      alignmentExplanation: sameJob ? row.alignmentExplanation : "",
    };
  }).sort((a, b) => updateTime(b) - updateTime(a));
}

function detailValue(response, field) {
  const value = response[field];
  if (monthFields.has(field)) return formatTracerStartMonth(value);
  if (field === "company") return employmentOrganizationName(value);
  if (field === "jobAlignment" && value) return jobAlignmentLabel(value);
  return value;
}

function TracerDetailCell({ response, field }) {
  const detail = field === "employmentDate" ? startField(response) : field;
  const label = TRACER_STATUS_DETAILS[response.status]?.[detail];
  const value = detailValue(response, detail);
  return (
    <td
      title={label && value ? value : label || "Not applicable"}
      className="px-4 py-4 text-zinc-600 dark:text-zinc-300"
    >
      {label ? (
        value ? <span className="line-clamp-2 break-words leading-5">{value}</span> : (
          <span className="text-zinc-400 dark:text-zinc-500">Not provided</span>
        )
      ) : (
        <span className="text-zinc-400 dark:text-zinc-500">—</span>
      )}
    </td>
  );
}

function TracerResponseDetails({ response, onClose }) {
  const name = response.name || response.email || "Graduate";
  const period = responsePeriod(response);
  const labels = TRACER_STATUS_DETAILS[response.status] || {};
  const detailFields = fields => fields.filter(key => labels[key]).map(key =>
    [labels[key], detailValue(response, key), key === "alignmentExplanation" ? "paragraph" : undefined]);
  const detailHeading = { Studying: "Current studies", Unemployed: "Job search", "Self-employed": "Business details" }[response.status] || "Employment details";
  const sections = [
    ["Graduate information", [["Email", response.email], ["Batch", response.batch], ["Program", response.program, "wide"]]],
    [detailHeading, [
      ...detailFields(["company", "position", "industry", "salaryRange", startField(response), "expectedCompletionMonth", "location", "jobPreference"]),
      ...(response.employmentUpdatedAt ? [["Employment updated", formatDate(response.employmentUpdatedAt)]] : []),
    ]],
    ["Work and program", detailFields(["jobAlignment", "alignmentExplanation"])],
    ["Submission", [["Responded", formatDate(response.respondedAt)], ["Tracer updated", formatDate(response.updatedAt)], ["Tracing period", period && `${period.year} Q${period.quarter}`]]],
  ];
  return <TracerDetailsDialog title={response.employmentUpdatedAt ? "Current employment details" : "Tracer response details"}
    name={name} status={response.status} sections={sections} onClose={onClose} />;
}

const RESPONSE_COLUMNS = TABLE_COLUMNS.map(([header, width], index) => ({
  accessorKey: [
    "email",
    "batch",
    "tracingYear",
    "program",
    "status",
    "company",
    "position",
    "salaryRange",
    "industry",
    "employmentDate",
    "expectedCompletionMonth",
    "location",
    "jobPreference",
    "jobAlignment",
    "alignmentExplanation",
    "respondedAt",
    "updatedAt",
    "actions",
  ][index],
  header,
  size: width,
  meta: {
    headerClassName: `sticky top-0 border-b border-zinc-200 bg-zinc-50 px-4 py-3.5 font-semibold whitespace-nowrap dark:border-zinc-700 dark:bg-zinc-800 ${index === 0 ? "md:left-0 z-30 border-r dark:border-r-zinc-700" : "z-20"}`,
  },
}));

export default function TracerResponses() {
  const [searchParams, setSearchParams] = useSearchParams();
  const yearFilter = searchParams.get('year') || 'all';
  const quarterFilter = searchParams.get('quarter') || 'all';
  const showCurrentEmployment = yearFilter === 'all' && quarterFilter === 'all';
  const [years, setYears] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [responses, setResponses] = useState([]);
  const [historyPerson, setHistoryPerson] = useState(null);
  const [selectedResponse, setSelectedResponse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [college, setCollege] = useState("");
  const [program, setProgram] = useState("");
  const [columnFilters, setColumnFilters] = useState({});
  const changeColumn = (key, value) => { setColumnFilters(previous => ({ ...previous, [key]: value })); setPage(1); };
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(ADMIN_ROWS_PER_PAGE);
  const changePeriod = (key, value) => {
    // Read the latest URL so rapid year/quarter selections retain both values.
    const next = new URLSearchParams(window.location.search);
    if (value === 'all') next.delete(key); else next.set(key, value);
    setSearchParams(next);
    setPage(1);
    setColumnFilters({});
  };
  const periodLabel = `${yearFilter === 'all' ? 'All tracing years' : yearFilter} · ${quarterFilter === 'all' ? 'All quarters' : `Q${quarterFilter}`}`;

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    setLoading(true);
    setResponses([]);
    setLoadError('');
    const load = async (initial = false) => {
      if (pending || controller.signal.aborted) return;
      pending = true;
      try {
        const { data } = await api.get("/tracer", { params: { year: yearFilter, quarter: quarterFilter }, signal: controller.signal });
        let rows = (data.data || []).map(row => showCurrentEmployment && row.currentEmployment ? { ...row, ...row.currentEmployment } : row);
        if (showCurrentEmployment && rows.length && !data.periods?.includesCurrentEmployment) {
          const report = await api.get("/employment/reports", { signal: controller.signal });
          rows = mergeEmploymentReport(rows, report.data.data?.alumni || []);
        }
        if (controller.signal.aborted) return;
        setResponses(rows.map(normalizeTracerDetails));
        setYears(data.periods?.years || [...new Set(rows.map(row => responsePeriod(row)?.year).filter(Boolean))]);
        setLoadError('');
      } catch (err) {
        if (controller.signal.aborted) return;
        const message = err.response?.data?.message || "Unable to refresh Tracer responses and employment status.";
        setLoadError(message);
        if (initial) toast.error("Error", { description: message });
      } finally {
        pending = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load(true);
    const refresh = () => { if (document.visibilityState === "visible") void load(); };
    const timer = showCurrentEmployment ? window.setInterval(refresh, 15000) : undefined;
    if (showCurrentEmployment) window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [yearFilter, quarterFilter, showCurrentEmployment]);

  const colleges = collegeFilterOptions(responses.map(row => row.program), college);
  const collegeRows = college ? responses.filter(row => collegeForProgram(row.program) === college) : responses;
  const programs = [...new Set([...collegeRows.map(programLabel), program].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const academicRows = program ? collegeRows.filter(row => programLabel(row) === program) : collegeRows;
  const changeProgram = (value) => {
    setProgram(value);
    changeColumn("program", "");
  };

  const counts = useMemo(() => {
    const employed = academicRows.filter(
      (r) => r.status === "Employed" || r.status === "Self-employed",
    ).length;
    return {
      total: academicRows.length,
      employed,
      rate: academicRows.length
        ? Math.round((employed / academicRows.length) * 100)
        : 0,
      batches: new Set(academicRows.map((r) => r.batch)).size,
    };
  }, [academicRows]);

  const filtered = academicRows.filter((r) => {
    const matchesQuery = [
      r.name,
      r.email,
      r.batch,
      r.program,
      r.status,
      r.company,
      employmentOrganizationName(r.company),
      r.position,
      r.location,
      r.industry,
      r.jobPreference,
      r.jobAlignment && jobAlignmentLabel(r.jobAlignment),
      r.alignmentExplanation,
    ].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    );
    const matchesStatus = statusFilter === "all" || r.status === statusFilter;
    const period = responsePeriod(r);
    const values = { ...r, company: [r.company, employmentOrganizationName(r.company)], jobAlignment: r.jobAlignment ? jobAlignmentLabel(r.jobAlignment) : '', email: [r.name, r.email], tracingYear: period ? `${period.year} Q${period.quarter}` : 'Unknown period',
      employmentDate: manilaDate(r[startField(r)]).slice(0, 7), respondedAt: manilaDate(r.respondedAt), updatedAt: manilaDate(r.employmentUpdatedAt || r.updatedAt) };
    return matchesQuery && matchesStatus && Object.entries(columnFilters).every(([key, value]) =>
      !value || (['batch', 'program', 'status', 'tracingYear', 'employmentDate', 'expectedCompletionMonth', 'respondedAt', 'updatedAt'].includes(key)
        ? String(values[key] ?? '') === value : matchesTextFilter(values[key], value)));
  });
  const columnOptions = {
    batch: filterOptions(academicRows.map(row => row.batch)), program: filterOptions(academicRows.map(row => row.program)),
    status: FILTERS.filter(value => value !== 'all').map(value => ({ value, label: value })),
    tracingYear: filterOptions(responses.map(row => { const period = responsePeriod(row); return period ? `${period.year} Q${period.quarter}` : 'Unknown period'; })),
  };

  const responsesTable = useReactTable({
    data: filtered,
    columns: RESPONSE_COLUMNS,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getRowId: (row) => String(row._id ?? row.authId ?? row.email),
    autoResetPageIndex: false,
    state: {
      pagination: {
        pageIndex: Math.min(
          page - 1,
          Math.max(0, Math.ceil(filtered.length / perPage) - 1),
        ),
        pageSize: perPage,
      },
    },
    onPaginationChange: (updater) => {
      const next =
        typeof updater === "function"
          ? updater(responsesTable.getState().pagination)
          : updater;
      setPage(next.pageIndex + 1);
      setPerPage(next.pageSize);
    },
  });
  const totalPages = Math.max(1, responsesTable.getPageCount());
  const paged = responsesTable.getRowModel().rows.map((row) => row.original);

  // Accreditation / institutional reporting export.
  const exportCSV = () => {
    const headers = [
      "Graduate Name",
      "Email",
      "Batch Graduated",
      "Tracing Year",
      "Tracing Quarter",
      "Graduation Program",
      "Employment Status",
      "Company / Business / School",
      "Job Title / Line of Work / Current Course",
      "Salary / Monthly Income Range",
      "Employment Sector",
      "Employment / Study Start or Unemployed Since",
      "Expected Study Completion",
      "Work / Business / School Location",
      "Job or Industry Sought",
      "Program–Job Alignment",
      "Main Duties and Program Relationship",
      "Responded",
      "Last Updated",
    ];
    const rows = filtered.map((r) => [
      r.name || "",
      r.email || "",
      r.batch || "",
      responsePeriod(r)?.year || '',
      responsePeriod(r) ? `Q${responsePeriod(r).quarter}` : '',
      r.program || "",
      r.status || "",
      employmentOrganizationName(r.company) || "",
      r.position || "",
      r.salaryRange || "",
      r.industry || "",
      formatTracerStartMonth(r[startField(r)]),
      formatTracerStartMonth(r.expectedCompletionMonth),
      r.location || "",
      r.jobPreference || "",
      r.jobAlignment ? jobAlignmentLabel(r.jobAlignment) : "",
      r.alignmentExplanation || "",
      r.respondedAt ? new Date(r.respondedAt).toLocaleDateString("en-US") : "",
      r.employmentUpdatedAt || r.updatedAt ? formatDate(r.employmentUpdatedAt || r.updatedAt) : "",
    ]);
    const csv = [headers, ...rows]
      .map(row => row.map(cell => {
        const value = String(cell);
        return `"${(/^[=+@\-\t\r]/.test(value) ? "'" : "") + value.replace(/"/g, '""')}"`;
      }).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tracer-report-${yearFilter === 'all' ? 'all-years' : yearFilter}-${quarterFilter === 'all' ? 'all-quarters' : `Q${quarterFilter}`}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-label="Tracer survey responses" className="space-y-4">
      <div>
        <h2 className="admin-section-title text-xl font-semibold text-zinc-900 dark:text-zinc-100">
          Tracer responses
        </h2>
        <p className="mt-1 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
          {showCurrentEmployment
            ? "Shows the latest employment status for each Tracer respondent. Select a year or quarter to review past Tracer responses."
            : "Shows the latest Tracer response submitted by each alumnus in the selected period (Philippine time)."}
        </p>
      </div>


      <AdminStatGrid columns={4}>
        {[
          { label: "Responses", value: counts.total, icon: ClipboardCheck },
          { label: "Employed", value: counts.employed, icon: Briefcase },
          {
            label: "Employment Rate",
            value: `${counts.rate}%`,
            icon: TrendingUp,
          },
          {
            label: "Batches Covered",
            value: counts.batches,
            icon: GraduationCap,
          },
        ].map((item, index) => (
          <AdminStatCard
            key={item.label}
            {...item}
            featured={index === 0}
            loading={loading}
            detail={periodLabel}
          />
        ))}
      </AdminStatGrid>
      <div role="group" aria-label="Tracer filters" className="admin-panel grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-[minmax(8rem,1fr)_minmax(9rem,1fr)_minmax(0,2fr)_minmax(0,2fr)]">
        <label className={tracerFilterLabel}>
          Tracing year
          <select aria-label="Tracing year" value={yearFilter} onChange={event => changePeriod('year', event.target.value)}
            className={tracerFilterSelect}>
            <option value="all">All years</option>
            {[...new Set([...years, Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Manila' }).format(new Date())),
              ...(yearFilter !== 'all' ? [Number(yearFilter)] : [])])].filter(Number.isFinite).sort((a, b) => b - a)
              .map(year => <option key={year} value={year}>{year}</option>)}
          </select>
        </label>
        <label className={tracerFilterLabel}>
          Tracing quarter
          <select aria-label="Tracing quarter" value={quarterFilter} onChange={event => changePeriod('quarter', event.target.value)}
            className={tracerFilterSelect}>
            <option value="all">All quarters</option>
            {QUARTERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className={tracerFilterLabel}>
          College
          <select className={tracerFilterSelect} value={college} onChange={event => { setCollege(event.target.value); changeProgram(""); }}>
            <option value="">All colleges</option>
            {colleges.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className={tracerFilterLabel}>
          Program / course
          <select className={tracerFilterSelect} value={program} onChange={event => changeProgram(event.target.value)}>
            <option value="">All programs</option>
            {programs.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
      </div>
      {loadError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{loadError}</p>}
      {/* Table card */}
      <div className="admin-panel admin-data-table overflow-hidden">
        <div className="admin-toolbar">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              aria-label="Search tracer responses"
              placeholder="Search email, batch, program, or details..."
              className="h-10 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 pl-9 pr-3 text-[12.5px] outline-none transition focus:border-brand focus:bg-white dark:focus:bg-zinc-800 focus:ring-2 focus:ring-brand/15"
            />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <select
              aria-label="Filter by employment status"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              className="h-10 min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 outline-none focus:border-brand dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:[color-scheme:dark] sm:flex-none"
            >
              {FILTERS.map((status) => (
                <option key={status} value={status}>
                  {status === "all" ? "All statuses" : status}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={exportCSV}
              disabled={loading || filtered.length === 0}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <p id="tracer-scroll-hint" className="data-table-hint">
          {filtered.length} responses · {periodLabel} · {showCurrentEmployment ? "Latest employment updates first" : "Latest Tracer submissions first"} · Scroll horizontally to view all columns.
          {Object.values(columnFilters).some(Boolean) && <button type="button" onClick={() => { setColumnFilters({}); setPage(1); }} className="ml-3 font-semibold text-brand underline">Clear column filters</button>}
        </p>
        <div
          data-tracer-table
          role="region"
          aria-label="Employment tracer responses"
          aria-describedby="tracer-scroll-hint"
          tabIndex={0}
          className="max-h-[600px] overflow-auto overscroll-contain focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primary"
        >
          <table
            className="tracer-records-table table-fixed text-left text-[12.5px]"
            style={{ width: TABLE_WIDTH }}
          >
            <colgroup>
              {TABLE_COLUMNS.map(([label, width]) => (
                <col key={label} style={{ width }} />
              ))}
            </colgroup>
            <thead>
              {responsesTable.getHeaderGroups().map((group) => (
                <tr
                  key={group.id}
                  className={
                    "text-[10.5px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                  }
                >
                  {group.headers.map((header) => (
                    <th
                      key={header.id}
                      scope="col"
                      colSpan={header.colSpan}
                      className={header.column.columnDef.meta?.headerClassName}
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                      {!header.isPlaceholder && header.column.id !== "actions" && <ColumnFilter label={`Filter ${header.column.columnDef.header}`}
                        value={columnFilters[header.column.id] || ''} onChange={value => changeColumn(header.column.id, value)}
                        options={columnOptions[header.column.id]}
                        type={['respondedAt', 'updatedAt'].includes(header.column.id) ? 'date' : ['employmentDate', 'expectedCompletionMonth'].includes(header.column.id) ? 'month' : 'search'} />}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {loading ? (
                <tr><td
                    colSpan={TABLE_COLUMNS.length}
                    className="px-4 py-8 text-zinc-400 dark:text-zinc-500"
                  ><ContentSkeleton variant="table" count={5} label="Loading responses..." /></td></tr>
              ) : (
                paged.map((r) => (
                  <tr
                    key={r._id}
                    className="group h-24 border-b border-zinc-100 dark:border-zinc-800 last:border-0 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  >
                    <td className="md:sticky md:left-0 z-10 border-r border-zinc-200 bg-white px-4 py-4 group-hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:group-hover:bg-zinc-800">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-50 text-[12px] font-bold text-brand ring-1 ring-black/5 dark:bg-zinc-800 dark:text-brand dark:ring-white/10">
                          <ProfileAvatar user={r} fallback={r.email || 'U'} />
                        </span>
                        <span className="min-w-0">
                          <span title={r.name || r.email} className="block truncate font-semibold leading-5 text-zinc-800 dark:text-zinc-100">
                            {r.name || r.email}
                          </span>
                          {r.name && <span title={r.email} className="mt-0.5 block truncate text-xs leading-4 text-zinc-500 dark:text-zinc-400">{r.email}</span>}
                          {r.authId && (
                            <button
                              type="button"
                              aria-haspopup="dialog"
                              aria-label={`View employment history for ${r.name || r.email || "alumni"}`}
                              onClick={() => setHistoryPerson(r)}
                              className="mt-1 block max-w-full truncate text-left text-xs font-semibold leading-4 text-brand underline-offset-2 hover:underline focus-visible:outline-brand"
                            >
                              View employment history
                            </button>
                          )}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                      {r.batch}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-zinc-600 dark:text-zinc-300">
                      {responsePeriod(r) ? `${responsePeriod(r).year} Q${responsePeriod(r).quarter}` : 'Unknown period'}
                    </td>
                    <td title={r.program || undefined} className="px-4 py-4 text-zinc-600 dark:text-zinc-300">
                      <span className="line-clamp-2 break-words leading-5">{r.program || "—"}</span>
                    </td>
                    <td className="px-4 py-3">
                      <TracerStatusBadge status={r.status} />
                    </td>
                    {[
                      "company",
                      "position",
                      "salaryRange",
                      "industry",
                      "employmentDate",
                      "expectedCompletionMonth",
                      "location",
                      "jobPreference",
                      "jobAlignment",
                      "alignmentExplanation",
                    ].map((field) => (
                      <TracerDetailCell
                        key={field}
                        response={r}
                        field={field}
                      />
                    ))}
                    <td className="px-4 py-3 text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                      {formatDate(r.respondedAt)}
                    </td>
                    <td className="px-4 py-3 text-zinc-500 dark:text-zinc-400">
                      {formatDate(r.employmentUpdatedAt || r.updatedAt, true)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <TracerDetailsButton label={`View details for ${r.name || r.email || "graduate"}`} onClick={() => setSelectedResponse(r)} />
                    </td>
                  </tr>
                ))
              )}
              {!loading && paged.length === 0 && (
                <tr>
                  <td colSpan={TABLE_COLUMNS.length} className="px-4 py-10">
                    <div className="sticky left-0 w-[min(480px,85vw)] text-center">
                      <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-brand dark:bg-zinc-800 dark:text-brand">
                        <ClipboardList className="h-6 w-6" />
                      </span>
                      <p className="text-[13px] font-bold text-zinc-700 dark:text-zinc-200">
                        {responses.length === 0
                          ? (yearFilter !== 'all' || quarterFilter !== 'all' ? 'No responses for this tracing period' : 'No responses yet')
                          : "No responses found"}
                      </p>
                    </div>
                    <p className="mt-0.5 text-[12px] text-zinc-400 dark:text-zinc-500">
                      {responses.length === 0
                        ? (yearFilter !== 'all' || quarterFilter !== 'all' ? 'Choose another year or quarter.' : 'Alumni answer via the Employment Tracer form.')
                        : "Try a different keyword or filter."}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <DataPagination
          page={Math.min(page, totalPages)}
          totalPages={totalPages}
          onPageChange={(value) => responsesTable.setPageIndex(value - 1)}
          perPage={perPage}
          onPerPageChange={(pageSize) =>
            responsesTable.setPagination({ pageIndex: 0, pageSize })
          }
          totalItems={filtered.length}
          itemLabel="responses"
        />
      </div>
      {historyPerson && <EmploymentHistoryDetails person={historyPerson} onClose={() => setHistoryPerson(null)} />}
      {selectedResponse && <TracerResponseDetails response={selectedResponse} onClose={() => setSelectedResponse(null)} />}
    </section>
  );
}
