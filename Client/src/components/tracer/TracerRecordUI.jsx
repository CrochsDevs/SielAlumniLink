import { useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const STATUS_STYLE = {
  Employed:
    "bg-brand/10 text-brand ring-emerald-200/60 dark:bg-zinc-800 dark:text-brand dark:ring-brand",
  "Self-employed":
    "bg-blue-50 text-blue-600 ring-blue-200/60 dark:bg-blue-950 dark:text-blue-300 dark:ring-blue-800",
  Unemployed:
    "bg-red-50 text-red-600 ring-red-200/60 dark:bg-red-950 dark:text-red-300 dark:ring-red-800",
  Studying:
    "bg-amber-50 text-amber-700 ring-amber-200/60 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-800",
};

export function TracerStatusBadge({ status }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-[10.5px] font-semibold ring-1 ${STATUS_STYLE[status] || "bg-zinc-100 text-zinc-500 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:ring-zinc-700"}`}>
    {status || "—"}
  </span>;
}

export function TracerDetailsButton({ label, onClick }) {
  return <button type="button" aria-haspopup="dialog" aria-label={label} onClick={onClick}
    className="whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-brand hover:border-brand focus-visible:outline-brand dark:border-zinc-600 dark:bg-zinc-800">
    View details
  </button>;
}

export function TracerDetailsDialog({ title, name, status, sections, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <dialog ref={dialogRef} aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-0 m-auto h-fit max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-3xl overflow-hidden rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-2xl backdrop:bg-black/60 open:flex open:flex-col sm:max-h-[calc(100dvh-3rem)] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:[color-scheme:dark]">
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-200 px-4 py-4 sm:px-6 sm:py-5 dark:border-zinc-700">
        <div className="min-w-0">
          <h2 id={titleId} className={name ? "text-sm font-semibold text-zinc-600 dark:text-zinc-300" : "text-lg font-semibold"}>{title}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            {name && <p className="break-words text-xl font-semibold leading-tight sm:text-2xl">{name}</p>}
            {status && <TracerStatusBadge status={status} />}
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close response details"
          className="grid size-10 shrink-0 place-items-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 focus-visible:outline-brand dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800">
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <div tabIndex={0} role="region" aria-label={title} className="min-h-0 space-y-3 overflow-y-auto overscroll-contain bg-zinc-50 p-4 focus-visible:outline-inset focus-visible:outline-brand sm:px-6 sm:py-5 dark:bg-zinc-950/40">
        {sections.filter(([, fields]) => fields.length).map(([heading, fields]) => (
          <section key={heading} className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-900">
            <h3 className="mb-3 border-b border-zinc-100 pb-2.5 text-sm font-semibold text-zinc-900 dark:border-zinc-700 dark:text-zinc-100">{heading}</h3>
            <dl className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2 sm:gap-y-4">
              {fields.map(([label, value, layout]) => (
                <div key={label} className={
                  layout === "paragraph" ? "min-w-0 rounded-lg bg-zinc-50 p-3 sm:col-span-2 sm:p-4 dark:bg-zinc-800/70"
                  : layout === "wide" ? "min-w-0 sm:col-span-2" : "min-w-0"
                }>
                  <dt className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{label}</dt>
                  <dd className={`mt-1 whitespace-pre-wrap break-words text-sm ${layout === "paragraph" ? "max-w-[72ch] leading-6" : "leading-5"} ${value ? "text-zinc-900 dark:text-zinc-100" : "text-zinc-500 dark:text-zinc-400"}`}>
                    {value || "Not provided"}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </dialog>,
    document.body,
  );
}
