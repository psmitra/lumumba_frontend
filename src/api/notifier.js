import * as api from './services';

/**
 * The API has no notifications endpoint yet, so activity is worked out in the browser: every poll compares
 * my posts' like / comment counts and my follower count with the last snapshot (kept in localStorage)
 * and turns the differences into notifications. The first poll only records a baseline.
 */
const SNAP = (id) => `lumumba.snap.${id}`;
const LIST = (id) => `lumumba.notifs.${id}`;
const read = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null');
  } catch {
    return null;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage blocked: notifications just will not survive a reload */
  }
};

export const loadSavedNotifications = (meId) => read(LIST(meId)) || [];
export const saveNotifications = (meId, list) => write(LIST(meId), list.slice(0, 50));

/** Returns the notifications that appeared since the previous call. */
export async function checkActivity(me) {
  const snap = read(SNAP(me.id));
  const next = { t: Date.now(), posts: {}, followers: null };
  const out = [];

  const posts = (await api.loadUserPosts(me.id, { limit: 20 })).items;
  for (const p of posts) {
    const likes = Math.max(0, p.likes - (p.liked ? 1 : 0)); // my own like does not count
    next.posts[p.id] = { likes, comments: p.comments };
    // a post made since the last snapshot starts from zero, so early likes and comments are not missed
    const old = snap?.posts?.[p.id] || (snap && p.createdAt > snap.t - 5000 ? { likes: 0, comments: 0 } : null);
    if (!old) continue;

    if (likes > old.likes) {
      const n = likes - old.likes;
      const who = (await api.loadLikers(p.id, { limit: 20 })).items.find((u) => !u.isMe);
      if (who) out.push({ type: 'like', who, post: p, text: n > 1 ? `and ${n - 1} ${n - 1 === 1 ? 'other' : 'others'} liked your post` : 'liked your post', quote: p.text || '' });
    }
    if (p.comments > old.comments) {
      const fresh = (await api.loadComments(p.id, { limit: Math.min(50, p.comments - old.comments + 5), sort: 'newest' })).items.filter(
        (c) => !c.isMine && !c.isDeleted && c.at > snap.t - 5000,
      );
      for (const c of fresh) out.push({ type: 'comment', who: c.who, post: p, text: 'commented on your post', quote: c.text, commentId: c.id });
    }
  }

  const stats = await api.followStats(me.id);
  next.followers = stats.followersCount;
  if (snap?.followers != null && stats.followersCount > snap.followers) {
    const who = (await api.loadFollowers(me.id, { limit: 5 }))[0];
    if (who) out.push({ type: 'subscribe', who, text: stats.followersCount - snap.followers > 1 ? `and ${stats.followersCount - snap.followers - 1} others subscribed to you` : 'subscribed to you' });
  }

  write(SNAP(me.id), next);
  return out;
}
