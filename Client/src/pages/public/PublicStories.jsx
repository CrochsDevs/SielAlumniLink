import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BookOpen, Pause, Play } from "lucide-react";
import GraduationCapLoader from "../../components/ui/GraduationCapLoader";
import { getPublicStories, storyPhoto } from "../../utils/publicStories";
import AlumniPublicNav, { AlumniPublicSearch } from "./AlumniPublicNav";
import PublicArticleLayout from "./PublicArticleLayout";
import "./PublicStories.css";

const mosaicColumns = [2, 3, 1, 1, 1, 1, 3, 2];
const campusPhotos = [
  "/story-gallery/library.jpg",
  "/story-gallery/tennis-court.jpg",
  "/clsu-homecoming.jpg",
  "/story-gallery/food-park.jpg",
  "/story-gallery/dorms2.jpg",
  "/story-gallery/clsu-church.jpg",
  "/clsu-graduation.jpg",
  "/story-gallery/sunflower-farm.jpg",
  "/story-gallery/bike-lanes.jpg",
  "/story-gallery/leisure.jpg",
  "/clsu-campus.jpg",
  "/clsu-gintong-butil.jpg",
  "/story-gallery/hostel.jpg",
  "/story-gallery/recreational.jpg",
];

function StoryCard({ story }) {
  const [cover] = story.images;
  const coverPhoto = cover ? storyPhoto(story, cover) : { src: "/clsu-campus.jpg", alt: "" };

  return (
    <article className="home-announcement home-story-card">
      <div className="home-announcement-cover">
        <img {...coverPhoto} loading="lazy" />
      </div>
      <div className="home-announcement-content home-story-content">
        <div className="home-story-author">{story.author.name}</div>
        <h2>{story.title}</h2>
        <p className="home-story-preview">{story.body}</p>
        <a className="home-announcement-read" href={`/stories/${encodeURIComponent(story._id)}`} target="_blank" rel="noopener noreferrer">
          <span>Read story<span className="sr-only">: {story.title} (opens in a new tab)</span></span>
          <ArrowUpRight size={17} aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}

function StoryListing({ query, resultsRef }) {
  const [stories, setStories] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [motionPaused, setMotionPaused] = useState(false);
  const featureRef = useRef(null);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleStories = stories?.filter(({ title, body, author }) =>
    `${title} ${author.name} ${body || ""}`.toLocaleLowerCase().includes(normalizedQuery),
  );

  useEffect(() => {
    const feature = featureRef.current;
    if (!feature || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      feature.classList.add("home-story-feature-revealed");
      observer.disconnect();
    }, { rootMargin: "0px 0px 24px 0px" });

    observer.observe(feature);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getPublicStories(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setStories(items);
      })
      .catch(() => {
        if (!controller.signal.aborted) setUnavailable(true);
      });
    return () => controller.abort();
  }, []);

  const photos = (stories || []).flatMap(story => story.images.map(image => storyPhoto(story, image)));
  const columns = mosaicColumns.map((count, index) => {
    const offset = mosaicColumns.slice(0, index).reduce((total, size) => total + size, 0);
    return Array.from({ length: count }, (_, row) => ({
      index: offset + row,
      ...photos[offset + row],
    }));
  });

  return (
    <>
      <div className="home-story-feature" ref={featureRef} data-motion-paused={motionPaused}>
        <button
          className="home-story-motion"
          type="button"
          onClick={() => setMotionPaused(paused => !paused)}
          aria-label={motionPaused ? "Play photo animation" : "Pause photo animation"}
        >
          {motionPaused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
        </button>
        <div className="home-story-mosaic">
          {columns.map((tiles, column) => (
            <div className="home-story-column" key={column} style={{ "--story-column": column }}>
              {tiles.map(({ index, src, alt }) => (
                <img key={index} src={src || campusPhotos[index]} alt={alt || ""} loading="lazy" />
              ))}
            </div>
          ))}
        </div>
        <header className="home-story-heading">
          <h1>Alumni success stories <span>From the CLSU community</span></h1>
        </header>
      </div>
      <section ref={resultsRef} tabIndex={-1} aria-label="Success story results">
        {visibleStories?.length > 0 ? (
          <div className="home-story-list">
            {visibleStories.map(story => <StoryCard key={story._id} story={story} />)}
          </div>
        ) : !stories && !unavailable ? (
          <GraduationCapLoader label="Loading alumni stories" fullScreen={false} compact />
        ) : (
          <div className="home-story-status" role="status">
            <span className="home-story-status-icon" aria-hidden="true">
              <BookOpen size={24} strokeWidth={1.7} />
            </span>
            <div>
              <p className="home-story-status-title">
                {unavailable ? "Stories are temporarily unavailable"
                  : normalizedQuery ? "No stories match your search"
                    : "No stories yet"}
              </p>
              {stories && !normalizedQuery && <p>Alumni stories will appear here when authors share them publicly.</p>}
            </div>
          </div>
        )}
      </section>
    </>
  );
}

export default function PublicStories() {
  const [query, setQuery] = useState("");
  const resultsRef = useRef(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Success Stories | CLSU AlumniLink";
    return () => { document.title = previousTitle; };
  }, []);

  return (
    <PublicArticleLayout navigation={(
      <>
        <AlumniPublicNav />
        <AlumniPublicSearch
          label="Search success stories"
          query={query}
          onQueryChange={setQuery}
          onSearch={() => {
            resultsRef.current?.focus({ preventScroll: true });
            resultsRef.current?.scrollIntoView({ block: "start" });
          }}
        />
      </>
    )}>
      <StoryListing query={query} resultsRef={resultsRef} />
    </PublicArticleLayout>
  );
}
