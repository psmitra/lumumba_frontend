import { useEffect, useRef, useState } from 'react';
import * as api from '../api/services';

/** GIF panel: trending or search results (the API fetches them from GIPHY), or upload your own GIF. */
export default function GifPicker({ onPick, onUpload }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState(null);
  const [next, setNext] = useState(null); // offset of the next page, null = no more
  const [error, setError] = useState('');
  const loading = useRef(false);

  const load = async (query, offset, signal) => {
    loading.current = true;
    try {
      const r = await api.searchGifs(query, offset);
      if (signal?.aborted) return;
      setList((l) => (offset ? [...(l || []), ...r.items.filter((g) => !(l || []).some((x) => x.giphyId === g.giphyId))] : r.items));
      setNext(r.nextOffset);
      setError('');
    } catch (e) {
      if (signal?.aborted) return;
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
    if (next != null && !loading.current && el.scrollTop + el.clientHeight > el.scrollHeight - 80) load(q.trim(), next);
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
          <button type="button" key={g.giphyId} title={g.title || 'GIF'} onClick={() => onPick(g)}>
            <img src={g.stillUrl || g.url} alt={g.title || 'GIF'} loading="lazy" />
          </button>
        ))}
      </div>
      <div className="gp-foot">
        <button type="button" onClick={onUpload}>
          Upload your own GIF
        </button>
        <small>Powered by GIPHY</small>
      </div>
    </div>
  );
}
