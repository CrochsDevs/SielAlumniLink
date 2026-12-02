import { useCallback, useEffect, useState } from "react";
import { FeedDialog } from "../feed/FeedComposer";
import useVisiblePolling from "../../hooks/useVisiblePolling";
import api from "../../utils/axios";

export default function CertificateEvaluations({ eventId }) {
  const [items, setItems] = useState([]);
  const [active, setActive] = useState(null);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const load = useCallback(async () => {
    try {
      const response = await api.get(eventId ? `/events/${eventId}/evaluation/mine` : "/events/evaluations/mine");
      setItems(eventId ? [response.data.data] : response.data.data);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load event evaluations.");
    } finally {
      setLoaded(true);
    }
  }, [eventId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  useVisiblePolling(load, 15000);

  const linkedItem = eventId ? items[0] : null;
  const selected = active || (!dismissed && linkedItem?.form ? linkedItem : null);
  const close = () => { setDismissed(true); setActive(null); };

  if (!eventId && !items.length && !error) return null;
  return (
    <section className="certificate-panel space-y-3 p-5" aria-labelledby="certificate-evaluations">
      <h2 id="certificate-evaluations" className="text-lg font-semibold">{eventId ? linkedItem?.eventTitle || "Survey status" : "Activity evaluations"}</h2>
      {!loaded && eventId && <p role="status" className="text-sm text-zinc-500">Loading evaluation…</p>}
      {error && <p className="text-sm text-red-600" role="alert">{error} <button type="button" className="underline" onClick={load}>Retry</button></p>}
      {items.map(item => (
        <article key={item.eventId} className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div className="min-w-0">
            {!eventId && <h3 className="break-words text-sm font-semibold">{item.eventTitle}</h3>}
            <p className={eventId ? "text-sm leading-6" : "mt-1 text-xs text-zinc-500"}>
              {item.certificateIssued ? "Your certificate has been issued."
                : item.submittedAt ? "Evaluation submitted. Waiting for certificate issuance."
                  : item.opensAt ? `Opens after the activity ends on ${new Date(item.opensAt).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })} (Philippine time).`
                    : item.form ? "Complete the evaluation to qualify for a certificate."
                      : "Waiting for the organizer to publish the evaluation."}
            </p>
          </div>
          {item.form && <button type="button" className="certificate-button certificate-primary" onClick={() => setActive(item)}>Answer evaluation</button>}
        </article>
      ))}
      {selected && (
        <EvaluationForm item={selected} onClose={close} onSubmitted={submittedAt => {
          setItems(current => current.map(item => item.eventId === selected.eventId ? { ...item, form: null, submittedAt } : item));
          close();
        }} />
      )}
    </section>
  );
}

function EvaluationForm({ item, onClose, onSubmitted }) {
  const [answers, setAnswers] = useState(() => item.form.questions.map(() => ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const setAnswer = (index, answer) => setAnswers(values => values.map((value, i) => i === index ? answer : value));
  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await api.post(`/events/${item.eventId}/evaluation/submit`, { answers });
      onSubmitted(response.data.data.submittedAt);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to submit the evaluation. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <FeedDialog title={item.form.title} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-zinc-500">{item.eventTitle}</p>
        {item.form.questions.map((question, index) => (
          <label key={index} className="block space-y-2 text-sm font-medium">
            <span>{question.prompt}</span>
            {question.type === "rating" ? (
              <select required className="certificate-field w-full" value={answers[index]} onChange={event => setAnswer(index, event.target.value ? Number(event.target.value) : "")}>
                <option value="">Select rating</option>
                <option value="1">1 · Very poor</option>
                <option value="2">2 · Poor</option>
                <option value="3">3 · Fair</option>
                <option value="4">4 · Good</option>
                <option value="5">5 · Excellent</option>
              </select>
            ) : (
              <textarea required rows={3} maxLength={1000} className="w-full rounded-lg border border-zinc-200 p-3 dark:border-zinc-700 dark:bg-zinc-900" value={answers[index]} onChange={event => setAnswer(index, event.target.value)} />
            )}
          </label>
        ))}
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        <button type="submit" disabled={busy} className="certificate-button certificate-primary">{busy ? "Submitting…" : "Submit evaluation"}</button>
      </form>
    </FeedDialog>
  );
}
