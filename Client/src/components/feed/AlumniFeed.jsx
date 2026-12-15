import ContentSkeleton from "../ui/Skeleton";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Newspaper, Sparkles } from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { getSocket } from "../../realtime/socket";
import api from "../../utils/axios";
import FeedComposer from "./FeedComposer";
import FeedPost from "./FeedPost";

export default function AlumniFeed({
  onlyType,
  showComposer = true,
  moderationEnabled = false,
  searchQuery = "",
  refreshKey = 0,
  authorId,
}) {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const postId = authorId ? null : params.get("post");
  const collection = authorId ? "all" : params.get("collection") || "all";
  const filter = onlyType || "all";
  const isModerator = moderationEnabled && user?.role === "admin";
  const [moderationFilter, setModerationFilter] = useState("published");
  const [participation, setParticipation] = useState({
    restricted: false,
    reason: "",
  });
  const [posts, setPosts] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const generation = useRef(0);
  const pageCount = useRef(1);
  const morePending = useRef(null);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    try {
      const loadPosts = async () => {
      let nextPosts = [],
        nextCursor = null;
      if (postId) {
        const res = await api.get(`/feed/${postId}`);
        nextPosts = [res.data.data];
      } else {
        for (let page = 0; page < pageCount.current; page++) {
          const res = await api.get("/feed", {
            params: {
              type: filter,
              collection, author: authorId,
              q: searchQuery || undefined,
              before: nextCursor || undefined,
              moderation: isModerator ? moderationFilter : undefined,
            },
          });
          nextPosts.push(...res.data.data.posts);
          nextCursor = res.data.data.nextCursor;
          if (!nextCursor) break;
        }
      }
        return { nextPosts, nextCursor };
      };
      const [status, { nextPosts, nextCursor }] = await Promise.all([
        api.get('/feed/status'),
        loadPosts(),
      ]);
      if (request !== generation.current) return;
      setParticipation(status.data.data);
      setPosts(nextPosts);
      setCursor(nextCursor);
      setError("");
      setRevision((prev) => prev + 1);
    } catch (err) {
      if (request !== generation.current) return;
      if ([403, 404].includes(err.response?.status)) setPosts([]);
      setError(
        err.response?.data?.message ||
          "Unable to load the feed. Please try again.",
      );
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [filter, postId, isModerator, moderationFilter, searchQuery, collection, authorId]);
  useEffect(() => {
    pageCount.current = 1;
    // A new filter or account needs a fresh feed; sockets reuse this loader.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setPosts([]);
    setCursor(null);
    setError("");
    setLoadingMore(false);
    morePending.current = null;
    refresh();
    const socket = getSocket();
    let timer;
    const onChanged = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 150);
    };
    socket.on("feed:changed", onChanged);
    socket.on("connect", onChanged);
    const onFocus = () => {
      if (!document.hidden) onChanged();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      // This is a request sequence counter, not a DOM ref. Invalidate in-flight loads.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++generation.current;
      clearTimeout(timer);
      socket.off("feed:changed", onChanged);
      socket.off("connect", onChanged);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh, user?.authId, user?._id, refreshKey]);
  const more = async () => {
    if (!cursor || morePending.current) return;
    const ticket = Symbol("feed page");
    morePending.current = ticket;
    setLoadingMore(true);
    const request = generation.current;
    try {
      const res = await api.get("/feed", {
        params: {
          type: filter,
              collection, author: authorId,
          q: searchQuery || undefined,
          before: cursor,
          moderation: isModerator ? moderationFilter : undefined,
        },
      });
      if (request !== generation.current) return;
      setPosts((prev) => [
        ...prev,
        ...res.data.data.posts.filter(
          (p) => !prev.some((item) => item._id === p._id),
        ),
      ]);
      setCursor(res.data.data.nextCursor);
      pageCount.current += 1;
      setError("");
    } catch {
      if (request === generation.current)
        setError("Unable to load more posts. Please try again.");
    } finally {
      if (morePending.current === ticket) {
        setLoadingMore(false);
        morePending.current = null;
      }
    }
  };
  const replace = (updated) => {
    setPosts((prev) =>
      prev.map((p) =>
        p._id === updated._id
          ? updated
          : p.originalPost?._id === updated._id
            ? { ...p, originalPost: updated }
            : p,
      ),
    );
  };
  const published = () => {
    if (postId) {
      const next = new URLSearchParams(params);
      next.delete("post");
      setParams(next);
    }
    refresh();
  };
  const postCards = posts.map((post) => (
    <FeedPost
      key={post._id}
      post={post}
      user={user}
      restricted={participation.restricted}
      revision={revision}
      onChanged={refresh}
      onReplace={replace}
    />
  ));
  return (
    <div className="space-y-3">
      {!authorId && <nav aria-label="Your post collections" className="flex flex-wrap gap-2">{[['all', 'Feed'], ['saved', 'Saved posts'], ['hidden', 'Not interested posts']].map(([key, label]) => <button key={key} type="button" aria-pressed={collection === key} onClick={() => { const next = new URLSearchParams(params); next.delete('post'); if (key === 'all') next.delete('collection'); else next.set('collection', key); setParams(next); }} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${collection === key ? 'border-brand bg-brand text-white' : 'border-zinc-200 text-brand dark:border-zinc-700'}`}>{label}</button>)}</nav>}
      {collection === 'hidden' && <p className="text-sm text-zinc-500">These posts are hidden from your feed. Choose Remove preference in a post's menu to restore it.</p>}
      {participation.restricted && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
        >
          <p className="font-semibold">
            Your feed participation is restricted.
          </p>
          <p className="mt-1">
            You can still read available posts. {participation.reason}
          </p>
        </div>
      )}
      {showComposer && !authorId && collection === "all" &&
        !participation.restricted &&
        ["alumni", "admin"].includes(user?.role) && (
          <FeedComposer
            user={user}
            defaultType={onlyType || "update"}
            fixedType={onlyType}
            onPublished={published}
          />
        )}
      {isModerator && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-900">
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Manage feed
          </span>
          <select
            aria-label="Moderation filter"
            value={moderationFilter}
            onChange={(event) => {
              setModerationFilter(event.target.value);
              if (postId) setParams({});
            }}
            className="max-w-full rounded-lg border border-zinc-300 bg-transparent p-2 text-sm dark:border-zinc-600 dark:text-zinc-100 dark:[&>option]:bg-zinc-900"
          >
            <option value="published">Published posts</option>
            <option value="blocked">Blocked posts</option>
            <option value="all">All posts</option>
          </select>
        </div>
      )}
      {postId && (
        <button
          onClick={() => {
            const next = new URLSearchParams(params);
            next.delete("post");
            setParams(next);
          }}
          className="text-sm font-bold text-brand hover:underline"
        >
          ← Back to feed
        </button>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-white p-4 text-sm text-red-600 dark:bg-zinc-900 dark:text-red-400"
        >
          {error}{" "}
          <button
            type="button"
            onClick={refresh}
            className="ml-2 font-bold underline"
          >
            Retry
          </button>
        </div>
      )}
      {loading ? (
        <ContentSkeleton variant="feed" count={3} label="Loading feed…" />
      ) : (
        <>
          {!posts.length && !error && (
            <div
              role="status"
              className="flex flex-col items-center gap-4 rounded-2xl border border-zinc-200 bg-white px-6 py-10 text-center dark:border-zinc-700 dark:bg-zinc-900"
            >
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 text-brand dark:bg-zinc-800 dark:text-brand">
                {onlyType === "story" ? (
                  <Sparkles
                    className="h-9 w-9"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                ) : (
                  <Newspaper
                    className="h-9 w-9"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                )}
              </span>
              <div className="max-w-sm">
                <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {searchQuery
                    ? "No posts match your search"
                    : isModerator && moderationFilter === "blocked"
                      ? "No blocked posts"
                      : onlyType === "story"
                        ? "No success stories yet"
                        : onlyType === "hiring"
                          ? "No hiring posts yet"
                          : onlyType === "referral"
                            ? "No referral posts yet"
                            : onlyType === "event"
                              ? "No event posts yet"
                              : "No posts yet"}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {searchQuery
                    ? "Try a different keyword or clear your search."
                    : authorId
                      ? "Posts shared on this profile will appear here."
                      : onlyType === "story"
                        ? user?.role === "student"
                          ? "Alumni career journeys, achievements, and advice will appear here."
                          : "Share your journey to inspire others."
                        : "Alumni can share an update, opportunity, event, or success story."}
                </p>
              </div>
            </div>
          )}
          {authorId && postCards.length > 0 ? (
            <div className="grid min-w-0 items-start gap-3 md:grid-cols-2">{postCards}</div>
          ) : postCards}
          {cursor && (
            <button
              type="button"
              disabled={loadingMore}
              onClick={more}
              className="w-full rounded-xl border border-brand p-3 text-sm font-bold text-brand disabled:opacity-50"
            >
              {loadingMore ? "Loading…" : "Load more posts"}
            </button>
          )}
        </>
      )}
    </div>
  );
}
