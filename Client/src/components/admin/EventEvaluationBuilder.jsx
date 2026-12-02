import { useEffect, useState } from "react";
import { AdminButton } from "./AdminUI";
import api from "../../utils/axios";
import { evaluationPath } from "../../utils/evaluationLink";

const field = "w-full rounded-lg border border-zinc-200 bg-white p-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-900";
const newQuestion = () => ({ key: crypto.randomUUID(), prompt: "", type: "rating" });

export default function EventEvaluationBuilder({ events, initialEventId, onPublished }) {
  const [eventId, setEventId] = useState(initialEventId || "");
  return (
    <section className="admin-panel space-y-4 p-5" aria-label="Evaluation forms">
      <label className="block max-w-xl space-y-2 text-sm font-semibold">
        <span>Activity</span>
        <select className={field} value={eventId} onChange={event => setEventId(event.target.value)}>
          <option value="">Select an activity</option>
          {events.map(event => <option key={event._id} value={event._id}>{event.title} · {new Date(event.startAt).toLocaleDateString("en-PH", { timeZone: "Asia/Manila" })}</option>)}
        </select>
      </label>
      {eventId && <EvaluationEditor key={eventId} eventId={eventId} onPublished={onPublished} />}
    </section>
  );
}

function EvaluationEditor({ eventId, onPublished }) {
  const [title, setTitle] = useState("Activity Evaluation");
  const [questions, setQuestions] = useState(() => [{ ...newQuestion(), prompt: "How would you rate the activity overall?" }]);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get(`/events/${eventId}/evaluation`, { signal: controller.signal })
      .then(response => setData(response.data.data))
      .catch(err => {
        if (!controller.signal.aborted) setError(err.response?.data?.message || "Unable to load the evaluation.");
      });
    return () => controller.abort();
  }, [eventId, reload]);
  const updateQuestion = (key, change) => setQuestions(items =>
    items.map(item => item.key === key ? { ...item, ...change } : item),
  );
  const publish = async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await api.post(`/events/${eventId}/evaluation`, {
        title,
        questions: questions.map(({ prompt, type }) => ({ prompt, type })),
      });
      setData({ form: response.data.data, responses: [] });
      onPublished();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to publish the evaluation.");
      if (err.response?.status === 409) setReload(value => value + 1);
    } finally {
      setBusy(false);
    }
  };
  const refresh = () => {
    setError("");
    setReload(value => value + 1);
  };
  return (
    <div className="space-y-4">
      {error && <p role="alert" className="text-sm text-red-600">{error} <button type="button" onClick={refresh} className="underline">Refresh</button></p>}
      {!data && !error && <p role="status" className="text-sm text-zinc-500">Loading evaluation…</p>}
      {data && (data.form ? (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">{data.form.title}</h2>
          <ShareEvaluationLink eventId={eventId} />
          <ol className="list-decimal space-y-1 pl-5 text-sm">{data.form.questions.map((question, index) =>
            <li key={index}>{question.prompt} <span className="text-xs text-zinc-500">({question.type === "rating" ? "1–5 rating" : "Written answer"})</span></li>,
          )}</ol>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Responses ({data.responses.length})</h3>
            <AdminButton variant="secondary" onClick={refresh}>Refresh responses</AdminButton>
          </div>
          {!data.responses.length && <p className="text-sm text-zinc-500">No submissions yet.</p>}
          {data.responses.map(response => (
            <details key={response._id} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-700">
              <summary className="cursor-pointer font-medium">{response.name || "Participant"} · {new Date(response.submittedAt).toLocaleString("en-PH", { timeZone: "Asia/Manila" })}</summary>
              <dl className="mt-3 space-y-2">{data.form.questions.map((question, index) => (
                <div key={index}><dt className="font-medium">{question.prompt}</dt><dd className="whitespace-pre-wrap break-words">{response.answers[index]}</dd></div>
              ))}</dl>
            </details>
          ))}
        </div>
      ) : (
        <form onSubmit={publish} className="max-w-3xl space-y-4">
          <p className="text-sm text-zinc-500">Participants can answer after the activity ends. Review your questions before publishing because the published form stays fixed.</p>
          <label className="block space-y-2 text-sm font-semibold">
            <span>Form title</span>
            <input required maxLength={120} className={field} value={title} onChange={event => setTitle(event.target.value)} />
          </label>
          {questions.map((question, index) => (
            <fieldset key={question.key} className="space-y-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-700">
              <legend className="px-1 text-sm font-semibold">Question {index + 1}</legend>
              <input aria-label={`Question ${index + 1} text`} required maxLength={300} className={field} value={question.prompt} onChange={event => updateQuestion(question.key, { prompt: event.target.value })} />
              <div className="flex flex-wrap items-center gap-3">
                <select aria-label={`Question ${index + 1} type`} className={`${field} max-w-48`} value={question.type} onChange={event => updateQuestion(question.key, { type: event.target.value })}>
                  <option value="rating">Rating (1–5)</option>
                  <option value="text">Written answer</option>
                </select>
                {questions.length > 1 && <button type="button" className="text-sm text-red-600" onClick={() => setQuestions(items => items.filter(item => item.key !== question.key))}>Remove question</button>}
              </div>
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            <AdminButton variant="secondary" disabled={questions.length >= 15 || busy} onClick={() => setQuestions(items => [...items, newQuestion()])}>Add question</AdminButton>
            <AdminButton type="submit" disabled={busy}>{busy ? "Publishing…" : "Publish evaluation"}</AdminButton>
          </div>
        </form>
      ))}
    </div>
  );
}

function ShareEvaluationLink({ eventId }) {
  const [message, setMessage] = useState("");
  const url = new URL(evaluationPath(eventId), window.location.origin).href;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied. Paste it into the Google Meet chat.");
    } catch {
      setMessage("Select the link and copy it manually.");
    }
  };
  return (
    <div className="space-y-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-700">
      <label htmlFor="evaluation-share-url" className="block text-sm font-semibold">Participant link</label>
      <div className="flex flex-wrap gap-2">
        <input id="evaluation-share-url" className={`${field} min-w-0 flex-1`} readOnly value={url} onFocus={event => event.target.select()} />
        <AdminButton variant="secondary" onClick={copy}>Copy participant link</AdminButton>
      </div>
      <p className="text-xs text-zinc-500">
        {local ? "This localhost link works only on this computer. Open the published form on the hosted site to share it with participants." : "Registered participants can open the form after the activity ends."}
      </p>
      <p role="status" className="text-xs text-brand">{message}</p>
    </div>
  );
}
