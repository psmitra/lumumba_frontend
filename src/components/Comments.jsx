import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon, { Avatar } from './Icon';
import MentionField, { renderMentions } from './Mention';
import CommentExtras, { GifImage, splitKlipy } from './CommentExtras';
import { commentOverrides, directory, people } from '../data/mock';
import { useApp } from '../store';

const TEXTS = [
  'This is beautiful, thanks for sharing!',
  'Love the colours here.',
  'Great work, keep creating.',
  'Wow, I needed to see this today.',
  'Where was this made?',
  'Sharing this with my friends right now.',
  'The quality is amazing.',
  'More of this please!',
  'Subscribed. Cannot wait for the next one.',
  'This reminds me of home.',
  'Absolutely stunning.',
  'Inspiring as always.',
];
const REPLIES = ['Thank you so much!', 'Agreed 100%.', 'Glad you like it!', 'Same here.', 'Haha, exactly.', 'Appreciate it.'];

const who = (k) => people[k % people.length];
const ago = (t) => {
  const m = Math.max(1, Math.round((Date.now() - t) / 60000));
  if (m < 2) return 'Just now';
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.round(m / 60)}h`;
  return `${Math.round(m / 1440)}d`;
};

function seed(post) {
  const n = Math.min(post.comments, 60);
  const base = Number(String(post.id).replace(/\D/g, '')) || 0;
  const fixed = commentOverrides[post.id] || {};
  return Array.from({ length: n }, (_, k) => {
    const s = base + k * 5;
    const replies = k % 3 === 0 ? 1 + (k % 2) + (k % 4 === 0 ? 1 : 0) : 0;
    return {
      id: `s${k}`,
      who: who(s),
      text: TEXTS[s % TEXTS.length],
      at: Date.now() - (k + 1) * 37 * 60000,
      likes: s % 17,
      liked: false,
      ...fixed[`s${k}`],
      replies: Array.from({ length: replies }, (_, r) => ({
        id: `s${k}r${r}`,
        who: who(s + r + 3),
        text: REPLIES[(s + r) % REPLIES.length],
        at: Date.now() - (k + 1) * 30 * 60000 + r * 60000,
        likes: (s + r) % 5,
        liked: false,
        ...fixed[`s${k}r${r}`],
      })),
    };
  });
}

export function CommentBox({ me, users, placeholder, initial = '', initialGif = null, autoFocus, onSend, onCancel, tick }) {
  const [k] = useState(() => splitKlipy(initial)); // a KLIPY GIF is a link inside the text
  const [startGif] = useState(() => initialGif || k.gif);
  const [v, setV] = useState(k.text);
  const [gif, setGif] = useState(startGif); // { source, giphyId | mediaId | klipy url, ... }
  const [busy, setBusy] = useState(false); // a GIF is uploading
  const ref = useRef(null);
  useEffect(() => {
    if (autoFocus) {
      ref.current?.focus();
      ref.current?.setSelectionRange(v.length, v.length);
    }
  }, [autoFocus, tick]); // eslint-disable-line

  const text = v.trim();
  const gifChanged = gif !== startGif;
  const empty = busy || (!text && !gif) || (text === k.text.trim() && !gifChanged);
  const submit = (e) => {
    e.preventDefault();
    if (empty) return;
    // what the API wants for the GIF: undefined = keep as it is, null = remove, { giphyId } or { mediaId } = a new one
    const klipy = gif?.source === 'klipy';
    const input = !gifChanged ? undefined : !gif || klipy ? null : gif.source === 'giphy' ? { giphyId: gif.giphyId } : { mediaId: gif.mediaId };
    onSend(klipy ? `${text}\n${gif.url}`.trim() : text, input, gif);
    setV(k.text);
    setGif(startGif);
  };
  const addEmoji = (emoji) => {
    const el = ref.current;
    const from = el?.selectionStart ?? v.length;
    const to = el?.selectionEnd ?? from;
    setV(v.slice(0, from) + emoji + v.slice(to));
    requestAnimationFrame(() => el?.setSelectionRange(from + emoji.length, from + emoji.length));
  };
  return (
    <form className="cmt-form" onSubmit={submit}>
      <Avatar who={me} size={onCancel ? 26 : 32} />
      {/* one rounded field: text on the left, emoji and GIF inside it on the right */}
      <div className="cmt-pill">
        <MentionField
          inputRef={ref}
          users={users}
          value={v}
          onChange={setV}
          maxLength={1500}
          placeholder={placeholder}
          onKeyDown={(e) => e.key === 'Escape' && onCancel?.()}
        />
        <CommentExtras onEmoji={addEmoji} onGif={setGif} busy={busy} setBusy={setBusy} />
      </div>
      <button className="icon-btn" aria-label="Send" disabled={empty}>
        <Icon name="send" size={18} />
      </button>
      {gif && <GifImage gif={gif} onRemove={() => setGif(null)} />}
    </form>
  );
}

export function Item({ c, me, users, isReply, flash, noLike, onLike, onReply, onEdit, onDelete }) {
  const mine = c.who.id === me.id;
  const k = splitKlipy(c.text);
  const gif = c.gif || k.gif;
  return (
    <div className={`cmt ${flash === c.id ? 'flash' : ''}`} id={`c-${c.id}`}>
      <Link to={`/creator/${c.who.id}`}>
        <Avatar who={c.who} size={isReply ? 26 : 32} />
      </Link>
      <div className="cmt-main">
        <div className="cmt-b">
          <Link to={`/creator/${c.who.id}`} className="cmt-name">
            {c.who.name}
          </Link>
          {k.text && <span>{renderMentions(k.text, [...users, me])}</span>}
        </div>
        {gif && (
          <div>
            <GifImage gif={gif} />
          </div>
        )}
        <div className="cmt-meta">
          {!noLike && (
            <button className={c.liked ? 'on' : ''} onClick={onLike}>
              Like{c.likes > 0 && <span className="cmt-n">{c.likes}</span>}
            </button>
          )}
          {!c.isDeleted && <button onClick={onReply}>Reply</button>}
          {mine && onEdit && !c.isDeleted && <button onClick={onEdit}>Edit</button>}
          {mine && !c.isDeleted && <button onClick={onDelete}>Delete</button>}
          <span>{ago(c.at)}</span>
        </div>
      </div>
    </div>
  );
}

/** Facebook style comments: 2 shown first, "View more comments", likes, threaded replies, @mentions. */
export default function Comments({ post, me, focusTick, focus, onDelta }) {
  const { incoming } = useApp();
  const [list, setList] = useState(() => seed(post));
  const [flash, setFlash] = useState(null);
  const [shown, setShown] = useState(2);
  const [open, setOpen] = useState({}); // comment id -> replies expanded
  const [replyTo, setReplyTo] = useState(null); // { cid, name, tick }

  // comments that arrive from other people while the post is open (demo: simulated)
  const inc = incoming[post.id];
  useEffect(() => {
    if (!inc) return;
    setList((l) => {
      const fresh = inc.filter((c) => !l.some((x) => x.id === c.id));
      if (fresh.length) onDelta(fresh.length);
      return fresh.length ? [...l, ...fresh.map((c) => ({ likes: 0, liked: false, replies: [], mine: true, ...c }))] : l;
    });
  }, [inc]); // eslint-disable-line

  // opened from a notification: reveal that comment (and its reply), scroll to it and highlight it
  useEffect(() => {
    if (!focus?.id) return;
    const idx = list.filter((c) => !c.mine).findIndex((c) => c.id === focus.id);
    if (idx >= 0) setShown((s) => Math.max(s, idx + 1));
    if (focus.replyId) setOpen((o) => ({ ...o, [focus.id]: true }));
    const target = focus.replyId || focus.id;
    setFlash(target);
    const t = setTimeout(() => document.getElementById(`c-${target}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150);
    const t2 = setTimeout(() => setFlash(null), 3200);
    return () => (clearTimeout(t), clearTimeout(t2));
  }, [focus?.id, focus?.replyId]); // eslint-disable-line

  const seeded = list.filter((c) => !c.mine);
  const mine = list.filter((c) => c.mine);
  const hidden = Math.max(0, seeded.length - shown);

  // who can be @mentioned: post author and thread participants first, then everyone else
  const users = (() => {
    const seen = new Map();
    const add = (w) => w && w.id !== me.id && !seen.has(w.id) && seen.set(w.id, w);
    add(post.creator);
    list.forEach((c) => (add(c.who), c.replies.forEach((r) => add(r.who))));
    directory.forEach(add);
    return [...seen.values()];
  })();

  const map = (cid, fn) => setList((l) => l.map((c) => (c.id === cid ? fn(c) : c)));
  const like = (cid, rid) =>
    map(cid, (c) => {
      const t = (x) => ({ ...x, liked: !x.liked, likes: x.likes + (x.liked ? -1 : 1) });
      return rid ? { ...c, replies: c.replies.map((r) => (r.id === rid ? t(r) : r)) } : t(c);
    });

  const add = (text, _input, gif) => {
    setList((l) => [...l, { id: `m${Date.now()}`, who: me, text, gif, at: Date.now(), likes: 0, liked: false, replies: [], mine: true }]);
    onDelta(1);
  };
  const reply = (cid, text, _input, gif) => {
    map(cid, (c) => ({
      ...c,
      replies: [...c.replies, { id: `r${Date.now()}`, who: me, text, gif, at: Date.now(), likes: 0, liked: false }],
    }));
    setOpen((o) => ({ ...o, [cid]: true }));
    setReplyTo(null);
    onDelta(1);
  };
  const del = (cid, rid) => {
    if (rid) map(cid, (c) => ({ ...c, replies: c.replies.filter((r) => r.id !== rid) }));
    else setList((l) => l.filter((c) => c.id !== cid));
    onDelta(-1);
  };

  const row = (c) => (
    <div key={c.id} className="cmt-thread">
      <Item
        c={c}
        me={me}
        users={users}
        flash={flash}
        onLike={() => like(c.id)}
        onReply={() => setReplyTo({ cid: c.id, name: c.who.name, tick: Date.now() })}
        onDelete={() => del(c.id)}
      />
      <div className="cmt-replies">
        {c.replies.length > 0 && !open[c.id] && (
          <button className="cmt-more rep" onClick={() => setOpen({ ...open, [c.id]: true })}>
            <Icon name="share" size={14} /> View {c.replies.length} {c.replies.length === 1 ? 'reply' : 'replies'}
          </button>
        )}
        {open[c.id] &&
          c.replies.map((r) => (
            <Item
              key={r.id}
              c={r}
              me={me}
              users={users}
              flash={flash}
              isReply
              onLike={() => like(c.id, r.id)}
              onReply={() => setReplyTo({ cid: c.id, name: r.who.name, tick: Date.now() })}
              onDelete={() => del(c.id, r.id)}
            />
          ))}
        {replyTo?.cid === c.id && (
          <CommentBox
            me={me}
            users={users}
            autoFocus
            tick={replyTo.tick}
            initial={`@${replyTo.name} `}
            placeholder="Write a reply..."
            onSend={(t, i, g) => reply(c.id, t, i, g)}
            onCancel={() => setReplyTo(null)}
          />
        )}
      </div>
    </div>
  );

  return (
    <div className="cmts">
      {seeded.slice(0, shown).map(row)}
      {hidden > 0 && (
        <button className="cmt-more" onClick={() => setShown((s) => s + 5)}>
          View {hidden} more comment{hidden === 1 ? '' : 's'}
        </button>
      )}
      {mine.map(row)}
      <CommentBox me={me} users={users} placeholder="Write a comment..." onSend={add} tick={focusTick} autoFocus={focusTick > 0} />
    </div>
  );
}
