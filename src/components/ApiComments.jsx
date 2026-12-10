import { useEffect, useState } from 'react';
import Icon from './Icon';
import { CommentBox, Item } from './Comments';
import { mentionIds } from './Mention';
import * as api from '../api/services';
import { useApp } from '../store';

/**
 * Comments backed by the API: first 2 comments, "View more comments" pages in with the cursor,
 * replies (one level) load on demand, comments and replies can be liked.
 */
export default function ApiComments({ post, me, focus, focusTick, onDelta }) {
  const app = useApp();
  const { isGuest, ask } = app;
  const [list, setList] = useState([]);
  const [page, setPage] = useState({ next: null, hasMore: false, loading: true });
  const [rep, setRep] = useState({}); // comment id -> { items, next, hasMore, open, loading }
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null); // id of the comment or reply being edited
  const [flash, setFlash] = useState(null); // comment or reply a notification pointed at
  const fail = (e) => app.notify(e.message || 'Something went wrong');

  const load = (cursor, limit) => {
    setPage((p) => ({ ...p, loading: true }));
    api
      .loadComments(post.id, { cursor, limit })
      .then((r) => {
        setList((l) => [...l, ...r.items.filter((c) => !l.some((x) => x.id === c.id))]);
        setPage({ next: r.next, hasMore: r.hasMore, loading: false });
      })
      .catch((e) => (fail(e), setPage((p) => ({ ...p, loading: false }))));
  };
  // opened from a notification: page through until the comment (and reply) is there, then highlight it
  const showFocused = async () => {
    const find = async (fetch, id) => {
      let all = [];
      let r = { next: undefined, hasMore: true };
      for (let i = 0; i < 10 && r.hasMore && !all.some((x) => x.id === id); i++) {
        r = await fetch(r.next);
        all = [...all, ...r.items];
      }
      return { items: all, next: r.next, hasMore: r.hasMore };
    };
    try {
      const c = await find((cursor) => api.loadComments(post.id, { cursor, limit: 20 }), focus.id);
      setList(c.items);
      setPage({ next: c.next, hasMore: c.hasMore, loading: false });
      if (focus.replyId) {
        const r = await find((cursor) => api.loadReplies(focus.id, { cursor }), focus.replyId);
        setRep((s) => ({ ...s, [focus.id]: { ...r, open: true, loading: false } }));
      }
      const target = focus.replyId || focus.id;
      setFlash(target);
      setTimeout(() => document.getElementById(`c-${target}`)?.scrollIntoView({ block: 'center' }), 150);
    } catch (e) {
      fail(e);
      setPage((p) => ({ ...p, loading: false }));
    }
  };
  useEffect(() => {
    if (focus?.id) showFocused();
    else load(undefined, 2);
  }, [post.id, focus?.id, focus?.replyId]); // eslint-disable-line

  // who can be @mentioned: post author, thread participants, then people I follow
  const users = (() => {
    const seen = new Map();
    const add = (u) => u && u.id !== me.id && !seen.has(u.id) && seen.set(u.id, u);
    add(post.creator);
    list.forEach((c) => (add(c.who), (rep[c.id]?.items || []).forEach((r) => add(r.who))));
    app.subProfiles.forEach(add);
    return [...seen.values()];
  })();

  const patchRep = (cid, p) => setRep((s) => ({ ...s, [cid]: { items: [], next: null, hasMore: false, ...s[cid], ...p } }));
  const bumpReplies = (cid, d) => setList((l) => l.map((c) => (c.id === cid ? { ...c, repliesCount: Math.max(0, c.repliesCount + d) } : c)));

  const openReplies = async (cid) => {
    patchRep(cid, { open: true, loading: true });
    try {
      const r = await api.loadReplies(cid, {});
      patchRep(cid, { items: r.items, next: r.next, hasMore: r.hasMore, loading: false });
    } catch (e) {
      fail(e);
      patchRep(cid, { loading: false });
    }
  };
  const moreReplies = async (cid) => {
    patchRep(cid, { loading: true });
    try {
      const r = await api.loadReplies(cid, { cursor: rep[cid].next });
      patchRep(cid, { items: [...rep[cid].items, ...r.items], next: r.next, hasMore: r.hasMore, loading: false });
    } catch (e) {
      fail(e);
      patchRep(cid, { loading: false });
    }
  };

  const addTop = async (text, gif) => {
    try {
      const c = await api.addComment(post.id, text, { mentions: mentionIds(text, users), gif });
      setList((l) => [...l, c]);
      onDelta(1);
    } catch (e) {
      fail(e);
    }
  };
  const addRep = async (cid, text, gif) => {
    try {
      await api.addReply(cid, text, { mentions: mentionIds(text, users), gif });
      bumpReplies(cid, 1);
      setReplyTo(null);
      onDelta(1);
      await openReplies(cid); // reload so the order and earlier replies are right
    } catch (e) {
      fail(e);
    }
  };
  // show the like at once, then settle on the server's number (or undo if it failed)
  const setLike = (cid, rid, liked, likes) => {
    const upd = (x) => ({ ...x, liked, likes });
    if (rid) setRep((s) => ({ ...s, [cid]: { ...s[cid], items: s[cid].items.map((x) => (x.id === rid ? upd(x) : x)) } }));
    else setList((l) => l.map((x) => (x.id === cid ? upd(x) : x)));
  };
  const toggleLike = async (cid, item, rid) => {
    if (!ask('like comments')) return;
    const on = !item.liked;
    setLike(cid, rid, on, Math.max(0, item.likes + (on ? 1 : -1)));
    try {
      const r = await (rid ? api.likeReply(rid, on) : api.likeComment(cid, on));
      setLike(cid, rid, r.liked, r.likesCount);
    } catch (e) {
      setLike(cid, rid, item.liked, item.likes);
      fail(e);
    }
  };

  const delTop = async (c) => {
    try {
      await api.deleteComment(c.id);
      // a comment that has replies stays as "[deleted]", otherwise it is removed
      setList((l) => (c.repliesCount > 0 ? l.map((x) => (x.id === c.id ? { ...x, isDeleted: true, text: '[deleted]' } : x)) : l.filter((x) => x.id !== c.id)));
      onDelta(-1);
    } catch (e) {
      fail(e);
    }
  };
  const delRep = async (cid, r) => {
    try {
      await api.deleteReply(r.id);
      patchRep(cid, { items: rep[cid].items.filter((x) => x.id !== r.id) });
      bumpReplies(cid, -1);
      onDelta(-1);
    } catch (e) {
      fail(e);
    }
  };

  const saveTop = async (c, text, gif) => {
    try {
      const u = await api.editComment(c.id, text, { gif });
      setList((l) => l.map((x) => (x.id === c.id ? { ...x, text: u.text, gif: u.gif } : x)));
      setEditing(null);
    } catch (e) {
      fail(e);
    }
  };
  const saveRep = async (cid, r, text, gif) => {
    try {
      const u = await api.editReply(r.id, text, { gif });
      patchRep(cid, { items: rep[cid].items.map((x) => (x.id === r.id ? { ...x, text: u.text, gif: u.gif } : x)) });
      setEditing(null);
    } catch (e) {
      fail(e);
    }
  };
  const editBox = (c, onSend) => (
    <CommentBox me={me} users={users} autoFocus initial={c.text} initialGif={c.gif} placeholder="Edit..." onSend={onSend} onCancel={() => setEditing(null)} />
  );

  const row = (c) => {
    const r = rep[c.id];
    return (
      <div key={c.id} className="cmt-thread">
        {editing === c.id ? (
          editBox(c, (t, g) => saveTop(c, t, g))
        ) : (
          <Item
            c={c}
            flash={flash}
            me={me}
            users={users}
            noLike={c.isDeleted}
            onLike={() => toggleLike(c.id, c)}
            onReply={() => ask('reply to comments') && setReplyTo({ cid: c.id, name: c.who.name, tick: Date.now() })}
            onEdit={() => setEditing(c.id)}
            onDelete={() => delTop(c)}
          />
        )}
        <div className="cmt-replies">
          {c.repliesCount > 0 && !r?.open && (
            <button className="cmt-more rep" onClick={() => openReplies(c.id)}>
              <Icon name="share" size={14} /> View {c.repliesCount} {c.repliesCount === 1 ? 'reply' : 'replies'}
            </button>
          )}
          {r?.open &&
            r.items.map((x) =>
              editing === x.id ? (
                <div key={x.id}>{editBox(x, (t, g) => saveRep(c.id, x, t, g))}</div>
              ) : (
                <Item
                  key={x.id}
                  c={x}
                  flash={flash}
                  me={me}
                  users={users}
                  isReply
                  onLike={() => toggleLike(c.id, x, x.id)}
                  onReply={() => ask('reply to comments') && setReplyTo({ cid: c.id, name: x.who.name, tick: Date.now() })}
                  onEdit={() => setEditing(x.id)}
                  onDelete={() => delRep(c.id, x)}
                />
              ),
            )}
          {r?.open && r.hasMore && (
            <button className="cmt-more" disabled={r.loading} onClick={() => moreReplies(c.id)}>
              View more replies
            </button>
          )}
          {r?.open && r.loading && !r.items.length && <span className="muted small">Loading replies...</span>}
          {replyTo?.cid === c.id && (
            <CommentBox
              me={me}
              users={users}
              autoFocus
              tick={replyTo.tick}
              initial={`@${replyTo.name} `}
              placeholder="Write a reply..."
              onSend={(t, g) => addRep(c.id, t, g)}
              onCancel={() => setReplyTo(null)}
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="cmts">
      {list.map(row)}
      {page.loading && <span className="muted small">Loading comments...</span>}
      {page.hasMore && !page.loading && (
        <button className="cmt-more" onClick={() => load(page.next, 5)}>
          View more comments
        </button>
      )}
      {isGuest ? (
        <button className="btn btn-blue" onClick={() => ask('comment')}>
          Sign in to comment
        </button>
      ) : (
        <CommentBox me={me} users={users} placeholder="Write a comment..." onSend={addTop} tick={focusTick} autoFocus={focusTick > 0} />
      )}
    </div>
  );
}
