import { useEffect, useState } from 'react';
import Comments from './Comments';
import ApiComments from './ApiComments';
import { renderMentions } from './Mention';
import { directory } from '../data/mock';
import { useKnownAuthors } from '../services/search';
import { exportVideo } from '../services/videoExport';
import { Link } from 'react-router-dom';
import Icon, { Avatar } from './Icon';
import VideoPlayer from './VideoPlayer';
import ImageViewer from './ImageViewer';
import DocSlider from './DocSlider';
import { useApp } from '../store';
import { USE_API } from '../api/config';
import * as api from '../api/services';

const ago = (t) => {
  const m = Math.max(1, Math.round((Date.now() - t) / 60000));
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.round(m / 60)}h`;
  return `${Math.round(m / 1440)}d`;
};

const save = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};

/** Records the video again in the browser with the Lumumba watermark (real time; WebM). */
async function downloadWatermarkedVideo(src, handle, notify) {
  const probe = document.createElement('video');
  probe.crossOrigin = 'anonymous';
  probe.preload = 'metadata';
  probe.src = src;
  await new Promise((res, rej) => ((probe.onloadedmetadata = res), (probe.onerror = () => rej(new Error('video'))))); 
  const dur = isFinite(probe.duration) ? probe.duration : 1e9; // MediaRecorder files may not report a length
  let last = -1;
  const r = await exportVideo({
    src,
    vw: probe.videoWidth || 1280,
    vh: probe.videoHeight || 720,
    rot: 0,
    flip: false,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    filter: 'none',
    start: 0,
    end: dur,
    speed: 1,
    volume: 1,
    watermark: `Lumumba  @${handle}`,
    onProgress: (p) => {
      const step = Math.floor(p * 4);
      if (isFinite(dur) && dur < 1e8 && step > last) (last = step, notify(`Preparing watermarked video... ${Math.round(p * 100)}%`));
    },
    shouldCancel: () => false,
  });
  save(r.blob, `lumumba-${handle}.webm`);
}

/**
 * Hands the file to the browser's own downloader. No fetch, so the file host needs no CORS: the server
 * stores the watermarked copy with "Content-Disposition: attachment".
 */
function startDownload(url, name) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** The server makes the watermarked copy (videos and photos); wait for it, then download it. */
async function downloadServerFile(media, notify, onStatus, fallbackName) {
  let url = media.watermarkedUrl;
  let name = fallbackName;
  if (!url) {
    notify('Preparing the watermarked file. It starts downloading when ready.');
    onStatus('queued');
    let w = await api.watermark(media.mediaId, 'POST');
    for (let i = 0; i < 60 && (w.status === 'queued' || w.status === 'processing'); i++) {
      onStatus(w.status);
      await new Promise((r) => setTimeout(r, 3000));
      w = await api.watermark(media.mediaId);
    }
    if (w.status !== 'ready') {
      return notify(
        w.status === 'failed'
          ? 'The server could not make the watermarked file (a password-protected PDF cannot be watermarked).'
          : w.status === 'queued'
            ? 'The server has not started making this file yet. Please try later.'
            : 'The server is still making this file. Try again in a few minutes.',
      );
    }
    url = media.watermarkedUrl = w.downloadUrl;
    name = w.fileName || name;
  }
  startDownload(url, name);
  notify('Download started');
}

async function downloadWatermarked(src, handle) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise((res, rej) => ((img.onload = res), (img.onerror = rej), (img.src = src)));
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const fs = Math.max(18, c.width / 40);
  g.font = `bold ${fs}px sans-serif`;
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.shadowColor = 'rgba(0,0,0,.6)';
  g.shadowBlur = 6;
  g.textAlign = 'right';
  g.fillText(`Lumumba  @${handle}`, c.width - fs, c.height - fs);
  const a = document.createElement('a');
  a.href = c.toDataURL('image/jpeg', 0.92);
  a.download = `lumumba-${handle}.jpg`;
  a.click();
}

const PEOPLE = [
  'Amina Diallo', 'Kwame Mensah', 'Zuri Okafor', 'Tendai Moyo', 'Lerato Nkosi', 'Chidi Eze', 'Fatou Sow', 'Jabari Otieno',
  'Nia Abara', 'Sekou Traore', 'Imani Kamau', 'Tariq Hassan', 'Ayo Balogun', 'Wanjiru Njeri', 'Obinna Udo', 'Halima Yusuf',
  'Kofi Boateng', 'Thandi Dlamini', 'Musa Camara', 'Selam Tesfaye',
];
const COLORS = ['#1f8a4c', '#c2410c', '#7c3aed', '#0e7490', '#be185d', '#a16207', '#1d4ed8', '#4d7c0f'];

function likers(post, me, liked) {
  const n = Math.min(post.likes, PEOPLE.length);
  const seed = Number(String(post.id).replace(/\D/g, '')) || 0;
  const list = Array.from({ length: n }, (_, i) => {
    const name = PEOPLE[(seed + i * 7) % PEOPLE.length];
    return { id: `${name}-${i}`, name, handle: name.toLowerCase().replace(/\s+/g, ''), color: COLORS[(seed + i) % COLORS.length] };
  });
  const seen = new Set();
  const uniq = list.filter((p) => !seen.has(p.name) && seen.add(p.name));
  return liked ? [{ ...me, name: 'You' }, ...uniq] : uniq;
}

function LikesModal({ post, liked, me, onClose }) {
  const total = post.likes + (liked ? 1 : 0) - (post.liked ? 1 : 0);
  const [real, setReal] = useState({ items: [], next: null, hasMore: false, loading: USE_API });
  const loadMore = (cursor) => {
    setReal((r) => ({ ...r, loading: true }));
    api
      .loadLikers(post.id, { cursor })
      .then((r) =>
        setReal((s) => {
          const seen = new Set(s.items.map((u) => u.id));
          return { items: [...s.items, ...r.items.filter((u) => !seen.has(u.id))], next: r.next, hasMore: r.hasMore, loading: false };
        }),
      )
      .catch(() => setReal((s) => ({ ...s, loading: false })));
  };
  useEffect(() => {
    if (USE_API) loadMore();
  }, []); // eslint-disable-line
  const list = USE_API ? real.items : likers(post, me, liked);
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header>
          <b>
            <Icon name="heart" size={16} fill /> {total} {total === 1 ? 'like' : 'likes'}
          </b>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </header>
        <div className="modal-list">
          {list.map((p) => (
            <div key={p.id} className="creator">
              <Avatar who={p} size={40} />
              <div className="grow">
                <b>{p.name}</b>
              </div>
            </div>
          ))}
          {USE_API && real.hasMore && (
            <button className="btn btn-ghost" style={{ width: '100%' }} disabled={real.loading} onClick={() => loadMore(real.next)}>
              {real.loading ? 'Loading...' : 'Show more'}
            </button>
          )}
          {!USE_API && total > list.length && <p className="muted center small">and {total - list.length} others</p>}
          {total === 0 && <p className="muted center pad">No likes yet. Be the first!</p>}
        </div>
      </div>
    </div>
  );
}

function SharePop({ url: fallbackUrl, postId, title, onClose, notify, people = [], onCount }) {
  const enc = encodeURIComponent;
  const url = fallbackUrl;
  const [pick, setPick] = useState(false); // choosing a Lumumba user to send the post to
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  useEffect(() => {
    if (!pick || !q.trim()) return setFound([]);
    const t = setTimeout(() => api.searchUsers(q.trim()).then(setFound).catch(() => setFound([])), 250);
    return () => clearTimeout(t);
  }, [pick, q]);
  // the link always points at this site (the API's share URL uses another domain / path)
  const record = (type) => USE_API && api.recordShare(postId, type).then((r) => r?.sharesCount != null && onCount?.(r.sharesCount)).catch(() => {});
  const sendTo = (u) => {
    api
      .recordShare(postId, 'internal', u.id)
      .then((r) => {
        if (r?.sharesCount != null) onCount?.(r.sharesCount);
        notify(`Sent to ${u.name}`);
      })
      .catch((e) => notify(e.message || 'Could not send the post'));
    onClose();
  };
  const copy = async () => {
    record('copy_link');
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      // clipboard API blocked (http page, permissions): fall back to a hidden textarea
      const t = document.createElement('textarea');
      t.value = url;
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      t.remove();
    }
    notify(ok ? 'Link copied' : url);
    onClose();
  };
  const native = async () => {
    record('external');
    try {
      await navigator.share({ title, url });
    } catch {}
    onClose();
  };
  if (pick) {
    const list = q.trim() ? found : people.slice(0, 8);
    return (
      <div className="share-pop">
        <input className="share-q" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a person..." />
        {list.map((u) => (
          <button key={u.id} onClick={() => sendTo(u)}>
            <Avatar who={u} size={22} /> {u.name}
          </button>
        ))}
        {!list.length && <span className="muted small share-empty">{q.trim() ? 'No one found' : 'Type a name to search'}</span>}
        <button onClick={() => setPick(false)}>Back</button>
      </div>
    );
  }
  return (
    <div className="share-pop">
      {USE_API && (
        <button onClick={() => setPick(true)}>
          <Icon name="users" size={16} /> Send to a person
        </button>
      )}
      <button onClick={copy}>
        <Icon name="doc" size={16} /> Copy link
      </button>
      {navigator.share && (
        <button onClick={native}>
          <Icon name="share" size={16} /> Share via...
        </button>
      )}
      <a href={`https://wa.me/?text=${enc(`${title} ${url}`)}`} target="_blank" rel="noreferrer" onClick={() => (record('external'), onClose())}>
        WhatsApp
      </a>
      <a href={`https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`} target="_blank" rel="noreferrer" onClick={() => (record('external'), onClose())}>
        Facebook
      </a>
      <a href={`https://twitter.com/intent/tweet?url=${enc(url)}&text=${enc(title)}`} target="_blank" rel="noreferrer" onClick={() => (record('external'), onClose())}>
        X (Twitter)
      </a>
      <a href={`mailto:?subject=${enc(title)}&body=${enc(url)}`} onClick={onClose}>
        Email
      </a>
    </div>
  );
}

function Media({ type, media, handle }) {
  if (type === 'video') return <VideoPlayer src={media.src} sources={media.sources} poster={media.poster} handle={handle} />;
  if (type === 'picture') return <ImageViewer images={media.images} />;
  if (type === 'script') return <DocSlider src={media.src} kind={media.kind} />;
  return null;
}

export default function PostCard({ post, focus }) {
  const app = useApp();
  const { creator } = post;
  const [extra, setExtra] = useState(0); // comments added or removed by the user
  const [focusTick, setFocusTick] = useState(0);
  const [cmtOpen, setCmtOpen] = useState(!!focus?.id); // comments stay hidden until the user asks for them
  const [seen, setSeen] = useState(!!focus?.id); // once opened, stay mounted so added comments survive a collapse
  const openComments = () => {
    if (post.preview) return app.ask('see and write comments');
    setSeen(true);
    setCmtOpen(true);
    setFocusTick((t) => t + 1);
  };
  const isMine = post.isMine ?? creator.id === app.me.id;
  const liked = post.id in app.liked ? !!app.liked[post.id] : !!post.liked;
  const saved = app.inShortlist(post.id, post.saved);
  const [menu, setMenu] = useState(false);
  const [gone, setGone] = useState(false);
  const authors = useKnownAuthors();
  const mentionUsers = USE_API ? [post.creator, app.me, ...app.subProfiles, ...authors] : directory;
  const [confirmDel, setConfirmDel] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [textOv, setTextOv] = useState(null); // caption after an edit
  const caption = textOv ?? post.text;

  const [shareOpen, setShareOpen] = useState(false);
  const [shareCount, setShareCount] = useState(post.shares || 0);
  const [likesOpen, setLikesOpen] = useState(false);
  const url = `${location.origin}/posts/${post.id}`; // same shape as the API share link

  const saveCaption = async () => {
    try {
      const p = await api.editPost(post.id, { caption: draftText.trim() });
      setTextOv(p.text || '');
      setEditing(false);
      app.notify('Post updated');
    } catch (e) {
      app.notify(e.message);
    }
  };

  const remove = async () => {
    setMenu(false);
    setConfirmDel(false);
    try {
      await api.deletePost(post.id);
      setGone(true);
      app.notify('Post deleted');
    } catch (e) {
      app.notify(e.message);
    }
  };

  const [preparing, setPreparing] = useState(null); // 'queued' | 'processing' while the server makes the video copy
  const download = async () => {
    if (preparing) return;
    const m = post.media;
    try {
      if (post.type === 'picture' && USE_API && m.images[0].mediaId) {
        await downloadServerFile(m.images[0], app.notify, setPreparing, 'lumumba-picture.jpg');
      } else if (post.type === 'picture') await downloadWatermarked(m.images[0].src, creator.handle);
      else if (post.type === 'script' && USE_API && m.mediaId) {
        await downloadServerFile(m, app.notify, setPreparing, `lumumba-document.${m.kind}`);
      } else if (post.type === 'script') {
        try {
          save(await fetch(m.src).then((r) => r.blob()), `lumumba-document.${m.kind}`); // the uploader's file name stays private
        } catch {
          window.open(m.src, '_blank');
        }
      } else if (post.type === 'video' && USE_API && m.mediaId) {
        await downloadServerFile(m, app.notify, setPreparing, `lumumba-${(m.name || 'video').replace(/\.\w+$/, '')}.mp4`);
      } else if (post.type === 'video') {
        app.notify('Preparing watermarked video... 0%');
        await downloadWatermarkedVideo(m.src, creator.handle, app.notify);
        app.notify('Watermarked video downloaded');
      }
    } catch (e) {
      app.notify(e?.status ? e.message : 'Could not download this file: the file host must allow cross-origin access (CORS).');
    } finally {
      setPreparing(null);
    }
  };

  if (gone) return null;
  return (
    <article className="card post">
      <header className="post-head">
        <Link to={`/creator/${creator.id}`} aria-label={creator.name}>
          <Avatar who={creator} size={42} />
        </Link>
        <div className="post-who">
          <Link to={`/creator/${creator.id}`} className="who-name">
            {creator.name}
          </Link>
          <span className="muted">
            {ago(post.createdAt)}
          </span>
        </div>
        {!isMine && (
          <button className={`btn ${app.isSub(creator.id) ? 'btn-ghost' : 'btn-blue'}`} onClick={() => app.toggleSub(creator)}>
            {app.isSub(creator.id) ? 'Unsubscribe' : 'Subscribe'}
          </button>
        )}
        <div className="post-more">
          <button className="icon-btn" aria-label="More" onClick={() => (setConfirmDel(false), setMenu((m) => !m))}>
            <Icon name="more" />
          </button>
          {menu && (
            <div className="share-pop" style={{ bottom: 'auto', top: '100%', left: 'auto', right: 0, transform: 'none', minWidth: 160 }}>
              {USE_API && isMine && confirmDel ? (
                <>
                  <button onClick={remove}>Yes, delete it</button>
                  <button onClick={() => (setConfirmDel(false), setMenu(false))}>Cancel</button>
                </>
              ) : USE_API && isMine ? (
                <>
                  <button onClick={() => (setDraftText(caption || ''), setEditing(true), setMenu(false))}>Edit caption</button>
                  <button onClick={() => setConfirmDel(true)}>Delete post</button>
                </>
              ) : (
                <button onClick={() => setMenu(false)}>No actions available</button>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="post-body">
        {!post.api && (
          <Link to={`/post/${post.id}`} className="post-title">
            {post.title}
          </Link>
        )}
        {editing ? (
          <div className="cap-edit">
            <textarea value={draftText} rows={3} maxLength={2200} onChange={(e) => setDraftText(e.target.value)} autoFocus />
            <div className="cap-btns">
              <button className="btn btn-ghost sm" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button className="btn btn-blue sm" onClick={saveCaption}>
                Save
              </button>
            </div>
          </div>
        ) : (
          caption && <p className={`post-text ${post.api ? 'caption' : ''}`}>{renderMentions(caption, mentionUsers)}</p>
        )}
      </div>

      {post.media && <Media type={post.type} media={post.media} handle={creator.handle} />}
      {post.more?.map((m, i) => (
        <Media key={i} type={m.type} media={m.media} handle={creator.handle} />
      ))}
      {post.processing && <p className="muted small" style={{ padding: '8px 14px' }}>Some media is still being processed and will appear shortly.</p>}

      <div className="post-stats muted">
        <button className="stat-link" onClick={() => (post.preview ? app.ask('see who liked') : setLikesOpen(true))}>
          <Icon name="heart" size={14} fill /> {post.likes + (liked ? 1 : 0) - (post.liked ? 1 : 0)} likes
        </button>
        <button className="stat-link" onClick={() => (post.preview ? app.ask('see comments') : (setSeen(true), setCmtOpen((o) => !o)))}>
          {post.comments + extra} comments
        </button>
      </div>
      <div className="post-actions">
        <button className={liked ? 'on' : ''} onClick={() => app.toggleLike(post)}>
          <Icon name="heart" size={18} fill={liked} /> Like
        </button>
        <button className={cmtOpen ? 'on' : ''} onClick={openComments}>
          <Icon name="comment" size={18} /> Comment
        </button>
        <div className="share-wrap">
          <button onClick={() => app.ask('share posts') && setShareOpen((o) => !o)}>
            <Icon name="share" size={18} /> Share{shareCount > 0 ? ` · ${shareCount}` : ''}
          </button>
          {shareOpen && <SharePop url={url} postId={post.id} title={post.title} notify={app.notify} people={app.subProfiles} onCount={setShareCount} onClose={() => setShareOpen(false)} />}
        </div>
        {post.media && (
          <button onClick={download}>
            <Icon name="download" size={18} /> <span className="act-lbl">
              {preparing === 'queued' ? 'Waiting in queue...' : preparing ? 'Preparing file...' : post.type === 'script' && !(USE_API && post.media?.mediaId) ? 'Download' : 'Download with watermark'}
            </span>
          </button>
        )}
        <button className={saved ? 'on' : ''} onClick={() => app.toggleShortlist(post)}>
          <Icon name="bookmark" size={18} fill={saved} /> <span className="act-lbl">Save to shortlist</span>
        </button>
      </div>

      {!cmtOpen && (
        <button className="cmt-stub" onClick={openComments}>
          <Avatar who={app.me} size={30} />
          <span>Write a comment...</span>
        </button>
      )}

      {likesOpen && <LikesModal post={post} liked={liked} me={app.me} onClose={() => setLikesOpen(false)} />}
      {seen && (
        <div style={{ display: cmtOpen ? 'block' : 'none' }}>
          {USE_API ? (
            <ApiComments post={post} me={app.me} focus={focus} focusTick={focusTick} onDelta={(d) => setExtra((x) => x + d)} />
          ) : (
            <Comments post={post} me={app.me} focus={focus} focusTick={focusTick} onDelta={(d) => setExtra((x) => x + d)} />
          )}
        </div>
      )}
    </article>
  );
}
