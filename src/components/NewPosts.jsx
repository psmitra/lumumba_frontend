import { useEffect, useRef, useState } from 'react';
import * as api from '../api/services';

const EVERY = 30000;

/**
 * Facebook style "new posts" button. Every 30 seconds it looks at the latest posts; when something was
 * published after the feed was opened, the button appears. onShow(posts) reloads the feed with them on top.
 */
export default function NewPosts({ type, meId, onShow }) {
  const [fresh, setFresh] = useState([]);
  const base = useRef(null); // { ids, newest } taken when the feed was opened

  useEffect(() => {
    let dead = false;
    const check = async () => {
      if (document.hidden) return;
      try {
        const { items } = await api.loadFeed('latest', { limit: 20 });
        if (dead) return;
        if (!base.current) {
          base.current = { ids: new Set(items.map((p) => p.id)), newest: Math.max(0, ...items.map((p) => p.createdAt)) };
          return;
        }
        const { ids, newest } = base.current;
        setFresh(items.filter((p) => !ids.has(p.id) && p.createdAt > newest && p.creator.id !== meId && (type === 'all' || p.type === type)));
      } catch {
        /* try again on the next tick */
      }
    };
    check();
    const t = setInterval(check, EVERY);
    document.addEventListener('visibilitychange', check);
    return () => {
      dead = true;
      clearInterval(t);
      document.removeEventListener('visibilitychange', check);
    };
  }, [type, meId]);

  if (!fresh.length) return null;
  return (
    <div className="np">
      <button
        onClick={() => {
          window.scrollTo({ top: 0 });
          onShow(fresh);
        }}
      >
        ↑ {fresh.length === 1 ? '1 new post' : `${fresh.length} new posts`}
      </button>
    </div>
  );
}
