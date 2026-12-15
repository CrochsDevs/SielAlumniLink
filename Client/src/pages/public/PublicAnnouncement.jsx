import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { announcementUrl } from "../../../../Shared/announcement-url.js";
import GraduationCapLoader from "../../components/ui/GraduationCapLoader";
import { announcementDate, getPublicAnnouncements } from "../../utils/publicAnnouncements";
import PublicArticleLayout from "./PublicArticleLayout";

export default function PublicAnnouncement() {
  const { id } = useParams();
  const [result, setResult] = useState(null);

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
    <PublicArticleLayout backHref="/#news" backLabel="Back to Alumni news">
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
      ) : !current ? (
        <GraduationCapLoader label="Loading announcement" fullScreen={false} compact />
      ) : (
        <h1 className="home-article-status" role="status">
          {current.unavailable ? "Announcements are temporarily unavailable." : "Announcement not found."}
        </h1>
      )}
    </PublicArticleLayout>
  );
}
