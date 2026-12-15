import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarDays,
  GraduationCap,
  Megaphone,
  UsersRound,
} from "lucide-react";
import GraduationCapLoader from "../../components/ui/GraduationCapLoader";
import {
  announcementDate,
  getPublicAnnouncements,
} from "../../utils/publicAnnouncements";
import { announcementUrl } from "../../../../Shared/announcement-url.js";
import AlumniHomeFooter from "./AlumniHomeFooter";
import AlumniPublicNav, { AlumniPublicSearch, AlumniSignIn } from "./AlumniPublicNav";
import "./AlumniHome.css";

const services = [
  {
    label: "Alumni community",
    description: "Reconnect with classmates",
    icon: <UsersRound />,
  },
  {
    label: "Career opportunities",
    description: "Find jobs and referrals",
    icon: <BriefcaseBusiness />,
  },
  {
    label: "Mentorship",
    description: "Guide CLSU students",
    icon: <GraduationCap />,
  },
  {
    label: "Alumni events",
    description: "See gatherings and reunions",
    icon: <CalendarDays />,
  },
];

function AnnouncementMeta({ createdAt }) {
  return (
    <div className="home-announcement-meta">
      <span>Announcement</span>
      {createdAt && (
        <time dateTime={createdAt}>
          {announcementDate.format(new Date(createdAt))}
        </time>
      )}
    </div>
  );
}

export default function AlumniHome() {
  const heading = useRef(null);
  const newsSection = useRef(null);
  const [announcements, setAnnouncements] = useState(null);
  const [announcementsUnavailable, setAnnouncementsUnavailable] =
    useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const visibleAnnouncements = announcements?.filter(({ title, body }) =>
    `${title} ${body || ""}`.toLocaleLowerCase().includes(normalizedQuery),
  );

  useEffect(() => {
    const controller = new AbortController();
    getPublicAnnouncements(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setAnnouncements(items);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAnnouncementsUnavailable(true);
      });
    return () => controller.abort();
  }, []);

  useLayoutEffect(() => {
    if (["#news", "#services"].includes(window.location.hash)) {
      document
        .getElementById(window.location.hash.slice(1))
        ?.scrollIntoView({ behavior: "instant" });
      return;
    }
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="alumni-home" id="home">
      <header className="home-header">
        <div className="home-utility">
          <div className="home-width home-row">
            <span>Central Luzon State University</span>
            <a href="https://alumni.clsu.edu.ph/">
              Alumni website <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
        <div className="home-width home-masthead">
          <Link to="/" className="home-brand" aria-label="CLSU AlumniLink home">
            <img
              src="/clsu_favicon-transparent.png"
              alt=""
              width="52"
              height="52"
            />
            <span>
              CLSU <b>AlumniLink</b>
            </span>
          </Link>
          <AlumniSignIn />
        </div>
      </header>

      <main>
        <section className="home-navigation" aria-label="AlumniLink navigation">
          <div className="home-width home-navigation-bar">
            <AlumniPublicNav onHome />
            <AlumniPublicSearch
              label="Search announcements"
              query={searchQuery}
              onQueryChange={setSearchQuery}
              onSearch={() => {
                if (window.location.hash === "#news") {
                  newsSection.current?.scrollIntoView();
                } else {
                  window.location.hash = "news";
                }
              }}
            />
          </div>
        </section>

        <section className="home-hero" aria-labelledby="home-title">
          <img
            className="home-hero-photo"
            src="/clsu-graduation.jpg"
            alt="CLSU graduates in caps and gowns standing along the tree-lined campus walkway"
            fetchPriority="high"
          />
          <div className="home-width home-hero-inner">
            <div className="home-hero-copy">
              <h1 id="home-title" ref={heading} tabIndex={-1}>
                Welcome home, <em>CLSU alumni.</em>
              </h1>
              <p>
                Reconnect with classmates, find your next opportunity, and share
                what you’ve learned with the next generation of CLSU graduates.
              </p>
              <a className="home-cta" href="#services">
                Explore alumni services <ArrowRight size={18} />
              </a>
            </div>
          </div>
        </section>

        <section
          className="home-service-panel"
          id="services"
          tabIndex={-1}
          aria-label="Alumni services"
        >
          <ul className="home-width home-service-list">
            {services.map(({ label, description, icon }) => (
              <li key={label}>
                <span className="home-service-icon" aria-hidden="true">
                  {icon}
                </span>
                <div className="home-service-copy">
                  <strong>{label}</strong>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section
          className="home-width home-news"
          id="news"
          ref={newsSection}
          aria-labelledby="home-news-title"
        >
          <div className="home-row home-news-header">
            <h2 id="home-news-title">Alumni news</h2>
          </div>
          {announcements === null && !announcementsUnavailable && (
            <GraduationCapLoader label="Loading Alumni News" fullScreen={false} compact />
          )}
          {announcementsUnavailable && (
            <p className="home-announcements-status">
              Announcements are temporarily unavailable.
            </p>
          )}
          {visibleAnnouncements?.length === 0 && (
            <div className="home-announcements-empty" role="status">
              <span aria-hidden="true">
                <Megaphone size={23} strokeWidth={1.7} />
              </span>
              <p>
                {normalizedQuery
                  ? "No announcements match your search."
                  : "No announcements yet."}
              </p>
            </div>
          )}
          {visibleAnnouncements?.length > 0 && (
            <div className="home-announcements">
              {visibleAnnouncements.map((announcement) => (
                <article className="home-announcement" key={announcement._id}>
                  <div className="home-announcement-cover">
                    {announcementUrl(announcement.coverUrl) ? (
                      <img
                        src={announcement.coverUrl}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <Megaphone
                        size={34}
                        strokeWidth={1.4}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="home-announcement-content">
                    <AnnouncementMeta createdAt={announcement.createdAt} />
                    <h3>{announcement.title}</h3>
                    {announcement.body && <p>{announcement.body}</p>}
                    <a
                      className="home-announcement-read"
                      href={`/announcements/${encodeURIComponent(announcement._id)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>
                        Read announcement
                        <span className="sr-only"> (opens in a new tab)</span>
                      </span>
                      <ArrowUpRight size={17} aria-hidden="true" />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <AlumniHomeFooter />
    </div>
  );
}
