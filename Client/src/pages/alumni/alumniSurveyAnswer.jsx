import ContentSkeleton from "../../components/ui/Skeleton";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { gooeyToast as toast } from 'goey-toast';
import { ArrowLeft, CheckCircle2, Send } from "lucide-react";
import { useAuth } from "../../context/useAuth";
import AlumniSidebar from "../../layout/sidebar/alumni/alumniSidebar";
import AlumniTopbar from "../../layout/topbar/alumni/alumniTopbar";
import api from "../../utils/axios";
import SurveyChoiceAnswer from "./SurveyChoiceAnswer";
import { isSurveyAnswerComplete, surveyCompletion } from "../../utils/survey-answers";
import { surveyPages } from "../../utils/survey-pages";

const AlumniSurveyAnswer = () => {
  const { user } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [survey, setSurvey] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [page, setPage] = useState(0);
  const heading = useRef(null);
  const pending = useRef(false);
  const pages = surveyPages(survey?.questions || []);
  const completion = surveyCompletion(survey?.questions || [], answers);
  const currentPage = pages[page];
  const lastPage = page === pages.length - 1;
  useEffect(() => {
    if (!survey) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [page, survey]);

  useEffect(() => {
    let active = true;
    setLoading(true); setPage(0);
    Promise.all([
      api.get(`/surveys/${id}`),
      api.get(`/surveys/me/answers/${id}`),
    ])
      .then(([surveyRes, mineRes]) => {
        if (!active) return;
        setSurvey(surveyRes.data.data);
        const mine = mineRes.data.data;
        setAnswers(
          (surveyRes.data.data.questions || []).map(
            (_, i) => mine?.answers?.[i] || "",
          ),
        );
        setAnswered(!!mine);
      })
      .catch(() => { if (active) setSurvey(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (pending.current) return;
    if (currentPage?.questions.some(({ question, index }) => !isSurveyAnswerComplete(question, answers[index]))) {
      toast.error("Error", { description: "Please answer the required questions on this page" });
      return;
    }
    if (!lastPage) { setPage(previous => previous + 1); return; }
    const missing = pages.findIndex(section => section.questions.some(({ question, index }) => !isSurveyAnswerComplete(question, answers[index])));
    if (missing !== -1) {
      setPage(missing);
      toast.error("Error", { description: "Please answer all required questions" });
      return;
    }
    pending.current = true;
    setSaving(true);
    try {
      await api.post(`/surveys/${id}/answers`, { answers });
      toast.success("Thank you!", { description: "Your response has been recorded." });
      navigate("/alumni/surveys");
    } catch (err) {
      toast.error("Error", { description: err.response?.data?.message || "Failed to submit" });
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f3f6f3] dark:bg-zinc-950">
      <AlumniSidebar
        user={user}
        mobileOpen={sidebarOpen}
        setMobileOpen={setSidebarOpen}
      />

      <div className="lg:pl-64">
        <AlumniTopbar
          user={user}
          title="Tracer Study"
          onMenuClick={() => setSidebarOpen(true)}
        />

        <main className="mx-auto max-w-2xl p-4 sm:p-6 workspace-page">
          <button
            type="button"
            onClick={() => navigate("/alumni/surveys")}
            className="mb-3 flex items-center gap-1.5 text-[12.5px] font-semibold text-zinc-500 dark:text-zinc-400 transition hover:text-brand"
          >
            <ArrowLeft className="h-4 w-4" />
            All tracer studies
          </button>

          {loading ? (
            <ContentSkeleton variant="form" count={1} label="Loading tracer study..." />
          ) : !survey ? (
            <p className="rounded-3xl border border-brand/10 bg-white dark:bg-zinc-900 p-8 text-center text-[13px] text-zinc-500 dark:text-zinc-400 shadow-sm">
              Tracer study not found.
            </p>
          ) : (
            <section className="space-y-5">
              <div className="bg-gradient-to-r from-brand to-brand px-5 py-5 sm:px-6 workspace-page-header dark:from-zinc-900 dark:to-zinc-900">
                <h1 className="text-[16px] font-extrabold text-white">
                  {survey.title}
                </h1>
                {survey.description && (
                  <p className="mt-0.5 text-[12px] text-white/70">
                    {survey.description}
                  </p>
                )}
                {answered && (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-zinc-900/15 px-3 py-1 text-[11px] font-bold text-white">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Already answered — update anytime
                  </p>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="border-b border-zinc-200 pb-4 dark:border-zinc-700">
                  <div className="flex flex-wrap justify-between gap-2 text-sm"><span>{completion.answered} of {completion.total} required questions answered</span><strong>{completion.percent}% complete</strong></div>
                  <progress className="mt-3 w-full accent-emerald-600" aria-label="Required questions completed" max={100} value={completion.percent} />
                  <p className="mt-2 text-xs text-zinc-500">Page {page + 1} of {pages.length} ? {completion.ready ? 'Ready to submit' : 'Complete the required questions to submit'}. Changes are saved when you submit.</p>
                </div>
                <h2 ref={heading} tabIndex={-1} className="scroll-mt-24 text-lg font-semibold text-zinc-900 outline-none dark:text-zinc-100">{currentPage?.title || 'Questions'}</h2>
                {(currentPage?.questions || []).map(({ question: q, index: i }) => (
                  <div key={i}>
                    <label id={`survey-question-label-${i}`} htmlFor={`survey-answer-${i}`} className="mb-1.5 block text-[13px] font-bold text-zinc-800 dark:text-zinc-100">
                      {i + 1}. {q.text} {q.required !== false ? <span className="text-red-600" aria-hidden="true">*</span> : <span className="font-normal text-zinc-500">(optional)</span>}
                    </label>
                    {['choice', 'checkbox', 'dropdown'].includes(q.type) ? <SurveyChoiceAnswer question={q} index={i} value={answers[i]} disabled={saving}
                      onChange={value => setAnswers(previous => previous.map((answer, answerIndex) => answerIndex === i ? value : answer))} /> : <textarea
                      id={`survey-answer-${i}`}
                      disabled={saving}
                      value={answers[i] || ""}
                      onChange={(e) =>
                        setAnswers((prev) =>
                          prev.map((a, j) => (j === i ? e.target.value : a)),
                        )
                      }
                      required={q.required !== false}
                      rows={2}
                      placeholder="Your answer..."
                      className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 px-3.5 py-2.5 text-[13px] text-zinc-800 dark:text-zinc-100 outline-none transition focus:border-brand focus:bg-white dark:focus:bg-zinc-900 focus:ring-2 focus:ring-brand/15"
                    />}
                  </div>
                ))}
                <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-700">
                  {page > 0 ? <button type="button" disabled={saving} onClick={() => setPage(previous => previous - 1)} className="h-11 rounded-xl border border-zinc-300 bg-white px-5 text-sm font-semibold text-zinc-700 shadow-sm disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">Previous</button> : <span />}
                  <button type="submit" disabled={saving || !currentPage} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-6 text-sm font-bold text-white shadow-sm disabled:opacity-60">
                    {lastPage && <Send className="h-4 w-4" />}
                    {saving ? 'Submitting...' : !lastPage ? 'Next' : answered ? 'Update response' : 'Submit response'}
                  </button>
                </div>
              </form>
            </section>
          )}
        </main>
      </div>
    </div>
  );
};

export default AlumniSurveyAnswer;
