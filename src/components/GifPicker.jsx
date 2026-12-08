import { useEffect, useState } from 'react';

// GIF library: KLIPY, through its Tenor compatible API. Without a key the panel only offers "upload your own GIF".
const GIF_KEY = import.meta.env.VITE_KLIPY_KEY || '';

const load = async (q, signal) => {
  const p = new URLSearchParams({ key: GIF_KEY, limit: '24', contentfilter: 'high', media_filter: 'tinygif,nanogif' });
  if (q) p.set('q', q);
  const r = await fetch(`https://api.klipy.com/v2/${q ? 'search' : 'featured'}?${p}`, { signal });
  if (!r.ok) throw new Error(r.status === 429 ? 'GIF limit reached. Try again later.' : 'Could not load GIFs.');
  return ((await r.json()).results || [])
    .filter((g) => g.media_formats?.tinygif?.url)
    .map((g) => ({
      id: g.id,
      title: g.content_description || g.title || 'GIF',
      preview: g.media_formats.nanogif?.url || g.media_formats.tinygif.url,
      url: g.media_formats.tinygif.url,
    }));
};

/** Facebook style GIF panel: trending GIFs, search, or upload your own file. */
export default function GifPicker({ onPick, onUpload }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!GIF_KEY) return;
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

  const upload = (
    <button type="button" onClick={onUpload}>
      Upload your own GIF
    </button>
  );
  if (!GIF_KEY) {
    return (
      <div className="gp">
        <span className="muted small">GIF search is not available yet.</span>
        <div className="gp-foot">{upload}</div>
      </div>
    );
  }

  return (
    <div className="gp">
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} // Enter must not send the comment
        placeholder="Search KLIPY"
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
        {upload}
        <small>Powered by KLIPY</small>
      </div>
    </div>
  );
}
