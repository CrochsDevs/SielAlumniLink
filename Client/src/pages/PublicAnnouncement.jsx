import { useEffect, useLayoutEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { announcementUrl } from "../../../Shared/announcement-url.js";
import { setWorkspaceThemeEnabled } from "../lib/theme";
import { announcementDate, getPublicAnnouncements } from "../utils/publicAnnouncements";
import "./AlumniHome.css";

export default function PublicAnnouncement() {
  const { id } = useParams();
  const [result, setResult] = useState(null);

  useLayoutEffect(() => {
    setWorkspaceThemeEnabled(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getPublicAnnouncements(controller.signal).then((items) => {
      if (!controller.signal.aborted) {
        setResult({ id, announcement: items.find((item) => String(item._id) === id) });
      }
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ id, unavailable: true });
    });
    return () => controller.abort();
  }, [id]);

  const current = result?.id === id ? result : null;
  const announcement = current?.announcement;
  const paragraphs = announcement?.body?.trim().split(/\r?\n(?:[^\S\r\n]*\r?\n)+/) ?? [];

  useEffect(() => {
    if (!announcement) return;
    const previousTitle = document.title;
    document.title = `${announcement.title} | CLSU AlumniLink`;
    return () => { document.title = previousTitle; };
  }, [announcement]);

  return (
    <div className="alumni-home home-article-page">
      <header className="home-header">
        <div className="home-utility">
          <div className="home-width home-row">
            <span>Central Luzon State University</span>
            <a href="https://alumni.clsu.edu.ph/">Alumni website <ArrowUpRight size={14} aria-hidden="true" /></a>
          </div>
        </div>
        <div className="home-width home-masthead">
          <a href="/" className="home-brand" aria-label="CLSU AlumniLink home">
            <img src="/clsu_favicon-transparent.png" alt="" width="52" height="52" />
            <span>CLSU <b>AlumniLink</b></span>
          </a>
        </div>
      </header>

      <main className="home-article-shell">
        <a className="home-article-back" href="/#news"><ArrowLeft size={17} aria-hidden="true" /> Back to News &amp; Stories</a>
        {announcement ? (
          <article className="home-article">
            <h1>{announcement.title}</h1>
            {announcement.createdAt && <time dateTime={announcement.createdAt}>{announcementDate.format(new Date(announcement.createdAt))}</time>}
            {announcement.courtesy && <p className="home-article-courtesy">{announcement.courtesy}</p>}
            <div className="home-article-body">
              {announcementUrl(announcement.coverUrl) && (
                <figure><img src={announcement.coverUrl} alt="" referrerPolicy="no-referrer" /></figure>
              )}
              {paragraphs.filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
            </div>
            {announcementUrl(announcement.linkUrl) && (
              <a className="home-announcement-link" href={announcement.linkUrl} target="_blank" rel="noreferrer">Related link <ArrowUpRight size={15} aria-hidden="true" /></a>
            )}
          </article>
        ) : (
          <h1 className="home-article-status" role="status">
            {!current ? "Loading announcement…" : current.unavailable ? "Announcements are temporarily unavailable." : "Announcement not found."}
          </h1>
        )}
      </main>
    </div>
  );
}
