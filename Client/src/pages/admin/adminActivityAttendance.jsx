import ContentSkeleton from "../../components/ui/Skeleton";
import AdminStatCard from "../../components/admin/AdminStatCard";
import { AdminStatGrid } from "../../components/admin/AdminUI";
import PageHeader from "../../components/ui/PageHeader";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BadgeCheck, Users, Video } from "lucide-react";
import { useAuth } from "../../context/useAuth";
import AdminSidebar from "../../layout/sidebar/admin/adminSidebar";
import AdminTopbar from "../../layout/topbar/alumni/adminTopbar";
import CertificatePreview from "../../components/student/CertificatePreview";
import api from "../../utils/axios";
import useVisiblePolling from "../../hooks/useVisiblePolling";

const card =
  "admin-panel";
const time = (value) =>
  new Date(value).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
export default function AdminActivityAttendance() {
  const { eventId } = useParams(),
    { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false),
    [event, setEvent] = useState(null),
    [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(""),
    [certificate, setCertificate] = useState(null);
  const posting = useRef(false);
  const load = useCallback(async () => {
    try {
      const [activity, roster] = await Promise.all([
        api.get(`/events/${eventId}`),
        api.get(`/events/${eventId}/participants`),
      ]);
      setEvent(activity.data.data);
      setPeople(roster.data.data);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load registrations.");
    } finally {
      setLoading(false);
    }
  }, [eventId]);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  useVisiblePolling(load, 15000);
  const submit = async (person, action) => {
    if (posting.current) return;
    posting.current = true;
    setBusy(person.authId);
    setError("");
    try {
      const response = await api.post(
        `/events/${eventId}/participants/${person.authId}/${action}`,
      );
      if (action === "certificate") setCertificate(response.data.data);
      await load();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to save participation. Please try again.",
      );
    } finally {
      posting.current = false;
      setBusy("");
    }
  };
  const online = event?.deliveryMode === "online";
  const hasAttendance = (person) => online
    ? !!person.onlineConfirmedAt || person.attendedSeconds > 0
    : !!person.onsiteCheckedInAt;
  const attended = people.filter(hasAttendance).length;
  return (
    <div className="min-h-screen bg-zinc-100 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <AdminSidebar
        user={user}
        mobileOpen={sidebarOpen}
        setMobileOpen={setSidebarOpen}
      />
      <div className="lg:pl-64">
        <AdminTopbar
          user={user}
          title="Registration & attendance"
          onMenuClick={() => setSidebarOpen(true)}
        />
        <main className="workspace-page mx-auto max-w-5xl space-y-5 p-3 sm:p-6">
          <Link
            to="/admin/events"
            className="inline-flex items-center gap-2 text-xs text-zinc-500"
          >
            <ArrowLeft size={14} />
            Back to calendar
          </Link>
          <PageHeader title={event?.title || "Registration & attendance"} description={event ? `${online ? "Online" : "On site"} - ${time(event.startAt)}` : "Registered participants and verified attendance"}>
            <Link to={`/admin/certificates?view=evaluations&event=${encodeURIComponent(eventId)}`} className="admin-button admin-button-secondary">Evaluation form</Link>
            {online && event.googleMeetUrl && (
              <a href={event.googleMeetUrl} target="_blank" rel="noopener noreferrer" className="admin-button admin-button-primary">
                <Video size={15} />
                Open Google Meet
              </a>
            )}
          </PageHeader>
          {error && (
            <p role="alert" className={`${card} p-4 text-sm text-red-600`}>
              {error}{" "}
              <button onClick={load} className="underline">
                Retry
              </button>
            </p>
          )}
          {loading ? (
            <ContentSkeleton variant="table" count={5} label="Loading registrations..." />
          ) : (
            event && (
              <>
                <AdminStatGrid columns={3}>
                  {[
                    { label: "Registered", value: people.length, icon: Users, detail: "Registered participants" },
                    { label: online ? "Recorded attendance" : "Checked in", value: attended, icon: BadgeCheck, detail: online ? "Participants with verified attendance" : "Participants checked in at the venue" },
                    { label: "Certificates issued", value: people.filter(person => person.certificateId).length, icon: BadgeCheck, detail: "Participants with certificates" },
                  ].map((item, index) => <AdminStatCard key={item.label} {...item} featured={index === 0} />)}
                </AdminStatGrid>
                <section
                  className={`${card} p-4 text-xs leading-6 text-zinc-500`}
                >
                  <p>
                    Registration is{" "}
                    {event.registrationWindow.state === "upcoming"
                      ? "not open yet"
                      : event.registrationWindow.state}
                    .{" "}
                    {event.registrationWindow.opensAt &&
                      `Opens ${time(event.registrationWindow.opensAt)}. `}
                    Closes {time(event.registrationWindow.closesAt)}.
                  </p>
                  <p className="mt-1">
                    {online
                      ? "Verify who joined Google Meet and mark them present."
                      : "Check in registered participants at the venue."} Certificates can be issued after the activity ends and the participant submits the evaluation.
                  </p>
                </section>
                <section className="space-y-3">
                  {!people.length && (
                    <div className={`${card} p-10 text-center`}>
                      <Users size={25} className="mx-auto text-zinc-400" />
                      <p className="mt-3 text-sm text-zinc-500">
                        No registered participants yet.
                      </p>
                    </div>
                  )}
                  {people.map((person) => (
                    <article
                      key={person.authId}
                      data-participant={person.authId}
                      className={`${card} flex flex-wrap items-center justify-between gap-4 p-5`}
                    >
                      <div className="min-w-0">
                        <h2 className="admin-section-title break-words text-sm font-semibold">
                          {person.name}
                        </h2>
                        <p className="mt-1 break-words text-xs text-zinc-500">
                          {person.email}
                        </p>
                        {!person.certificateId && <p className="mt-1 text-[11px] text-zinc-500">{person.evaluationSubmittedAt ? "Evaluation submitted" : "Awaiting evaluation"}</p>}
                        <p className="mt-2 text-[11px] text-zinc-500">
                          Registered {time(person.registeredAt)}
                        </p>
                        <p className="mt-1 text-[11px] font-medium text-brand dark:text-brand">
                          {online
                            ? person.onlineConfirmedAt
                              ? `Attendance confirmed ${time(person.onlineConfirmedAt)}`
                              : person.attendedSeconds > 0
                              ? `${Math.floor(person.attendedSeconds / 60)}m ${person.attendedSeconds % 60}s recorded`
                              : "No recorded meeting attendance"
                            : person.onsiteCheckedInAt
                              ? `Checked in ${time(person.onsiteCheckedInAt)}`
                              : "Awaiting on-site check-in"}
                        </p>
                      </div>
                      {person.certificateId ? (
                        <span className="inline-flex items-center gap-2 text-xs font-semibold text-brand">
                          <BadgeCheck size={16} />
                          Certificate issued
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {!hasAttendance(person) && (
                            <button
                              type="button"
                              disabled={!!busy || !event.hasStarted}
                              onClick={() => submit(person, "check-in")}
                              className="min-h-10 rounded-lg border border-zinc-300 px-4 text-xs font-semibold disabled:opacity-40 dark:border-zinc-700"
                            >
                              {busy === person.authId
                                ? "Saving..."
                                : online ? "Mark present" : "Check in"}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={
                              !!busy ||
                              !hasAttendance(person) || !event.hasEnded || !person.evaluationSubmittedAt
                            }
                            onClick={() => submit(person, "certificate")}
                            className="min-h-10 rounded-lg bg-brand px-4 text-xs font-semibold text-white disabled:opacity-40"
                          >
                            {busy === person.authId
                              ? "Saving..."
                              : "Confirm & issue certificate"}
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </section>
              </>
            )
          )}
          {certificate && (
            <CertificatePreview
              certificate={certificate}
              onClose={() => setCertificate(null)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
