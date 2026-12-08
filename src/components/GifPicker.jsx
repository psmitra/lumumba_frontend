import { useEffect, useState } from 'react';

// GIF library: GIPHY (Google closed the Tenor API in 2026). Without a key only "upload your own GIF" is offered.
export const GIPHY_KEY = import.meta.env.VITE_GIPHY_KEY || '';

const load = async (q, signal) => {
  const p = new URLSearchParams({ api_key: GIPHY_KEY, limit: '24', rating: 'g' });
  if (q) p.set('q', q);
  const r = await fetch(`https://api.giphy.com/v1/gifs/${q ? 'search' : 'trending'}?${p}`, { signal });
  if (!r.ok) throw new Error(r.status === 429 ? 'GIF limit reached. Try again later.' : 'Could not load GIFs.');
  return (await r.json()).data.map((g) => ({
    id: g.id,
    title: g.title || 'GIF',
    preview: g.images.fixed_width_small?.url || g.images.fixed_height.url,
    url: g.images.fixed_height.url,
  }));
};

/** Facebook style GIF panel: trending GIFs, search, or upload your own file. */
export default function GifPicker({ onPick, onUpload }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const stop = new AbortController();
    const t = setTimeout(
      () =>
        load(q.trim(), stop.signal)
          .then((r) => (setList(r), setError('')))
          .catch((e) => e.name !== 'AbortError' && (setList([]), setError(e.message))),
      q ? 500 : 0, // wait for the typing to stop: the free key allows few requests
    );
    return () => {
      clearTimeout(t);
      stop.abort();
    };
  }, [q]);

  return (
    <div className="gp">
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} // Enter must not send the comment
        placeholder="Search GIFs"
        aria-label="Search GIFs"
      />
      <div className="gp-grid">
        {!list && <span className="muted small">Loading GIFs...</span>}
        {error && <span className="muted small">{error}</span>}
        {list && !error && !list.length && <span className="muted small">No GIFs found.</span>}
        {list?.map((g) => (
          <button type="button" key={g.id} title={g.title} onClick={() => onPick(g.url)}>
            <img src={g.preview} alt={g.title} loading="lazy" />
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
