import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { CalendarDays, ChevronDown } from "lucide-react";
import GraduationCapLoader from "../../components/ui/GraduationCapLoader";
import { descriptionText } from "../../components/career/description";
import EventDescription from "../../components/events/EventDescription";
import { activityLabel, calendarDate, dateLabel, eventDateTime, eventTime } from "../../utils/eventCalendar";
import api from "../../utils/axios";
import AlumniPublicNav, { AlumniPublicSearch } from "./AlumniPublicNav";
import PublicArticleLayout from "./PublicArticleLayout";
import "./PublicEvents.css";

function EventCard({ event }) {
  const day = calendarDate(event.startAt);
  const endsOnStartDate = event.endAt && calendarDate(event.endAt).getTime() === day.getTime();

  return (
    <article className="home-announcement public-event-card">
      <div className="public-event-date" aria-hidden="true">
        <span>{dateLabel(day, { month: "short" })}</span>
        <strong>{day.getUTCDate()}</strong>
      </div>
      <div className="home-announcement-content">
        <div className="home-announcement-meta">
          <span>{activityLabel(event)}</span>
          {event.deliveryMode && (event.deliveryMode === "online" ? "Online" : "On-site")}
        </div>
        <h3>{event.title}</h3>
        {event.organizer && <div className="public-event-organizer">{event.organizer}</div>}
        <div className="public-event-schedule">
          <CalendarDays size={16} aria-hidden="true" />
          <div>
            <time dateTime={event.startAt}>{eventDateTime(event.startAt)}</time>
            {event.endAt && <> – <time dateTime={event.endAt}>{endsOnStartDate ? eventTime(event.endAt) : eventDateTime(event.endAt)}</time></>} PHT
          </div>
        </div>
        {event.preview && (
          <>
            <p className="public-event-preview">{event.preview}</p>
            <details className="public-event-details">
              <summary className="home-announcement-read">
                <span className="public-event-show">View details</span>
                <span className="public-event-hide">Hide details</span>
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <EventDescription event={event} />
            </details>
          </>
        )}
      </div>
    </article>
  );
}

export default function PublicEvents() {
  const [events, setEvents] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const resultsRef = useRef(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Events | CLSU AlumniLink";
    return () => { document.title = previousTitle; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(api.getUri({ url: "/events/public" }), { signal: controller.signal, timeout: api.defaults.timeout })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(data?.data)) throw new Error("Invalid public events response");
        setEvents(data.data.filter(({ startAt }) => startAt && Number.isFinite(Date.parse(startAt))).map((event) => ({
          ...event,
          preview: descriptionText(event.description, event.descriptionFormat).trim(),
        })));
      })
      .catch(() => {
        if (!controller.signal.aborted) setUnavailable(true);
      });
    return () => controller.abort();
  }, [attempt]);

  const months = new Map();
  const search = query.trim().toLocaleLowerCase();
  for (const event of events ?? []) {
    const text = [event.title, event.organizer, event.preview, activityLabel(event)].join(" ").toLocaleLowerCase();
    if (!text.includes(search)) continue;
    const month = dateLabel(calendarDate(event.startAt), { year: "numeric", month: "long" });
    if (!months.has(month)) months.set(month, []);
    months.get(month).push(event);
  }

  return (
    <PublicArticleLayout navigation={<AlumniPublicNav />}>
      <section aria-labelledby="public-events-title">
        <header className="home-news-header">
          <h1 id="public-events-title">Events &amp; activities</h1>
          <div className="public-events-toolbar">
            <AlumniPublicSearch label="Search events" query={query} onQueryChange={setQuery} onSearch={() => {
              resultsRef.current?.focus();
            }} />
          </div>
        </header>
        <div ref={resultsRef} className="public-events-list" tabIndex={-1}>
          {unavailable ? (
            <div className="home-announcements-empty" role="alert">
              <p>Unable to load events right now.</p>
              <button className="home-cta" type="button" onClick={() => {
                setUnavailable(false);
                setAttempt((value) => value + 1);
              }}>Retry</button>
            </div>
          ) : events === null ? (
            <GraduationCapLoader label="Loading events" fullScreen={false} compact />
          ) : months.size === 0 ? (
            <p className="home-announcements-empty" role="status">{search ? "No events match your search." : "No events have been published yet."}</p>
          ) : (
            Array.from(months, ([month, entries]) => (
              <section key={month} className="public-events-month" aria-label={month}>
                <h2>{month}</h2>
                <div className="public-events-entries">
                  {entries.map((event) => <EventCard key={event._id} event={event} />)}
                </div>
              </section>
            ))
          )}
        </div>
      </section>
    </PublicArticleLayout>
  );
}
