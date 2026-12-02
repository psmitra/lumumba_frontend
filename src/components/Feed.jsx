import { useCallback, useEffect, useRef, useState } from 'react';
import PostCard from './PostCard';
import { useAuth } from '../auth';

function Skeleton() {
  return (
    <div className="card post skel">
      <div className="skel-row">
        <i className="skel-c" />
        <div className="skel-l">
          <i />
          <i style={{ width: '40%' }} />
        </div>
      </div>
      <i className="skel-img" />
    </div>
  );
}

/**
 * Infinite scroll feed (Facebook style).
 * loader(cursor) -> { items, next, hasMore }. Remount with a new `key` to reset.
 */
export default function Feed({ loader, prepend = [], filter, empty = 'Nothing here yet.' }) {
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(0);
  const [more, setMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const { goLogin, isGuest } = useAuth();
  const sentinel = useRef(null);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (isGuest) return setError('login'); // posts are only shown to signed-in users
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError(false);
    try {
      const r = await loader(cursor);
      setItems((s) => {
        const seen = new Set(s.map((p) => p.id));
        return [...s, ...r.items.filter((p) => !seen.has(p.id))];
      });
      setCursor(r.next);
      setMore(r.hasMore);
    } catch (e) {
      if (e.status === 410) {
        // the ranked feed cursor expired (30 min): start again from the first page
        setItems([]);
        setCursor(0);
        setMore(true);
      } else setError(e.status === 401 ? 'login' : true);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [loader, cursor, isGuest]);

  // observer is recreated after each page so a still-visible sentinel keeps loading
  useEffect(() => {
    if (!more || loading || error) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && load(), { rootMargin: '700px' });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [more, loading, error, load]);

  const all = [...prepend, ...items.filter((p) => !prepend.some((m) => m.id === p.id))];
  const shown = filter ? all.filter(filter) : all;

  return (
    <div className="feed">
      {shown.map((p) => (
        <PostCard key={p.id} post={p} />
      ))}
      {loading && (
        <>
          <Skeleton />
          {!shown.length && <Skeleton />}
        </>
      )}
      {error && (
        <div className="card center pad-card feed-msg">
          {error === 'login' ? (
            <>
              <p>To see posts, please login.</p>
              <button className="btn btn-yellow" onClick={goLogin}>
                Sign in with Atataabatum
              </button>
            </>
          ) : (
            <>
              <p>Could not load posts.</p>
              <button className="btn btn-blue" onClick={load}>
                Retry
              </button>
            </>
          )}
        </div>
      )}
      {!loading && !error && !more && (
        <p className="center muted pad">{shown.length ? "You're all caught up." : empty}</p>
      )}
      {!loading && !error && more && !shown.length && items.length > 0 && null}
      <div ref={sentinel} style={{ height: 1 }} />
    </div>
  );
}
