import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import axios from "axios";
import {
  ArrowRight,
  Check,
  Clock3,
  GraduationCap,
  HeartHandshake,
  LockKeyhole,
} from "lucide-react";
import SurveyChoiceAnswer from "../alumni/SurveyChoiceAnswer";
import GraduationCapLoader from "../../components/ui/GraduationCapLoader";
import {
  isSurveyAnswerComplete,
  surveyCompletion,
} from "../../utils/survey-answers";
import {
  journeyChapters,
  estimatedMinutes,
  isConsentQuestion,
  consentAccepted,
  consentDeclined,
  identityAnswers,
} from "../../../../Shared/survey-journey";
import "./PublicSurveyAnswer.css";

const publicApi = axios.create({
  baseURL:
    import.meta.env.VITE_API_URL ||
    (import.meta.env.PROD ? "/api" : "http://localhost:3002/api"),
  withCredentials: false,
  timeout: 30000,
});
const complete = (q, value) =>
  isSurveyAnswerComplete(q, value) &&
  (q.type !== "rating" || !value || /^[1-5]$/.test(String(value)));

function AnswerControl({ question, index, value, onChange, disabled }) {
  if (["choice", "checkbox", "dropdown"].includes(question.type))
    return (
      <div className="journey-choices">
        <SurveyChoiceAnswer
          question={question}
          index={index}
          value={value}
          onChange={onChange}
          disabled={disabled}
        />
      </div>
    );
  if (question.type === "rating")
    return (
      <div>
        <div
          className="journey-rating"
          role="radiogroup"
          aria-labelledby={`survey-question-label-${index}`}
        >
          {[1, 2, 3, 4, 5].map((number) => (
            <label key={number}>
              <input
                type="radio"
                name={`rating-${index}`}
                value={number}
                checked={String(value) === String(number)}
                disabled={disabled}
                onChange={() => onChange(String(number))}
              />
              <span>{number}</span>
            </label>
          ))}
        </div>
        {question.required === false && value && (
          <button
            type="button"
            className="journey-clear"
            disabled={disabled}
            onClick={() => onChange("")}
          >
            Clear rating
          </button>
        )}
      </div>
    );
  const props = {
    id: `survey-answer-${index}`,
    required: question.required !== false,
    value: value || "",
    onChange: (event) => onChange(event.target.value),
    disabled,
    className: "journey-input",
    placeholder: "Your answer",
  };
  return question.type === "paragraph" ? (
    <textarea {...props} rows={4} />
  ) : (
    <input {...props} type="text" />
  );
}

export default function PublicSurveyAnswer() {
  const { hash, search } = useLocation();
  const { id } = useParams();
  const sharedPath = id ? `/surveys/share/${encodeURIComponent(id)}` : "";
  const signInUrl = `${publicApi.defaults.baseURL.replace(/\/$/, "")}${sharedPath}/google?${new URLSearchParams({ origin: window.location.origin })}`;
  const signInFailed = new URLSearchParams(search).get("signin") === "failed";
  const token = new URLSearchParams(hash.slice(1)).get("token") || "";
  const [survey, setSurvey] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [email, setEmail] = useState("");
  const [googleAvailable, setGoogleAvailable] = useState(false);
  const [loadedRequest, setLoadedRequest] = useState(null);
  const [saving, setSaving] = useState(false);
  const [stage, setStage] = useState("welcome");
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const requestKey = `${sharedPath || token}:${revision}`;
  const loading = loadedRequest !== requestKey;
  const pending = useRef(false);
  const heading = useRef(null);
  const questions = survey?.questions || [];
  const consents = questions
    .map((question, index) => ({ question, index }))
    .filter(({ question }) => isConsentQuestion(question));
  const steps = [
    { title: "Before we begin", intro: true, questions: consents },
    ...journeyChapters(questions),
  ];
  const current = steps[page];
  const last = page === steps.length - 1;
  const completion = surveyCompletion(
    questions,
    identityAnswers(questions, answers, email),
  );
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const progress = completion.percent;
  const stepComplete = (step) =>
    (!step.intro || emailValid) &&
    step.questions.every(({ question, index }) =>
      complete(question, answers[index]),
    );

  useEffect(() => {
    const controller = new AbortController();
    const request = sharedPath
      ? publicApi.get(sharedPath, {
          withCredentials: true,
          signal: controller.signal,
        })
      : publicApi.post(
          "/surveys/public/open",
          { token },
          { signal: controller.signal },
        );
    request
      .then((response) => {
        if (controller.signal.aborted) return;
        const data = response.data.data;
        setSurvey(data.survey);
        setAnswers((data.survey.questions || []).map(() => ""));
        setEmail(sharedPath ? data.email || "" : "");
        setGoogleAvailable(!!data.googleAvailable);
        setError("");
        setPage(0);
        setStage(
          data.signInRequired
            ? "signin"
            : data.submitted
              ? "submitted"
              : "welcome",
        );
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setSurvey(null);
        setError(
          err.response?.data?.message ||
            "Unable to load the survey. Check your connection and retry.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadedRequest(requestKey);
      });
    return () => controller.abort();
  }, [token, sharedPath, requestKey]);
  useEffect(() => {
    if (loading || stage === "welcome" || stage === "signin") return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [page, stage, loading]);
  useEffect(() => {
    if (stage !== "form") return;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [stage]);
  const setAnswer = (index, value) => {
    if (isConsentQuestion(questions[index]) && consentDeclined(value)) {
      setStage("declined");
      setAnswers(questions.map(() => ""));
      if (!sharedPath) setEmail("");
      setError("");
      return;
    }
    setAnswers((previous) =>
      previous.map((answer, i) => (i === index ? value : answer)),
    );
  };
  const submit = async (event) => {
    event.preventDefault();
    if (pending.current) return;
    setError("");
    if (
      consents.some(
        ({ question, index }) => !consentAccepted(question, answers[index]),
      )
    ) {
      setPage(0);
      setError("Please confirm your consent to participate.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setPage(0);
      setError("Enter the email address that received this invitation.");
      return;
    }
    if (
      current.questions.some(
        ({ question, index }) => !complete(question, answers[index]),
      )
    ) {
      setError("Please answer all required questions on this page.");
      return;
    }
    if (!last) {
      setPage((previous) => previous + 1);
      return;
    }
    const missing = steps.findIndex((step) =>
      step.questions.some(
        ({ question, index }) => !complete(question, answers[index]),
      ),
    );
    if (missing !== -1) {
      setPage(missing);
      setError("Please answer all required questions.");
      return;
    }
    pending.current = true;
    setSaving(true);
    try {
      const payload = { answers: identityAnswers(questions, answers, email) };
      if (sharedPath)
        await publicApi.post(`${sharedPath}/answers`, payload, {
          withCredentials: true,
        });
      else
        await publicApi.post("/surveys/public/answers", {
          ...payload,
          token,
          email: email.trim(),
        });
      setStage("submitted");
      setAnswers([]);
      setEmail("");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to submit. Your answers are still here; please try again.",
      );
      if (err.response?.status === 400) setPage(0);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return (
    <div
      className={
        stage === "signin" && survey && !loading
          ? "public-journey journey-access-page"
          : "public-journey"
      }
    >
      <header className="journey-header">
        <div className="journey-brand">
          <img src="/clsu_favicon-transparent.png" alt="CLSU seal" />
          <div>
            <strong>AlumniLink</strong>
            <small>Central Luzon State University</small>
          </div>
        </div>
        <span className="journey-header-note">
          <GraduationCap size={20} aria-hidden="true" />
          {sharedPath ? "Shared survey" : "General Survey"}
        </span>
      </header>
      <main className="journey-main">
        {loading ? (
          <GraduationCapLoader label="Loading your survey" fullScreen={false} compact />
        ) : !survey ? (
          <section className="journey-state">
            <LockKeyhole size={42} />
            <h1>Let’s get you to the right place.</h1>
            <p role="alert">{error}</p>
            <p>
              {sharedPath
                ? "Check the shared link or contact the survey administrator."
                : "Use the full personal link from your invitation email. If it has expired, contact the administrator for a new invitation."}
            </p>
            <button
              className="journey-primary"
              onClick={() => setRevision((value) => value + 1)}
            >
              Try again
            </button>
          </section>
        ) : stage === "signin" ? (
          <section
            className="journey-access"
            aria-labelledby="survey-signin-title"
          >
            <div className="journey-access-intro">
              <h1 id="survey-signin-title">{survey.title}</h1>
              {survey.description && <p>{survey.description}</p>}
            </div>
            <div className="journey-access-panel">
              <div className="journey-access-icon">
                <LockKeyhole size={22} aria-hidden="true" />
              </div>
              <div className="journey-access-details">
                <h2>
                  {googleAvailable ? "Sign in to participate" : "Survey access"}
                </h2>
                {googleAvailable ? (
                  <p>
                    Your verified Google email will be recorded with your survey
                    response.
                  </p>
                ) : (
                  <p role="status">
                    Google sign-in is unavailable for this link. Contact the
                    survey administrator.
                  </p>
                )}
              </div>
              {googleAvailable && (
                <>
                  {signInFailed && (
                    <p className="journey-error" role="alert">
                      Google sign-in was not completed. Please try again.
                    </p>
                  )}
                  <a className="journey-primary" href={signInUrl}>
                    Sign in with Google
                    <ArrowRight size={18} aria-hidden="true" />
                  </a>
                </>
              )}
            </div>
          </section>
        ) : stage === "submitted" ? (
          <section
            className="journey-state journey-success"
            aria-labelledby="journey-success-title"
          >
            <p className="journey-eyebrow">YOUR STORY MATTERS</p>
            <h1 id="journey-success-title" ref={heading} tabIndex={-1}>
              Thank you for sharing<span>your journey.</span>
            </h1>
            <p>
              Your response to <strong>{survey.title}</strong> has been
              recorded. Your experiences help CLSU understand life after
              graduation.
            </p>
            <div className="journey-receipt">Response recorded</div>
            <Link className="journey-primary" to="/">
              Explore AlumniLink
            </Link>
            <small>
              You can also close this page. No further action is needed.
            </small>
          </section>
        ) : stage === "declined" ? (
          <section className="journey-state">
            <HeartHandshake size={44} />
            <h1 ref={heading} tabIndex={-1}>
              Your choice is respected.
            </h1>
            <p>
              You chose not to participate. No survey response was submitted,
              and the answers entered on this page have been cleared.
            </p>
            <button
              className="journey-secondary"
              onClick={() => {
                setPage(0);
                setStage("welcome");
              }}
            >
              Back to welcome
            </button>
            <small>You may close this page whenever you’re ready.</small>
          </section>
        ) : stage === "welcome" ? (
          <>
            <section className="journey-welcome">
              <div className="journey-welcome-copy">
                <p className="journey-eyebrow">
                  ONCE A CLSUAN, ALWAYS A CLSUAN
                </p>
                <h1>
                  Your story continues
                  <br />
                  <em>beyond CLSU.</em>
                </h1>
                <p>
                  Where has life taken you since graduation? Share your
                  experiences, celebrate your journey, and help shape what comes
                  next for future CLSU graduates.
                </p>
                <div className="journey-meta">
                  <span>
                    <Clock3 size={18} /> About {estimatedMinutes(questions)}{" "}
                    minutes
                  </span>
                  <span>
                    <LockKeyhole size={18} />{" "}
                    {sharedPath
                      ? "Google account verified"
                      : "No login required"}
                  </span>
                </div>
                <button
                  className="journey-primary"
                  onClick={() => {
                    setStage("form");
                    setPage(0);
                  }}
                >
                  Share my journey <span aria-hidden="true">→</span>
                </button>
                <small>
                  Participation is voluntary. Your experience matters.
                </small>
              </div>
              <div className="journey-campus">
                <img
                  src="/clsu-campus.jpg"
                  alt="A campus monument at Central Luzon State University against a blue sky"
                />
                <div>
                  <p className="journey-eyebrow">ROOTED IN CLSU</p>
                  <h2>
                    Ready for wherever
                    <br />
                    life takes you.
                  </h2>
                  <a
                    href="https://clsu.edu.ph/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Campus photo · CLSU
                  </a>
                </div>
              </div>
            </section>
            <section className="journey-study">
              <p className="journey-eyebrow">THE STUDY YOU’RE PART OF</p>
              <h2>{survey.title}</h2>
              {survey.description && <p>{survey.description}</p>}
            </section>
            <div className="journey-preview">
              <article>
                <GraduationCap />
                <h3>A little about you</h3>
                <p>
                  Take it a few questions at a time, with a clear view of your
                  progress.
                </p>
              </article>
              <article>
                <HeartHandshake />
                <h3>Your experiences matter</h3>
                <p>
                  Every path is different. Share the experiences that reflect
                  yours.
                </p>
              </article>
              <article>
                <LockKeyhole />
                <h3>A connection that lasts</h3>
                <p>
                  {sharedPath
                    ? "Your Google email identifies your response."
                    : "Use your personal invitation to participate without signing in."}
                </p>
              </article>
            </div>
          </>
        ) : (
          <div className="journey-layout">
            <aside className="journey-sidebar">
              <p className="journey-eyebrow">YOUR CLSU JOURNEY</p>
              <h2>
                A few moments.
                <br />A meaningful story.
              </h2>
              <p>{survey.title}</p>
              <ol aria-label="Survey steps">
                {steps.map((step, index) => (
                  <li
                    key={index}
                    className={
                      stepComplete(step)
                        ? "journey-step-done"
                        : index === page
                          ? "journey-step-current"
                          : "journey-step-upcoming"
                    }
                    aria-current={index === page ? "step" : undefined}
                  >
                    <span className="journey-step-marker" aria-hidden="true">
                      {stepComplete(step) ? (
                        <Check size={14} strokeWidth={2.5} />
                      ) : (
                        String(index + 1).padStart(2, "0")
                      )}
                    </span>
                    <div className="journey-step-copy">
                      <strong>{step.title}</strong>
                      <small>
                        {stepComplete(step)
                          ? "Completed"
                          : index === page
                            ? "In progress"
                            : "Up next"}
                      </small>
                    </div>
                  </li>
                ))}
              </ol>
              <small>
                <LockKeyhole size={16} />{" "}
                {sharedPath
                  ? "Your response is linked to your Google email."
                  : "Keep your personal invitation link private."}
              </small>
            </aside>
            <div>
              <div className="journey-progress">
                <div>
                  <span>
                    Step {page + 1} of {steps.length}
                  </span>
                  <strong>{progress}% complete</strong>
                </div>
                <progress
                  aria-label="Required questions completed"
                  max={100}
                  value={progress}
                />
                <p>
                  {completion.answered} of {completion.total} required questions
                  answered
                  {completion.ready && emailValid ? " ? Ready to submit" : ""}
                </p>
              </div>
              <form className="journey-form" key={page} onSubmit={submit}>
                <p className="journey-eyebrow">
                  {current.intro
                    ? "LET’S START HERE"
                    : last
                      ? "ONE LAST CHAPTER"
                      : "YOUR STORY, ONE STEP AT A TIME"}
                </p>
                <h1 ref={heading} tabIndex={-1}>
                  {current.title}
                </h1>
                <p className="journey-description">
                  {current.intro
                    ? sharedPath
                      ? "Review your participation and your verified Google email."
                      : "Review your participation and confirm the email that received this invitation."
                    : last
                      ? "You’re almost there. Thank you for taking the time to share."
                      : "Take your time. Your answers stay here as you move between steps."}
                </p>
                {current.questions.map(({ question, index }) => (
                  <div className="journey-question" key={index}>
                    <label
                      id={`survey-question-label-${index}`}
                      htmlFor={`survey-answer-${index}`}
                    >
                      {isConsentQuestion(question) &&
                      /^mark only one\W*$/i.test(question.text)
                        ? "Your participation and privacy"
                        : question.text}{" "}
                      {question.required !== false ? (
                        <span className="journey-required">*</span>
                      ) : (
                        <small>(optional)</small>
                      )}
                    </label>
                    <AnswerControl
                      question={question}
                      index={index}
                      value={answers[index]}
                      onChange={(value) => setAnswer(index, value)}
                      disabled={saving}
                    />
                  </div>
                ))}
                {current.intro && (
                  <div className="journey-question">
                    <label htmlFor="survey-email">
                      Your email <span className="journey-required">*</span>
                    </label>
                    <input
                      id="survey-email"
                      className="journey-input"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      required
                      readOnly={!!sharedPath}
                      disabled={saving}
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder={
                        sharedPath
                          ? "Verified Google email"
                          : "Email from your invitation"
                      }
                      aria-describedby="journey-email-help"
                    />
                    <p id="journey-email-help" className="journey-help">
                      {sharedPath
                        ? "Your verified Google email and answers will be recorded for this survey."
                        : "Use the email address that received this invitation. Your email and answers will be recorded for this survey."}
                    </p>
                  </div>
                )}
                {error && (
                  <p className="journey-error" role="alert">
                    {error}
                  </p>
                )}
                <div className="journey-form-actions">
                  <button
                    type="button"
                    className="journey-secondary"
                    disabled={saving}
                    onClick={() => {
                      setError("");
                      if (page) setPage((value) => value - 1);
                      else setStage("welcome");
                    }}
                  >
                    {page ? "Previous" : "Back to welcome"}
                  </button>
                  <button
                    className="journey-primary"
                    type="submit"
                    disabled={saving}
                  >
                    {saving
                      ? "Submitting…"
                      : last
                        ? "Submit my story"
                        : "Continue"}{" "}
                    {!saving && <span aria-hidden="true">→</span>}
                  </button>
                </div>
                <p className="journey-help journey-save-note">
                  Keep this tab open until you submit. Answers are not saved
                  after a refresh.
                </p>
              </form>
            </div>
          </div>
        )}
      </main>
      <footer className="journey-footer">
        <span>AlumniLink · Central Luzon State University</span>
        {stage === "signin" ? (
          <Link to="/">AlumniLink home</Link>
        ) : (
          <span>Every journey has a story. Thank you for sharing yours.</span>
        )}
      </footer>
    </div>
  );
}
