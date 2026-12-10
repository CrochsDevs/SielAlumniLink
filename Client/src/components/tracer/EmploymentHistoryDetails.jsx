import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import ContentSkeleton from "../ui/Skeleton";
import ProfileAvatar from "../profile/ProfileAvatar";
import api from "../../utils/axios";
import EmploymentHistoryTable from "./EmploymentHistoryTable";

export default function EmploymentHistoryDetails({ person, onClose }) {
  const name = person.name || person.email || "Alumni";
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const [record, setRecord] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!person.authId) return;
    const controller = new AbortController();
    api.get(`/employment/reports/${encodeURIComponent(person.authId)}/history`, { signal: controller.signal })
      .then(response => { if (!controller.signal.aborted) setRecord(response.data.data); })
      .catch(err => {
        if (!controller.signal.aborted) setError(err.response?.data?.message || "Unable to load employment history.");
      });
    return () => controller.abort();
  }, [person.authId, retry]);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [person._id]);
  const titleId = `employment-history-title-${person._id}`;
  return createPortal(<dialog ref={dialogRef} id={`employment-history-${person._id}`} aria-label={`${name} employment history`}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const controls = event.currentTarget.querySelectorAll('button:not([disabled]):not([tabindex="-1"]), a[href], summary, [tabindex="0"]');
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    className="fixed inset-0 m-auto h-fit max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[90rem] overflow-hidden rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-2xl backdrop:bg-black/60 open:flex open:flex-col sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:[color-scheme:dark]">
    <header className="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-200 px-4 py-4 sm:px-6 sm:py-5 dark:border-zinc-700">
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand/10 text-sm font-semibold text-brand ring-1 ring-black/5 sm:size-12 dark:ring-white/10"><ProfileAvatar user={person} fallback={name} /></span>
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-bold leading-tight sm:text-xl">Employment history</h2>
          <p className="mt-1 break-words text-sm text-zinc-600 dark:text-zinc-300">{name}</p>
        </div>
      </div>
      <button ref={closeRef} type="button" onClick={onClose} aria-label={`Close employment history for ${name}`}
        className="grid size-10 shrink-0 place-items-center rounded-lg text-zinc-600 hover:bg-zinc-100 focus-visible:outline-brand dark:text-zinc-300 dark:hover:bg-zinc-800"><X size={20} /></button>
    </header>
    <div className="flex min-h-0 flex-col overflow-hidden bg-zinc-50 px-4 py-4 sm:px-6 sm:py-5 dark:bg-zinc-900">
      {person.authId && !record && !error ? (
        <ContentSkeleton variant="table" count={3} label="Loading employment history" />
      ) : (
        <>
          {error && <p role="alert" className="mb-4 text-sm text-red-600 dark:text-red-400">{error}{" "}
            <button type="button" className="underline" onClick={() => { setError(""); setRetry(value => value + 1); }}>Retry</button>
          </p>}
          <EmploymentHistoryTable record={record || person} labelId={titleId} compact />
        </>
      )}
    </div>
  </dialog>, document.body);
}
