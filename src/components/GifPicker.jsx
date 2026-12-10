import { useEffect, useRef, useState } from 'react';
import * as api from '../api/services';

// Optional GIF library straight from KLIPY (Tenor compatible API). Without a key the API's own GIF search (GIPHY) is used.
export const KLIPY_KEY = import.meta.env.VITE_KLIPY_KEY || '';

const loadKlipy = async (q, pos, signal) => {
  const p = new URLSearchParams({ key: KLIPY_KEY, limit: '24', contentfilter: 'high', media_filter: 'tinygif,nanogif' });
  if (q) p.set('q', q);
  if (pos) p.set('pos', pos);
  const r = await fetch(`https://api.klipy.com/v2/${q ? 'search' : 'featured'}?${p}`, { signal });
  if (!r.ok) throw Object.assign(new Error(r.status === 429 ? 'GIF limit reached. Try again later.' : 'Could not load GIFs.'), { status: r.status });
  const j = await r.json();
  const items = (j.results || [])
    .filter((g) => g.media_formats?.tinygif?.url)
    .map((g) => ({
      key: g.id,
      source: 'klipy',
      title: g.content_description || g.title || 'GIF',
      stillUrl: g.media_formats.nanogif?.url || g.media_formats.tinygif.url,
      url: g.media_formats.tinygif.url,
    }));
  return { items, next: j.next || null };
};

const loadApi = async (q, offset) => {
  const r = await api.searchGifs(q, offset || 0);
  return { items: r.items.map((g) => ({ ...g, key: g.giphyId })), next: r.nextOffset };
};

/** GIF panel: trending or search results. onPick gets the GIF (source `klipy` or `giphy`). */
export default function GifPicker({ onPick }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState(null);
  const [next, setNext] = useState(null); // where the next page starts, null = no more
  const [error, setError] = useState('');
  const loading = useRef(false);

  const load = async (query, from, signal) => {
    loading.current = true;
    try {
      const r = KLIPY_KEY ? await loadKlipy(query, from, signal) : await loadApi(query, from);
      if (signal?.aborted) return;
      setList((l) => (from ? [...(l || []), ...r.items.filter((g) => !(l || []).some((x) => x.key === g.key))] : r.items));
      setNext(r.next);
      setError('');
    } catch (e) {
      if (signal?.aborted || e.name === 'AbortError') return;
      setList((l) => l || []);
      setError(e.status === 503 ? 'GIF search is not available right now.' : e.message || 'Could not load GIFs.');
    } finally {
      loading.current = false;
    }
  };

  useEffect(() => {
    const stop = new AbortController();
    setList(null);
    const t = setTimeout(() => load(q.trim(), 0, stop.signal), q ? 400 : 0); // wait until the typing stops
    return () => {
      clearTimeout(t);
      stop.abort();
    };
  }, [q]);

  const onScroll = (e) => {
    const el = e.currentTarget;
    if (next && !loading.current && el.scrollTop + el.clientHeight > el.scrollHeight - 80) load(q.trim(), next);
  };

  return (
    <div className="gp">
      <input
        autoFocus
        value={q}
        maxLength={50}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} // Enter must not send the comment
        placeholder="Search GIFs"
        aria-label="Search GIFs"
      />
      <div className="gp-grid" onScroll={onScroll}>
        {!list && <span className="muted small">Loading GIFs...</span>}
        {error && <span className="muted small">{error}</span>}
        {list && !error && !list.length && <span className="muted small">No GIFs found.</span>}
        {list?.map((g) => (
          <button type="button" key={g.key} title={g.title || 'GIF'} onClick={() => onPick(g)}>
            <img src={g.stillUrl || g.url} alt={g.title || 'GIF'} loading="lazy" />
          </button>
        ))}
      </div>
      <div className="gp-foot">
        <small>Powered by {KLIPY_KEY ? 'KLIPY' : 'GIPHY'}</small>
      </div>
    </div>
  );
}
