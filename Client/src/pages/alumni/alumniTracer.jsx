import ContentSkeleton from "../../components/ui/Skeleton";
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  LoaderCircle,
  X,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { TracerQuarterContext } from "../../context/TracerQuarterContext";
import AlumniSidebar from "../../layout/sidebar/alumni/alumniSidebar";
import AlumniTopbar from "../../layout/topbar/alumni/alumniTopbar";
import api from "../../utils/axios";
import { CLSU_PROGRAM_GROUPS, CLSU_PROGRAMS } from "../../data/clsuPrograms";
import { AddressFields, StudyMonthFields } from "../../components/tracer/EmploymentFields";
import EmploymentSectorSelect from "../../components/career/EmploymentSectorSelect";
import { addressError, emptyAddress, emptyMonth, EMPLOYMENT_SECTORS, monthValue, parseMonthSelection, prefillEmploymentAddress } from "../../utils/employmentFields";
import { formatEmploymentAddress } from "../../../../Shared/employment-address.js";
import { employmentOrganizationName } from "../../../../Shared/employment-organization.js";
import { formatStudyProgram, normalizeStudyCourse, STUDY_COURSE_HINT, STUDY_LEVELS } from "../../../../Shared/study-program.js";
import {
  TRACER_STATUS_DETAILS as STATUS_DETAILS,
  normalizeTracerDetails as normalizeDetails,
  JOB_ALIGNMENT_OPTIONS,
  jobAlignmentLabel,
} from "../../utils/tracerStudy";

const STATUSES = ["Employed", "Self-employed", "Unemployed", "Studying"];
const CURRENT_YEAR = new Date().getFullYear();
const GRADUATION_YEARS = Array.from({ length: 100 }, (_, index) =>
  String(CURRENT_YEAR - index),
);
const SALARY_RANGES = [
  "Prefer not to say",
  "Below ₱15,000",
  "₱15,000 – ₱25,000",
  "₱25,001 – ₱40,000",
  "₱40,001 – ₱60,000",
  "Above ₱60,000",
];
const EMPTY_FORM = {
  batch: "",
  program: "",
  status: "Employed",
  company: "",
  position: "",
  salaryRange: "Prefer not to say",
  employmentDate: emptyMonth,
  location: "",
  address: emptyAddress,
  industry: "",
  studyLevel: "",
  studyCourse: "",
  studyStartMonth: emptyMonth,
  expectedCompletionMonth: emptyMonth,
  unemployedSince: emptyMonth,
  jobPreference: "",
  jobAlignment: "",
  alignmentExplanation: "",
};
const STEPS = [
  ["Basic Information", "Tell us about your graduation"],
  ["Employment", "Tell us what you are doing now"],
  ["Program–job alignment", "Tell us how your work relates to your graduation program"],
  ["Review", "Check your answers before submitting"],
];
const REVIEW_FIELDS = [
  ["Batch Graduated", "batch"],
  ["Program", "program"],
  ["Employment Status", "status"],
  ["Company / School", "company"],
  ["Position", "position"],
  ["Salary Range", "salaryRange"],
  ["Employment Date", "employmentDate"],
  ["Location", "location"],
  ["Employment sector", "industry"],
  ["Study start", "studyStartMonth"],
  ["Expected completion", "expectedCompletionMonth"],
  ["Unemployed since", "unemployedSince"],
  ["Job or industry sought", "jobPreference"],
  ["Program-job alignment", "jobAlignment"],
  ["How your work relates to your program", "alignmentExplanation"],
];
const inputClass =
  "h-11 w-full rounded-lg border border-solid border-zinc-400 bg-zinc-50 px-3 text-sm text-zinc-900 placeholder:text-zinc-500 outline-none transition hover:border-zinc-500 focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:opacity-60 [color-scheme:light] dark:border-zinc-500 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:hover:border-zinc-400 dark:focus:border-brand dark:[color-scheme:dark] [&>option]:bg-white dark:[&>option]:bg-zinc-800";
const labelClass = "mb-2 block text-sm font-semibold leading-5 text-zinc-900 dark:text-zinc-100";
const formGrid = "grid items-start gap-x-6 gap-y-5 sm:grid-cols-2";
const secondaryButton =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 sm:px-5 sm:text-sm";
const primaryButton =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-brand bg-brand px-4 text-sm font-bold text-black transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-55  sm:px-5";

function Field({ name, label, optional = false, error, children }) {
  return (
    <div className="min-w-0">
      <label
        htmlFor={`tracer-${name}`}
        className={labelClass}
      >
        {label}
        {optional ? (
          <span className="ml-1.5 text-xs font-normal text-zinc-500 dark:text-zinc-400">
            (optional)
          </span>
        ) : (
          <span
            className="ml-1 text-red-700 dark:text-red-400"
            aria-hidden="true"
          >
            *
          </span>
        )}
      </label>
      {children}
      {error && (
        <p
          id={`tracer-${name}-error`}
          role="alert"
          className="mt-1.5 text-sm text-red-700 dark:text-red-400"
        >
          {error}
        </p>
      )}
    </div>
  );
}

const toForm = (data) => ({
  ...EMPTY_FORM,
  ...Object.fromEntries(
    Object.keys(EMPTY_FORM).map((key) => [
      key,
      typeof data?.[key] === "string" ? data[key] : EMPTY_FORM[key],
    ]),
  ),
  status: STATUSES.includes(data?.status) ? data.status : "Employed",
  salaryRange: data?.salaryRange || "Prefer not to say",
  employmentDate: parseMonthSelection(data?.employmentDate ? String(data.employmentDate).slice(0, 7) : ""),
  address: prefillEmploymentAddress(data?.address, data?.location),
  studyCourse: data?.studyCourse || (data?.status === "Studying" ? data.position || "" : ""),
  studyStartMonth: parseMonthSelection(data?.studyStartMonth),
  expectedCompletionMonth: parseMonthSelection(data?.expectedCompletionMonth),
  unemployedSince: parseMonthSelection(data?.unemployedSince),
});
const formMonthFields = ["employmentDate", "studyStartMonth", "expectedCompletionMonth", "unemployedSince"];
const infoFields = ["batch", "program"];
const employmentFields = ["status", "company", "position", "employmentDate", "workAddress", "studyLevel", "studyCourse", "studyStartMonth", "expectedCompletionMonth", "unemployedSince", "schoolAddress"];
const alignmentFields = ["jobAlignment", "alignmentExplanation"];
const nameKey = value => (value || "").trim().replace(/\s+/g, " ").toLowerCase();
const readEmployment = () => api.get("/employment/me").then(response => response.data.data).catch(() => null);

function prefillEmployment(response, employment) {
  if (!STATUSES.includes(employment?.employmentStatus)) return toForm(response);
  const employmentTime = Date.parse(employment.employmentUpdatedAt) || 0;
  const responseTime = Date.parse(response?.updatedAt || response?.respondedAt) || 0;
  if (employmentTime < responseTime) return toForm(response);

  const status = employment.employmentStatus;
  const latest = employment.currentDetails ?? employment.employmentUpdates?.at(-1);
  const details = latest?.employmentStatus === status ? latest : {};
  const sameRole = response?.status === status &&
    nameKey(employmentOrganizationName(response.company)) === nameKey(employmentOrganizationName(employment.currentCompany)) &&
    nameKey(response.position) === nameKey(employment.position) &&
    (!response.employmentDate || String(response.employmentDate).slice(0, 7) === employment.startDate);
  return toForm({
    batch: response?.batch,
    program: response?.program,
    status,
    company: details.studySchool || employment.currentCompany,
    position: formatStudyProgram(details.studyLevel === "phd" ? "doctoral" : details.studyLevel, details.studyCourse) || details.studyProgram || employment.position,
    salaryRange: sameRole ? response.salaryRange : undefined,
    employmentDate: employment.startDate,
    address: status === "Studying" ? details.address : employment.companyAddress,
    location: status === "Studying" ? details.location : employment.location,
    industry: employment.industry,
    studyLevel: details.studyLevel === "phd" ? "doctoral" : details.studyLevel,
    studyCourse: details.studyCourse,
    studyStartMonth: status === "Studying" ? details.startDate : "",
    expectedCompletionMonth: details.expectedCompletionMonth,
    unemployedSince: status === "Unemployed" ? details.startDate : "",
    jobPreference: details.jobPreference,
    jobAlignment: sameRole ? response.jobAlignment : "",
    alignmentExplanation: sameRole ? response.alignmentExplanation : "",
  });
}

export default function AlumniTracer() {
  const { user } = useAuth();
  const quarterlyStatus = useContext(TracerQuarterContext);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [savedForm, setSavedForm] = useState(null);
  const [currentForm, setCurrentForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [errors, setErrors] = useState({});
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const updateRequired = !!quarterlyStatus?.updateRequired && !done;
  const inGracePeriod = quarterlyStatus?.firstRequiredAt && quarterlyStatus.firstRequiredAt === quarterlyStatus.nextUpdateAt;
  const showModal = modalOpen || updateRequired;
  const dialogRef = useRef(null);
  const formBodyRef = useRef(null);
  const headingRef = useRef(null);
  const pending = useRef(false);
  const loadVersion = useRef(0);
  const answered = !!savedForm;

  const loadResponse = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    setLoadError("");
    try {
      const [res, employment] = await Promise.all([
        api.get("/tracer/me"),
        readEmployment(),
      ]);
      if (version !== loadVersion.current) return;
      const data = res.data.data;
      const current = normalizeDetails(prefillEmployment(data, employment));
      setForm(current);
      setCurrentForm(data || STATUSES.includes(employment?.employmentStatus) ? current : null);
      setSavedForm(data ? toForm(data) : null);
    } catch (err) {
      if (version === loadVersion.current)
        setLoadError(
          err.response?.data?.message ||
            "Unable to load your response. Please try again.",
        );
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadResponse();
    });
    return () => {
      active = false;
    };
  }, [loadResponse]);

  useLayoutEffect(() => {
    if (!showModal) return;
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [showModal]);
  useEffect(() => {
    if (!showModal || loading || loadError) return;
    headingRef.current?.focus({ preventScroll: true });
    formBodyRef.current?.scrollTo({ top: 0 });
  }, [step, done, showModal, loading, loadError]);

  const change = (name, value) => {
    setForm((prev) =>
      name === "status" && value !== prev.status
        ? { ...EMPTY_FORM, batch: prev.batch, program: prev.program, status: value }
        : {
            ...prev,
            [name]: value,
            ...(["program", "company", "position"].includes(name) &&
            value !== prev[name]
              ? { jobAlignment: "", alignmentExplanation: "" }
              : {}),
          },
    );
    setErrors((prev) => (name === "status" ? {} : { ...prev, [name]: "" }));
    setSaveError("");
  };
  const validationErrors = () => {
    const invalid = {};
    if (!form.batch.trim())
      invalid.batch = "Please select your graduation year.";
    if (
      form.batch &&
      (!/^\d{4}$/.test(form.batch) ||
        Number(form.batch) > CURRENT_YEAR ||
        Number(form.batch) < 1900)
    )
      invalid.batch = "Please select a valid graduation year.";
    if (!form.program.trim()) invalid.program = "Please select your program.";
    if (!STATUSES.includes(form.status))
      invalid.status = "Please choose your employment status.";
    if (form.status === "Studying") {
      if (!form.company.trim()) invalid.company = "Please provide your school or university.";
      if (!form.studyLevel) invalid.studyLevel = "Please select a degree level.";
      if (!normalizeStudyCourse(form.studyCourse)) invalid.studyCourse = STUDY_COURSE_HINT;
      const start = monthValue(form.studyStartMonth);
      const expected = monthValue(form.expectedCompletionMonth);
      if (!start) invalid.studyStartMonth = "Please select your study start month and year.";
      if (expected && expected < start) invalid.expectedCompletionMonth = "Expected completion must be on or after the study start month.";
      invalid.schoolAddress = addressError(form.address);
    }
    if (["Employed", "Self-employed"].includes(form.status)) {
      const { month, year } = form.employmentDate;
      if (Boolean(month) !== Boolean(year)) invalid.employmentDate = "Please select both the start month and year.";
      invalid.workAddress = addressError(form.address);
      if (!form.company.trim())
        invalid.company = "Please provide your employer or business name.";
      if (!form.position.trim())
        invalid.position = "Please provide your job title or line of work.";
      if (
        !JOB_ALIGNMENT_OPTIONS.some(
          (option) => option.value === form.jobAlignment,
        )
      )
        invalid.jobAlignment =
          "Please choose how your work relates to your program.";
      if (!form.alignmentExplanation.trim())
        invalid.alignmentExplanation =
          "Describe your main duties and how they relate to your program.";
    }
    return invalid;
  };
  const advance = async (e) => {
    e.preventDefault();
    if (pending.current || loading || loadError) return;
    const invalid = validationErrors();
    const requiredStep =
      step === 0
        ? infoFields
        : step === 1
          ? employmentFields
          : step === 2
            ? alignmentFields
            : Object.keys(invalid);
    const invalidField = requiredStep.find((key) => invalid[key]);
    if (invalidField) {
      setErrors(invalid);
      if (step === 3)
        setStep(
          infoFields.includes(invalidField)
            ? 0
            : employmentFields.includes(invalidField)
              ? 1
              : 2,
        );
      requestAnimationFrame(() =>
        document.getElementById(`tracer-${invalidField}`)?.focus(),
      );
      return;
    }
    if (step < 3) {
      setStep(visibleSteps[visibleSteps.indexOf(step) + 1]);
      return;
    }
    pending.current = true;
    setSaving(true);
    setSaveError("");
    const normalized = normalizeDetails(form);
    const payload = {
      ...Object.fromEntries(Object.entries(normalized).filter(([, value]) => typeof value === "string").map(([key, value]) => [key, value.trim()])),
      ...(form.status !== "Unemployed" ? { address: form.address } : {}),
      ...(hasWorkDetails ? { employmentDate: monthValue(form.employmentDate) } : {}),
      ...(form.status === "Studying" ? {
        studyStartMonth: monthValue(form.studyStartMonth),
        studyExpectedCompletionMonth: monthValue(form.expectedCompletionMonth),
      } : {}),
      ...(form.status === "Unemployed" ? { unemployedSince: monthValue(form.unemployedSince) } : {}),
    };
    try {
      const response = await api.post("/tracer", payload);
      const data = response.data.data;
      const employment = await readEmployment();
      const current = normalizeDetails(prefillEmployment(data, employment));
      setForm(current);
      setSavedForm(toForm(data));
      setCurrentForm(current);
      setDone(true);
      window.dispatchEvent(new Event("tracer-updated"));
    } catch (err) {
      setSaveError(
        err.response?.data?.message ||
          "Your response could not be saved. Please try again.",
      );
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
  const openStudy = () => {
    setStep(0);
    setDone(false);
    setErrors({});
    setSaveError("");
    setModalOpen(true);
  };
  const controlProps = (name) => ({
    id: `tracer-${name}`,
    name,
    value: form[name],
    onChange: (e) => change(name, e.target.value),
    "aria-invalid": !!errors[name],
    "aria-describedby": errors[name] ? `tracer-${name}-error` : undefined,
    className: `${inputClass} ${errors[name] ? "!border-red-600 dark:!border-red-400" : ""}`,
  });
  const details = STATUS_DETAILS[form.status] || {};
  const hasWorkDetails =
    form.status === "Employed" || form.status === "Self-employed";
  const visibleSteps = hasWorkDetails ? [0, 1, 2, 3] : [0, 1, 3];
  const reviewFields = REVIEW_FIELDS.filter(
    ([, key]) =>
      ["batch", "program", "status"].includes(key) ||
      details[key] ||
      (hasWorkDetails &&
        ["jobAlignment", "alignmentExplanation"].includes(key)),
  ).map(([label, key]) => [details[key] || label, key]);
  const studyTitle = formatStudyProgram(form.studyLevel, normalizeStudyCourse(form.studyCourse));
  const reviewValue = key => {
    if (key === "location" && form.address.country) return formatEmploymentAddress(form.address);
    if (key === "position" && form.status === "Studying") return studyTitle;
    if (key === "jobAlignment") return jobAlignmentLabel(form[key]);
    if (formMonthFields.includes(key)) return monthValue(form[key]);
    return form[key].trim();
  };
  const addressFields = (label, errorField) => (
    <div id={`tracer-${errorField}`} tabIndex={-1} className="border-t border-zinc-200 pt-5 outline-none dark:border-zinc-700">
      <AddressFields label={label} labelClassName={labelClass} address={form.address} inputClass={inputClass} previousLocation={form.location}
        error={errors[errorField]} onChange={address => { change("address", address); setErrors(previous => ({ ...previous, [errorField]: "" })); }} />
    </div>
  );
  const monthFields = (name, label, required, allowFuture) => (
    <div id={`tracer-${name}`} tabIndex={-1}>
      <StudyMonthFields label={label} labelClassName={labelClass} value={form[name]} inputClass={inputClass} onChange={value => change(name, value)} required={required} allowFuture={allowFuture} />
      {errors[name] && <p role="alert" className="mt-1 text-sm text-red-700 dark:text-red-400">{errors[name]}</p>}
    </div>
  );
  const [stepTitle, stepDescription] = STEPS[step];

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <AlumniSidebar
        user={user}
        mobileOpen={sidebarOpen}
        setMobileOpen={setSidebarOpen}
      />
      <div className="lg:pl-64">
        <AlumniTopbar
          user={user}
          title="Employment Tracer"
          onMenuClick={() => setSidebarOpen(true)}
        />
        <main className="mx-auto max-w-3xl p-4 sm:p-6 workspace-page">
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-900 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 workspace-page-header">
            <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/10 text-brand dark:text-brand">
              <ClipboardCheck size={26} />
            </span>
            <h1 className="text-2xl font-bold tracking-tight">
              Employment Tracer {CURRENT_YEAR}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Help CLSU track graduate outcomes. Takes about 3 minutes.
            </p>
            {!updateRequired && inGracePeriod && (
              <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
                Optional for now. Your first required employment update is on {new Date(quarterlyStatus.firstRequiredAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' })}.
              </p>
            )}
            {answered && (
              <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1.5 text-xs font-semibold text-brand dark:text-brand">
                <CheckCircle2 size={14} />
                You already answered — update anytime
              </p>
            )}
            {currentForm && (
              <dl className="mt-5 grid gap-4 border-t border-zinc-200 pt-5 text-sm sm:grid-cols-3 dark:border-zinc-800">
                {[
                  ["Batch", currentForm.batch],
                  ["Program", currentForm.program],
                  ["Employment", currentForm.status],
                  [currentForm.status === "Studying" ? "School" : STATUS_DETAILS[currentForm.status]?.company, currentForm.company],
                  [currentForm.status === "Studying" ? "Current studies" : STATUS_DETAILS[currentForm.status]?.position, currentForm.position],
                  ["Expected completion", currentForm.status === "Studying" ? monthValue(currentForm.expectedCompletionMonth) : ""],
                  ["Location", currentForm.location],
                ].filter(([, value]) => value).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      {label}
                    </dt>
                    <dd className="mt-1 break-words font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={openStudy} className={primaryButton}>
                {answered ? "Update my response" : "Start employment tracer"}
                <ArrowRight size={18} />
              </button>
              <Link to="/alumni/employment/history" className={secondaryButton}>Employment History</Link>
            </div>
          </section>
        </main>
      </div>
      {showModal && (
        <dialog
          ref={dialogRef}
          data-tracer-modal
          closedby={updateRequired || saving ? "none" : "closerequest"}
          aria-labelledby="tracer-modal-title"
          aria-describedby="tracer-modal-description"
          onKeyDown={(e) => {
            if (e.key === "Escape" && (saving || updateRequired))
              e.preventDefault();
          }}
          onCancel={(e) => {
            e.preventDefault();
            if (!saving && !updateRequired) setModalOpen(false);
          }}
          className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-5xl overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50 p-0 text-zinc-900 shadow-2xl backdrop:bg-black/60 open:flex open:flex-col sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100%-2rem)] dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          style={{
            fontFamily:
              "'Libre Franklin', ui-sans-serif, system-ui, sans-serif",
          }}
        >
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-zinc-200 px-4 py-4 sm:px-7 dark:border-zinc-800">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <h2 id="tracer-modal-title" className="text-xl font-bold tracking-tight sm:text-2xl">
                  Employment Tracer {CURRENT_YEAR}
                </h2>
                {answered && !updateRequired && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand dark:text-brand">
                    <CheckCircle2 size={14} /> Response saved
                  </p>
                )}
              </div>
              <p
                id="tracer-modal-description"
                className="mt-2 text-sm leading-relaxed text-zinc-600 sm:text-sm dark:text-zinc-400"
              >
                {updateRequired
                  ? `Your ${quarterlyStatus.quarter} update is required. Review and submit your details to continue, even if nothing has changed.`
                  : "Help CLSU track graduate outcomes. Takes about 3 minutes."}
              </p>
            </div>
            {updateRequired ? (
              <Link to="/logout" className="shrink-0 rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 hover:underline dark:text-zinc-300">
                Logout
              </Link>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                aria-label="Close employment tracer"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <X size={22} />
              </button>
            )}
          </header>
          {loading ? (
            <ContentSkeleton variant="form" count={1} label="Loading your response…" />
          ) : loadError ? (
            <div role="alert" className="space-y-4 p-6">
              <p className="text-sm text-red-700 dark:text-red-400">
                {loadError}
              </p>
              <button
                type="button"
                onClick={loadResponse}
                className={secondaryButton}
              >
                Retry
              </button>
            </div>
          ) : done ? (
            <section
              role="status"
              className="m-4 min-h-0 overflow-y-auto rounded-xl border border-zinc-200 bg-white px-5 py-10 text-center sm:m-7 dark:border-zinc-700 dark:bg-zinc-900"
            >
              <span className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-brand text-black ">
                <Check size={32} />
              </span>
              <h3
                ref={headingRef}
                tabIndex={-1}
                className="text-2xl font-semibold outline-none"
              >
                Thank you!
              </h3>
              <p className="mt-2 text-zinc-600 dark:text-zinc-400">
                Your tracer response has been saved.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={openStudy}
                  className={secondaryButton}
                >
                  Update my response
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className={primaryButton}
                >
                  Done
                </button>
              </div>
            </section>
          ) : (
            <form onSubmit={advance} noValidate className="flex min-h-0 flex-col">
              <div ref={formBodyRef} className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-7 sm:py-5">
                <fieldset disabled={saving} className="min-w-0">
                  <ol
                    aria-label="Employment tracer progress"
                    className="mb-4 flex items-center gap-2 sm:mb-5"
                  >
                    {visibleSteps.map((stepId, index) => (
                      <li
                        key={stepId}
                        className={`flex min-w-0 items-center gap-1.5 ${index < visibleSteps.length - 1 ? "flex-1" : ""}`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setStep(stepId);
                            setSaveError("");
                          }}
                          disabled={stepId > step || saving}
                          aria-current={stepId === step ? "step" : undefined}
                          aria-label={`Step ${index + 1}: ${STEPS[stepId][0]}`}
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-default ${stepId <= step ? "border-brand bg-brand text-black" : "border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"}`}
                        >
                          {index + 1}
                        </button>
                        {index < visibleSteps.length - 1 && (
                          <span
                            aria-hidden="true"
                            className={`h-0.5 min-w-3 flex-1 rounded-full ${stepId < step ? "bg-brand" : "bg-zinc-200 dark:bg-zinc-700"}`}
                          />
                        )}
                      </li>
                    ))}
                  </ol>
                  <section className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-zinc-700 dark:bg-zinc-900">
                    <h3
                      ref={headingRef}
                      tabIndex={-1}
                      className="text-lg font-bold tracking-tight outline-none"
                    >
                      {stepTitle}
                    </h3>
                    <p className="mb-5 mt-1 text-sm leading-5 text-zinc-600 dark:text-zinc-400">
                      {stepDescription}
                    </p>
                    {step === 0 && (
                      <div className={formGrid}>
                        <Field
                          name="batch"
                          label="Batch Graduated"
                          error={errors.batch}
                        >
                          <select {...controlProps("batch")} required disabled={Boolean(savedForm?.batch)} aria-describedby="graduation-year-help">
                            <option value="" disabled>
                              Select graduation year
                            </option>
                            {form.batch &&
                              !GRADUATION_YEARS.includes(form.batch) && (
                                <option value={form.batch}>{form.batch}</option>
                              )}
                            {GRADUATION_YEARS.map((year) => (
                              <option key={year} value={year}>
                                {year}
                              </option>
                            ))}
                          </select>
                          <p id="graduation-year-help" className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                            {savedForm?.batch
                              ? "Your graduation year is saved and cannot be changed."
                              : "Check your graduation year carefully. It cannot be changed after saving."}
                          </p>
                        </Field>
                        <Field
                          name="program"
                          label="Program"
                          error={errors.program}
                        >
                          <select {...controlProps("program")} required disabled={Boolean(savedForm?.program)} aria-describedby="program-lock-help">
                            <option value="" disabled>
                              Select your program
                            </option>
                            {form.program &&
                              !CLSU_PROGRAMS.includes(form.program) && (
                                <optgroup label="Previously saved program">
                                  <option value={form.program}>
                                    {form.program}
                                  </option>
                                </optgroup>
                              )}
                            {CLSU_PROGRAM_GROUPS.map(({ college, programs }) => (
                              <optgroup key={college} label={college}>
                                {programs.map((program) => (
                                  <option key={program} value={program}>
                                    {program}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                          <p id="program-lock-help" className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                            {savedForm?.program
                              ? "Your program is saved and cannot be changed."
                              : "Check your program carefully. It cannot be changed after saving."}
                          </p>
                        </Field>
                      </div>
                    )}
                    {step === 1 && (
                      <div className="space-y-5">
                        <div className="sm:max-w-sm">
                          <Field
                            name="status"
                            label="Employment Status"
                            error={errors.status}
                          >
                            <select {...controlProps("status")} required>
                              {STATUSES.map((status) => (
                                <option key={status}>{status}</option>
                              ))}
                            </select>
                          </Field>
                        </div>
                        {form.status === "Unemployed" ? (
                          <div className={formGrid}>
                            {monthFields("unemployedSince", "Unemployed since")}
                            <Field name="jobPreference" label={details.jobPreference} optional>
                              <input {...controlProps("jobPreference")} maxLength={200} />
                            </Field>
                          </div>
                        ) : (
                          <>
                            <div className={formGrid}>
                              <Field
                                name="company"
                                label={details.company}
                                error={errors.company}
                              >
                                <input
                                  {...controlProps("company")}
                                  placeholder={
                                    form.status === "Studying"
                                      ? "e.g. CLSU Graduate School"
                                      : form.status === "Self-employed"
                                        ? "Your business or freelance name"
                                        : "Your employer"
                                  }
                                />
                              </Field>
                              {hasWorkDetails && (
                                <>
                                  <Field name="position" label={details.position} error={errors.position}>
                                    <input {...controlProps("position")} placeholder={form.status === "Self-employed" ? "e.g. Freelance Web Developer" : "e.g. HR Manager"} />
                                  </Field>
                                  <Field name="salaryRange" label={details.salaryRange} optional>
                                    <select {...controlProps("salaryRange")}>
                                      {!SALARY_RANGES.includes(form.salaryRange) && <option>{form.salaryRange}</option>}
                                      {SALARY_RANGES.map(range => <option key={range}>{range}</option>)}
                                    </select>
                                  </Field>
                                  {monthFields("employmentDate", form.status === "Self-employed" ? "Business start" : "Employment start")}
                                  <div className="sm:col-span-2">
                                    <EmploymentSectorSelect options={EMPLOYMENT_SECTORS} value={form.industry} disabled={saving} className={inputClass} labelClassName={labelClass}
                                      label="Employment sector (optional)" required={false} onChange={industry => change("industry", industry)} />
                                  </div>
                                </>
                              )}
                              {form.status === "Studying" && (
                                <>
                                  <Field name="studyLevel" label="Degree level" error={errors.studyLevel}>
                                    <select {...controlProps("studyLevel")} required>
                                      <option value="">Select degree level</option>
                                      {STUDY_LEVELS.map(level => <option key={level.value} value={level.value}>{level.label}</option>)}
                                    </select>
                                  </Field>
                                  <div className="sm:col-span-2">
                                    <Field name="studyCourse" label="Course name" error={errors.studyCourse}>
                                      <input {...controlProps("studyCourse")} maxLength={200} placeholder="e.g. Information Technology" />
                                      <p className="mt-1.5 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                                        {studyTitle ? `Shown as ${studyTitle}.` : `Typing Information Technology gives ${formatStudyProgram(form.studyLevel || "masters", "Information Technology")}.`}
                                      </p>
                                    </Field>
                                  </div>
                                  {monthFields("studyStartMonth", "Study start", true)}
                                  {monthFields("expectedCompletionMonth", "Expected completion", false, true)}
                                </>
                              )}
                            </div>
                            {hasWorkDetails && addressFields(details.location, "workAddress")}
                            {form.status === "Studying" && addressFields("School location", "schoolAddress")}
                          </>
                        )}
                      </div>
                    )}
                    {step === 2 && (
                      <div className="space-y-5">
                        <div className="rounded-xl bg-emerald-50 p-4 text-sm leading-6 text-brand dark:bg-zinc-800/40 dark:text-emerald-200">
                          How does your current work relate to{" "}
                          <strong>{form.program}</strong>? Consider the knowledge
                          and skills you use in your work.
                        </div>
                        <Field
                          name="jobAlignment"
                          label="Program-job alignment"
                          error={errors.jobAlignment}
                        >
                          <select {...controlProps("jobAlignment")} required>
                            <option value="">
                              Select relationship to your program
                            </option>
                            {JOB_ALIGNMENT_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </Field>
                        <p className="text-xs leading-6 text-zinc-500 dark:text-zinc-400">
                          Directly related: your main duties use your program's
                          core skills. Partly related: you use some of those
                          skills. Unrelated: your main duties are in another
                          field. Choose Not sure if you cannot assess the
                          relationship.
                        </p>
                        <Field
                          name="alignmentExplanation"
                          label="Main duties and relationship to your program"
                          error={errors.alignmentExplanation}
                        >
                          <textarea
                            {...controlProps("alignmentExplanation")}
                            required
                            maxLength={1000}
                            rows={4}
                            className={`${inputClass} !h-auto py-3`}
                            placeholder="Describe what you do and which skills from your program you use, or explain why your work is unrelated."
                          />
                        </Field>
                      </div>
                    )}
                    {step === 3 && (
                      <dl>
                        {reviewFields.map(([label, key]) => (
                          <div
                            key={key}
                            className="flex flex-col gap-1 border-t border-zinc-200 py-3 first:border-0 first:pt-0 last:pb-0 sm:flex-row sm:justify-between sm:gap-6 dark:border-zinc-800"
                          >
                            <dt className="text-sm text-zinc-500 dark:text-zinc-400">
                              {label}
                            </dt>
                            <dd className="min-w-0 break-words text-[13px] font-semibold sm:max-w-[65%] sm:text-right">
                              {reviewValue(key) || "—"}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </section>
                </fieldset>
                {saveError && (
                  <p
                    role="alert"
                    className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-400"
                  >
                    {saveError}
                  </p>
                )}
              </div>
              <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50 px-4 py-3 sm:px-7 dark:border-zinc-800 dark:bg-zinc-950">
                <button
                  type="button"
                  disabled={step === 0 || saving}
                  onClick={() => {
                    setStep(visibleSteps[visibleSteps.indexOf(step) - 1]);
                    setSaveError("");
                  }}
                  className={secondaryButton}
                >
                  <ArrowLeft size={18} />
                  Previous
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={primaryButton}
                >
                  {saving ? (
                    <>
                      <LoaderCircle
                        size={18}
                        className="animate-spin motion-reduce:animate-none"
                      />
                      Saving…
                    </>
                  ) : step === 3 ? (
                    <>
                      {answered ? "Update response" : "Submit response"}
                      <Check size={18} />
                    </>
                  ) : (
                    <>
                      Next
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </footer>
            </form>
          )}
        </dialog>
      )}
    </div>
  );
}
