import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { USE_API } from './api/config';
import * as api from './api/services';
import { GUEST, useAuth } from './auth';
import { ME, creators, makePost, people } from './data/mock';
import { indexPost } from './services/search';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

/** First mock post by a creator (optionally of one type), used to give seed notifications a real target. */
const postBy = (creatorId, type) => {
  for (let i = 0; i < 200; i++) {
    const p = makePost(i);
    if (p.creator.id === creatorId && (!type || p.type === type)) return p;
  }
  return null;
};

const MIN = 60000;
function seedNotifications() {
  const now = Date.now();
  const vid = postBy('c1', 'video');
  const pic = postBy('c7', 'picture');
  const doc = postBy('c3', 'script');
  const target = makePost(9);
  return [
    { id: 'n1', type: 'post', who: creators[0], post: vid, text: `posted a new video: ${vid?.title}`, at: now - 2 * MIN, read: false },
    { id: 'n2', type: 'mention', who: people[1], post: target, commentId: 's3', text: 'mentioned you in a comment', quote: '@Ambar this reminds me of the garden we visited last spring!', at: now - 14 * MIN, read: false },
    { id: 'n3', type: 'subscribe', who: people[0], text: 'subscribed to you', at: now - 41 * MIN, read: false },
    { id: 'n4', type: 'reply', who: people[2], post: target, commentId: 's6', replyId: 's6r0', text: 'replied to your comment', quote: '@Ambar It was taken near the lake, you should go!', at: now - 95 * MIN, read: false },
    { id: 'n5', type: 'post', who: creators[6], post: pic, text: `shared a new picture: ${pic?.title}`, at: now - 3 * 60 * MIN, read: true },
    { id: 'n6', type: 'like', who: people[3], post: target, commentId: 's6', text: 'liked your comment', quote: 'Beautiful shot, where was this taken?', at: now - 5 * 60 * MIN, read: true },
    { id: 'n7', type: 'post', who: creators[2], post: doc, text: `published a new script: ${doc?.title}`, at: now - 26 * 60 * MIN, read: true },
    { id: 'n8', type: 'subscribe', who: people[4], text: 'subscribed to you', at: now - 2 * 24 * 60 * MIN, read: true },
  ].filter((n) => n.type === 'subscribe' || n.post);
}

export function AppProvider({ children }) {
  const { me: signedIn, isGuest, ask } = useAuth();
  const me = signedIn || GUEST; // a guest browses with a stand-in profile; acting asks them to sign in
  const [subs, setSubs] = useState(USE_API ? [] : ['c1', 'c3', 'c7']);
  const [subProfiles, setSubProfiles] = useState([]); // people I follow (API mode)
  const [savedState, setSavedState] = useState({}); // post id -> saved, set when the user toggles
  const [shortlist, setShortlist] = useState([]);
  const [myPosts, setMyPosts] = useState([]);
  const [liked, setLiked] = useState({});
  const [toast, setToast] = useState(null);
  const [notifs, setNotifs] = useState(() => (USE_API ? [] : seedNotifications()));
  const [incoming, setIncoming] = useState({}); // simulated comments by other people, per post id
  // post being composed; lives here so it survives the trip to the full-page editors
  const [draft, setDraft] = useState({ text: '', kind: null, items: [] });

  const notify = useCallback((msg) => {
    setToast({ msg, k: Date.now() });
    setTimeout(() => setToast((t) => (t && Date.now() - t.k >= 2400 ? null : t)), 2500);
  }, []);

  // API mode: who I follow and my Shortlist
  useEffect(() => {
    if (!USE_API || isGuest) return;
    let dead = false;
    api.loadAllFollowing(me.id).then((list) => !dead && (setSubProfiles(list), setSubs(list.map((u) => u.id)))).catch(() => {});
    api.loadBookmarks().then((r) => !dead && setShortlist(r.items)).catch(() => {});
    return () => {
      dead = true;
    };
  }, [me?.id]); // eslint-disable-line

  // API mode: notifications come from the server; checked every 30 seconds and when the bell is opened
  const [serverUnread, setServerUnread] = useState(0);
  const [notifNext, setNotifNext] = useState(null); // cursor of the older page, null = no more
  const seen = useRef(null); // ids already received, null before the first load

  const refreshNotifs = useCallback(async () => {
    if (!USE_API || isGuest) return;
    try {
      const [r, count] = await Promise.all([api.loadNotifications(), api.unreadCount()]);
      const first = seen.current === null;
      if (first) seen.current = new Set();
      const fresh = first ? [] : r.items.filter((n) => !n.read && !seen.current.has(n.id));
      r.items.forEach((n) => seen.current.add(n.id));
      setNotifs((l) => [...r.items, ...l.filter((o) => !r.items.some((n) => n.id === o.id))].sort((a, b) => b.at - a.at));
      if (first) setNotifNext(r.hasMore ? r.next : null);
      setServerUnread(count);
      if (fresh.length) notify(`${fresh[0].who.name} ${fresh[0].text}`);
    } catch {
      /* offline or signed out: try again on the next tick */
    }
  }, [isGuest, notify]);

  useEffect(() => {
    if (!USE_API || isGuest) return;
    seen.current = null;
    setNotifs([]);
    setServerUnread(0);
    const poll = () => !document.hidden && refreshNotifs();
    refreshNotifs();
    const t = setInterval(poll, 30000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [me?.id]); // eslint-disable-line

  const pushNotification = useCallback(
    ({ comment, ...n }) => {
      const extra = {};
      if (comment) {
        const cid = `i${Date.now()}`;
        setIncoming((m) => ({ ...m, [n.post.id]: [...(m[n.post.id] || []), { id: cid, who: n.who, text: comment, at: Date.now() }] }));
        extra.commentId = cid;
      }
      setNotifs((l) => [{ id: `n${Date.now()}${Math.random().toString(36).slice(2, 5)}`, at: Date.now(), read: false, ...n, ...extra }, ...l]);
      notify(`${n.who.name} ${n.text}`);
    },
    [notify],
  );

  const value = useMemo(
    () => ({
      me,
      subs,
      subProfiles,
      isSub: (id) => subs.includes(id),
      isGuest,
      ask,
      toggleSub: (c) => {
        if (!ask('subscribe to creators')) return;
        const on = subs.includes(c.id);
        const apply = (follow) => {
          setSubs((s) => (follow ? [...s.filter((x) => x !== c.id), c.id] : s.filter((x) => x !== c.id)));
          setSubProfiles((l) => (follow ? [...l.filter((u) => u.id !== c.id), c] : l.filter((u) => u.id !== c.id)));
        };
        apply(!on);
        notify(on ? `Unsubscribed from ${c.name}` : `Subscribed to ${c.name}`);
        if (USE_API) (on ? api.unfollowUser(c.id) : api.followUser(c.id)).catch((e) => (apply(on), notify(e.message)));
      },
      shortlist,
      inShortlist: (id, fallback = false) => (id in savedState ? savedState[id] : shortlist.some((p) => p.id === id) || !!fallback),
      toggleShortlist: (p) => {
        if (!ask('save posts to your shortlist')) return;
        const on = p.id in savedState ? savedState[p.id] : shortlist.some((x) => x.id === p.id) || !!p.saved;
        const apply = (save) => {
          setSavedState((m) => ({ ...m, [p.id]: save }));
          setShortlist((s) => (save ? [p, ...s.filter((x) => x.id !== p.id)] : s.filter((x) => x.id !== p.id)));
        };
        apply(!on);
        notify(on ? 'Removed from shortlist' : 'Saved to shortlist');
        if (USE_API) (on ? api.removeBookmark(p.id) : api.saveBookmark(p.id)).catch((e) => (apply(on), notify(e.message)));
      },
      myPosts,
      addPost: (p) => {
        setMyPosts((s) => [p, ...s]);
        indexPost(p);
        notify('Posted!');
        if (USE_API) return; // real reactions arrive through the API
        // demo only: pretend other people react to the new post. Real events will come from the API.
        const seed = Number(String(p.id).replace(/\D/g, '')) || 1;
        const pick = (k) => people[(seed + k) % people.length];
        setTimeout(() => pushNotification({ type: 'like', who: pick(1), post: p, text: 'liked your post', quote: p.title }), 6000);
        setTimeout(() => pushNotification({ type: 'comment', who: pick(4), post: p, text: 'commented on your post', quote: 'Love this!', comment: 'Love this!' }), 14000);
        setTimeout(() => pushNotification({ type: 'subscribe', who: pick(7), text: 'subscribed to you' }), 24000);
      },
      liked,
      // takes the post (the API needs to know its current state); a bare id still works in demo mode
      toggleLike: (post) => {
        if (!ask('like posts')) return;
        const p = typeof post === 'object' ? post : { id: post };
        const cur = p.id in liked ? liked[p.id] : !!p.liked;
        setLiked((l) => ({ ...l, [p.id]: !cur }));
        if (USE_API) (cur ? api.unlikePost(p.id) : api.likePost(p.id)).catch((e) => (setLiked((l) => ({ ...l, [p.id]: cur })), notify(e.message)));
      },
      toast,
      notify,
      draft,
      setDraft,
      notifs,
      incoming,
      unread: USE_API ? serverUnread : notifs.filter((n) => !n.read).length,
      refreshNotifs,
      moreNotifs:
        notifNext &&
        (async () => {
          try {
            const r = await api.loadNotifications({ cursor: notifNext });
            r.items.forEach((n) => seen.current?.add(n.id));
            setNotifs((l) => [...l, ...r.items.filter((n) => !l.some((o) => o.id === n.id))]);
            setNotifNext(r.hasMore ? r.next : null);
          } catch (e) {
            notify(e.message || 'Could not load older notifications');
          }
        }),
      markRead: (id) => {
        const target = notifs.find((n) => n.id === id);
        if (!target || target.read) return;
        setNotifs((l) => l.map((n) => (n.id === id ? { ...n, read: true } : n)));
        if (!USE_API) return;
        setServerUnread((c) => Math.max(0, c - 1));
        api.readNotifications([id]).catch(() => refreshNotifs());
      },
      markAllRead: () => {
        setNotifs((l) => l.map((n) => ({ ...n, read: true })));
        if (!USE_API) return;
        setServerUnread(0);
        api.readNotifications().catch((e) => (notify(e.message), refreshNotifs()));
      },
    }),
    [me, isGuest, ask, subs, subProfiles, savedState, shortlist, myPosts, liked, toast, notify, draft, notifs, incoming, pushNotification, serverUnread, notifNext, refreshNotifs],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
