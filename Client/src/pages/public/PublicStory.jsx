import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import GraduationCapLoader from "../../components/ui/GraduationCapLoader";
import { announcementDate } from "../../utils/publicAnnouncements";
import { getPublicStory, storyPhoto } from "../../utils/publicStories";
import PublicArticleLayout from "./PublicArticleLayout";

export default function PublicStory() {
  const { id } = useParams();
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    getPublicStory(id, controller.signal).then((story) => {
      if (!controller.signal.aborted) setResult({ id, story });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ id, unavailable: error.response?.status !== 404 });
    });
    return () => controller.abort();
  }, [id]);

  const current = result?.id === id ? result : null;
  const story = current?.story;
  const [cover, ...gallery] = story?.images ?? [];
  const paragraphs = story?.body?.trim().split(/\r?\n(?:[^\S\r\n]*\r?\n)+/) ?? [];

  useEffect(() => {
    if (!story) return;
    const previousTitle = document.title;
    document.title = `${story.title} | CLSU AlumniLink`;
    return () => { document.title = previousTitle; };
  }, [story]);

  return (
    <PublicArticleLayout backHref="/success-stories" backLabel="Back to Success Stories">
      {story ? (
        <article className="home-article">
          <h1>{story.title}</h1>
          {story.createdAt && <time dateTime={story.createdAt}>{announcementDate.format(new Date(story.createdAt))}</time>}
          <p className="home-article-courtesy">{story.author.name}</p>
          <div className="home-article-body">
            {cover && <figure><img {...storyPhoto(story, cover)} /></figure>}
            {paragraphs.filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
          </div>
          {gallery.length > 0 && (
            <div className="home-article-gallery">
              {gallery.map(image => <img key={image.id} {...storyPhoto(story, image)} loading="lazy" />)}
            </div>
          )}
        </article>
      ) : !current ? (
        <GraduationCapLoader label="Loading story" fullScreen={false} compact />
      ) : (
        <h1 className="home-article-status" role="status">
          {current.unavailable ? "Stories are temporarily unavailable." : "Story not found."}
        </h1>
      )}
    </PublicArticleLayout>
  );
}
