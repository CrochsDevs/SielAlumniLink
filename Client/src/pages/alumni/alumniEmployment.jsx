import ContentSkeleton from "../../components/ui/Skeleton";
import PageHeader from "../../components/ui/PageHeader";
import EmploymentHistoryTable from "../../components/tracer/EmploymentHistoryTable";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Building2, History } from "lucide-react";
import { useAuth } from "../../context/useAuth";
import AlumniSidebar from "../../layout/sidebar/alumni/alumniSidebar";
import AlumniTopbar from "../../layout/topbar/alumni/alumniTopbar";
import api from "../../utils/axios";
import { formatStudyProgram, normalizeStudyCourse, STUDY_COURSE_HINT, STUDY_LEVELS } from "../../../../Shared/study-program.js";
import { formatEmploymentAddress, PHILIPPINES } from "../../../../Shared/employment-address.js";
import { AddressFields, StudyMonthFields } from "../../components/tracer/EmploymentFields";
import { addressError, emptyAddress, emptyMonth, EMPLOYMENT_SECTORS, monthValue, OTHER_SECTOR, parseMonthSelection, prefillEmploymentAddress } from "../../utils/employmentFields";
import EmploymentSectorSelect from "../../components/career/EmploymentSectorSelect";
import "./alumniEmployment.css";

const STATUSES = ["Employed", "Self-employed", "Unemployed", "Studying"];
const emptyForm = {
  employmentStatus: "",
  currentCompany: "",
  position: "",
  industry: "",
  companyAddress: emptyAddress,
  schoolAddress: emptyAddress,
  startDate: "",
  studySchool: "",
  studyLevel: "",
  studyCourse: "",
  studyStartMonth: emptyMonth,
  studyExpectedCompletionMonth: emptyMonth,
  unemployedSince: "",
  jobPreference: "",
};
const card =
  "rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6";
const input =
  "alumni-employment-field mt-1 h-9 w-full min-w-0 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:[color-scheme:dark]";
const button =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-xs font-semibold text-white hover:bg-brand disabled:opacity-50";
const fromState = (state) => {
  const latest = state.currentDetails ?? state.employmentUpdates?.at(-1);
  const details = latest?.employmentStatus === state.employmentStatus ? latest : null;
  return {
    ...emptyForm,
    currentCompany: state.currentCompany || "",
    position: state.position || "",
    industry: state.industry === "Other" ? OTHER_SECTOR : state.industry || "",
    companyAddress: prefillEmploymentAddress(state.companyAddress, state.location),
    schoolAddress: details?.employmentStatus === "Studying" ? prefillEmploymentAddress(details.address, details.location) : emptyAddress,
    startDate: state.startDate || "",
    employmentStatus: STATUSES.includes(state.employmentStatus) ? state.employmentStatus : "",
    studySchool: details?.studySchool || "",
    studyLevel: details?.studyLevel === "phd" ? "doctoral" : details?.studyLevel || "",
    studyCourse: details?.studyCourse || details?.studyProgram || "",
    studyStartMonth: parseMonthSelection(details?.employmentStatus === "Studying" ? details.startDate : ""),
    studyExpectedCompletionMonth: parseMonthSelection(details?.expectedCompletionMonth),
    unemployedSince: details?.employmentStatus === "Unemployed" ? details.startDate || "" : "",
    jobPreference: details?.jobPreference || "",
  };
};

export default function AlumniEmployment({ historyView = false }) {
  const { user, refreshUser } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [record, setRecord] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [addressIssue, setAddressIssue] = useState("");
  const [message, setMessage] = useState("");
  const pending = useRef(false);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setAddressIssue("");
    try {
      const { data } = await api.get("/employment/me");
      setRecord(data.data);
      setForm(fromState(data.data));
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load employment. Please retry.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => { if (active) void load(); });
    return () => { active = false; };
  }, [load]);
  const saveEmployment = async address => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const location = address ? formatEmploymentAddress(address) : "";
      const response = await api.put("/employment/me", {
        ...form,
        // Also send the display address for servers that still accept a plain location.
        location,
        studyStartMonth: monthValue(form.studyStartMonth),
        studyExpectedCompletionMonth: monthValue(form.studyExpectedCompletionMonth),
        industry: form.industry.trim(),
        revision: record.historyRevision,
      });
      const saved = response.data.data;
      const savedForm = fromState(saved);
      setRecord(saved);
      if (address) {
        const savedAddress = form.employmentStatus === "Studying" ? savedForm.schoolAddress : savedForm.companyAddress;
        const sameAddress = savedAddress.country === address.country && (address.country !== PHILIPPINES ||
          (savedAddress.province === address.province && savedAddress.city === address.city));
        if (!sameAddress) {
          setAddressIssue("The saved record did not include this address. Your selection is still here so you can retry.");
          return;
        }
      }
      setForm(savedForm);
      setMessage("Employment updated.");
      await refreshUser();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to save. Please try again.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const working =
    form.employmentStatus === "Employed" ||
    form.employmentStatus === "Self-employed";
  const studyProgramPreview = formatStudyProgram(form.studyLevel, normalizeStudyCourse(form.studyCourse));
  const studyProgramExample = formatStudyProgram(form.studyLevel || "masters", "Information Technology");
  const updateField = (name, value) => {
    setForm(previous => ({ ...previous, [name]: value }));
    setMessage("");
    if (name === "companyAddress" || name === "schoolAddress") setAddressIssue("");
  };
  const field = (
    name,
    label,
    required = false,
    type = "text",
    { hint, placeholder } = {},
  ) => (
    <label className="block text-xs font-medium">
      {label}
      {required && " *"}
      <input
        aria-label={label}
        aria-describedby={hint ? `employment-${name}-hint` : undefined}
        type={type}
        value={form[name]}
        placeholder={placeholder}
        onChange={event => updateField(name, event.target.value)}
        required={required}
        maxLength={200}
        className={input}
      />
      {hint && <span id={`employment-${name}-hint`} className="mt-1 block font-normal text-zinc-500 dark:text-zinc-400">{hint}</span>}
    </label>
  );
  return (
    <div className={`min-h-screen text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 ${historyView ? "bg-zinc-50" : "bg-zinc-100"}`}>
      <AlumniSidebar
        user={user}
        mobileOpen={sidebarOpen}
        setMobileOpen={setSidebarOpen}
      />
      <div className="lg:pl-64">
        <AlumniTopbar
          user={user}
          title={historyView ? "Employment History" : "Employment"}
          onMenuClick={() => setSidebarOpen(true)}
        />
        <main className={`mx-auto space-y-4 p-4 sm:p-6 workspace-page ${historyView ? "max-w-7xl" : "max-w-4xl"}`}>
          {historyView ? (
            <>
              <Link to="/alumni/employment" className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-brand focus-visible:outline-brand dark:text-zinc-300">
                <ArrowLeft size={16} aria-hidden="true" /> Back to My employment
              </Link>
              <PageHeader title={<span id="employment-history-heading">Employment History</span>}>
                <Link to="/alumni/profile" className="inline-flex min-h-10 items-center justify-center rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:border-brand hover:text-brand focus-visible:outline-brand dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">Manage past roles</Link>
              </PageHeader>
            </>
          ) : (
            <header className="rounded-2xl bg-gradient-to-br from-brand to-brand p-6 text-white workspace-page-header dark:from-zinc-900 dark:to-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Building2 size={25} aria-hidden="true" />
                  <h1 className="text-xl font-semibold">My employment</h1>
                </div>
                <Link to="/alumni/employment/history"
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/30 bg-white px-3 text-sm font-semibold text-brand hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700">
                  <History size={16} aria-hidden="true" /> Employment History
                </Link>
              </div>
              <p className="mt-2 text-sm leading-6 text-white/85">
                Keep your employment status and current role up to date.
              </p>
              {record && (
                <p className="mt-4 text-sm font-semibold">
                  {record.employmentStatus}
                  {record.currentCompany &&
                    ` · ${record.position} at ${record.currentCompany}`}
                </p>
              )}
            </header>
          )}
          {error && (
            <div
              role="alert"
              className={`${card} text-sm text-red-600 dark:text-red-400`}
            >
              {error}{" "}
              <button
                type="button"
                disabled={busy}
                onClick={load}
                className="font-semibold underline"
              >
                Refresh
              </button>
            </div>
          )}
          {loading ? (
            <ContentSkeleton variant="table" count={5} label={historyView ? "Loading employment history…" : "Loading employment…"} />
          ) : (
            record && (historyView ? (
              <EmploymentHistoryTable record={record} labelId="employment-history-heading" />
            ) : (
                <section className={card}>
                  <h2 className="text-base font-semibold">
                    Current employment
                  </h2>
                  <p className="mt-1 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
                    Each save adds your status and details to your employment history.
                  </p>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (working && !form.industry.trim()) {
                        setError("Please select your employment sector.");
                        return;
                      }
                      if (form.employmentStatus === "Studying" && !normalizeStudyCourse(form.studyCourse)) {
                        setError(STUDY_COURSE_HINT);
                        return;
                      }
                      const address = working ? form.companyAddress : form.employmentStatus === "Studying" ? form.schoolAddress : null;
                      const invalidAddress = address && addressError(address);
                      if (invalidAddress) {
                        setAddressIssue(invalidAddress);
                        setMessage("");
                        return;
                      }
                      setAddressIssue("");
                      void saveEmployment(address);
                    }}
                    className="mt-4"
                  >
                    <fieldset
                      disabled={busy}
                      className="grid gap-4 sm:grid-cols-2"
                    >
                      <label className="block text-xs font-medium">
                        Employment status *
                        <select
                          aria-label="Employment status"
                          required
                          value={form.employmentStatus}
                          onChange={(event) => {
                            setForm((previous) => ({
                              ...previous,
                              employmentStatus: event.target.value,
                            }));
                            setMessage("");
                            setAddressIssue("");
                          }}
                          className={`${input} block`}
                        >
                          <option value="">Select your status</option>
                          {STATUSES.map((status) => (
                            <option key={status}>{status}</option>
                          ))}
                        </select>
                      </label>
                      {working && (
                        <>
                          {field(
                            "currentCompany",
                            form.employmentStatus === "Self-employed"
                              ? "Current company / business"
                              : "Current company",
                            true,
                          )}
                          {field("position", "Position", true)}
                          {field("startDate", "Start month", true, "month")}
                          <div className="sm:col-span-2">
                            <EmploymentSectorSelect
                              options={EMPLOYMENT_SECTORS}
                              value={form.industry}
                              disabled={busy}
                              className={input}
                              onChange={sector => updateField("industry", sector)}
                            />
                          </div>
                          <AddressFields inputClass={input} label="Company address" address={form.companyAddress} previousLocation={record.location} error={addressIssue}
                            onChange={address => updateField("companyAddress", address)} />
                        </>
                      )}
                      {form.employmentStatus === "Studying" && (
                        <>
                          {field("studySchool", "School or university", true)}
                          <label className="block text-xs font-medium">
                            Degree level *
                            <select
                              required
                              value={form.studyLevel}
                              onChange={event => {
                                setForm(previous => ({ ...previous, studyLevel: event.target.value }));
                                setMessage("");
                              }}
                              className={`${input} block`}
                            >
                              <option value="">Select degree level</option>
                              {STUDY_LEVELS.map(level => <option key={level.value} value={level.value}>{level.label}</option>)}
                            </select>
                          </label>
                          {field("studyCourse", "Course name", true, "text", {
                            placeholder: "e.g. Information Technology",
                            hint: studyProgramPreview
                              ? <>Shown as <strong>{studyProgramPreview}</strong>.</>
                              : <>Typing Information Technology gives <strong>{studyProgramExample}</strong>.</>,
                          })}
                          <StudyMonthFields inputClass={input} label="Study start" required value={form.studyStartMonth}
                            onChange={value => updateField("studyStartMonth", value)} />
                          <StudyMonthFields inputClass={input} label="Expected completion" allowFuture value={form.studyExpectedCompletionMonth}
                            onChange={value => updateField("studyExpectedCompletionMonth", value)} />
                          <AddressFields inputClass={input} label="School location" address={form.schoolAddress} error={addressIssue}
                            onChange={address => updateField("schoolAddress", address)} />
                        </>
                      )}
                      {form.employmentStatus === "Unemployed" && (
                        <>
                          {field("unemployedSince", "Unemployed since", false, "month")}
                          {field("jobPreference", "Job or industry sought")}
                        </>
                      )}
                      {!working && form.employmentStatus && (
                        <p className="text-xs leading-6 text-zinc-500 sm:col-span-2 dark:text-zinc-400">
                          Saving this status ends any current role and preserves
                          your work history.
                        </p>
                      )}
                      <div className="sm:col-span-2">
                        <button type="submit" className={button}>
                          {busy ? "Saving…" : "Save employment"}
                        </button>
                        {message && <p role="status" className="mt-2 text-sm text-brand">{message}</p>}
                        {record.employmentUpdatedAt && (
                          <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                            Last updated{" "}
                            {new Date(
                              record.employmentUpdatedAt,
                            ).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </p>
                        )}
                      </div>
                    </fieldset>
                  </form>
                </section>
            ))
          )}
        </main>
      </div>
    </div>
  );
}
