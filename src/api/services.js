import { API_URL } from './config';
import { clearToken, refreshAccessToken, request, setAccessToken, upload } from './client';
import { toComment, toMe, toPost, toReply, toUser, toNotification } from './mappers';

/* ---------------- auth ---------------- */
export { fieldErrors } from './client';

export const auth = {
  /** Browser link: the API redirects to the single sign-on, then back to FRONTEND_URL. */
  loginUrl: ({ silent = false } = {}) => `${API_URL}/auth/login${silent ? '?prompt=none' : ''}`,
  refresh: refreshAccessToken,
  me: async () => toMe((await request('/auth/me')).data),
  /** POST /auth/password-login { email, password } -> data.accessToken (kept in memory; the session cookie is set by the API). */
  loginPassword: async ({ email, password }) => {
    const { data } = await request('/auth/password-login', { method: 'POST', body: { email, password }, credentials: 'include', retry: false });
    setAccessToken(data.accessToken);
  },
  /** POST /auth/signup. Resolves true when the API signed the new user in (signedIn + accessToken). */
  register: async (body) => {
    const { data } = await request('/auth/signup', { method: 'POST', body, credentials: 'include', retry: false });
    if (data?.signedIn && data.accessToken) setAccessToken(data.accessToken);
    return !!data?.signedIn;
  },
  /** No endpoint in the API yet (the Forgot password page shows a message until there is one). */
  forgotPassword: (email) => request('/auth/forgot-password', { method: 'POST', body: { email }, retry: false }),
  /** Needs POST /auth/reset-password. */
  resetPassword: ({ token, password }) => request('/auth/reset-password', { method: 'POST', body: { token, password }, retry: false }),
  logout: async () => {
    try {
      await request('/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
      clearToken();
    }
  },
};

/* ---------------- my profile ---------------- */
/** GET /auth/account: name, email, phone, country, state, address as the account keeps them. */
export const countries = async () => (await request('/countries')).data;
/** POST /auth/account/image (multipart, field `image`, JPEG or PNG) sets the profile picture; DELETE removes it. */
export const setAvatar = async (file) => {
  const fd = new FormData();
  fd.append('image', file, file.name || 'profile.jpg');
  return (await upload('/auth/account/image', fd)).data;
};
export const removeAvatar = () => request('/auth/account/image', { method: 'DELETE' });
export const getAccount = async () => (await request('/auth/account')).data;
/** PATCH /auth/account { firstName, lastName, phone, countryId, stateId, streetAddress, postalCode } (email cannot be changed). */
export const updateAccount = async (body) => (await request('/auth/account', { method: 'PATCH', body })).data;

/* ---------------- feeds & posts ---------------- */
const FEEDS = { home: '/feed/home', latest: '/feed/latest', video: '/feed/videos', picture: '/feed/pictures', script: '/feed/documents' };
const page = ({ data, meta }, map) => ({ items: data.map(map), next: meta.nextCursor, hasMore: meta.hasMore });

/** kind: home | latest | video | picture | script. Returns { items, next, hasMore } (cursor pagination). */
export async function loadFeed(kind, { cursor, limit = 6 } = {}) {
  return page(await request(FEEDS[kind], { query: { cursor: cursor || undefined, limit } }), toPost);
}
export async function loadUserPosts(userId, { cursor, limit = 6 } = {}) {
  return page(await request('/posts', { query: { userId, cursor: cursor || undefined, limit } }), toPost);
}
/** A user's profile page (name, avatar, bio). */
export const getUser = async (userId) => toUser((await request(`/users/${userId}`)).data);
export const getPost = async (id) => toPost((await request(`/posts/${id}`)).data);
export const createPost = async (body) => toPost((await request('/posts', { method: 'POST', body })).data);
export const editPost = async (id, body) => toPost((await request(`/posts/${id}`, { method: 'PATCH', body })).data);
export const deletePost = (id) => request(`/posts/${id}`, { method: 'DELETE' });

/* ---------------- media ---------------- */
export const LIMITS_MB = { image: 10, video: 200, document: 20 };

export async function uploadMedia(file, { mediaType, width, height, durationSeconds }, onProgress) {
  const fd = new FormData();
  fd.append('mediaType', mediaType);
  if (width) fd.append('width', String(Math.round(width)));
  if (height) fd.append('height', String(Math.round(height)));
  if (durationSeconds != null) fd.append('durationSeconds', String(Math.round(durationSeconds)));
  fd.append('file', file); // the file goes last so the other fields are parsed first
  return (await upload('/media/uploads', fd, onProgress)).data;
}

/** Polls until the media is ready (videos may be processed first); throws if it fails. */
export async function waitReady(media, { tries = 60, every = 1500 } = {}) {
  let status = media.status;
  for (let i = 0; i < tries && status !== 'ready'; i++) {
    if (status === 'failed') break;
    await new Promise((r) => setTimeout(r, every));
    const s = (await request(`/media/${media.id}/status`)).data;
    status = s.status;
    if (status === 'failed') throw new Error(s.failureReason || 'The file could not be processed');
  }
  if (status !== 'ready') throw new Error('The file is still processing, please try again in a moment');
  return media;
}

/* ---------------- likes ---------------- */
export const likePost = async (id) => (await request(`/posts/${id}/like`, { method: 'PUT' })).data;
export const unlikePost = async (id) => (await request(`/posts/${id}/like`, { method: 'DELETE' })).data;
export async function loadLikers(id, { cursor, limit = 20 } = {}) {
  return page(await request(`/posts/${id}/likes`, { query: { cursor: cursor || undefined, limit } }), (l) => ({
    ...toUser(l.user),
    isFollowing: l.isFollowing,
    isMe: l.isMe,
  }));
}

/* ---------------- comments ---------------- */
export async function loadComments(postId, { cursor, limit = 5, sort = 'oldest' } = {}) {
  return page(await request(`/posts/${postId}/comments`, { query: { cursor: cursor || undefined, limit, sort } }), toComment);
}
// gif: { giphyId } | { mediaId }. On an edit: undefined keeps the GIF, null removes it. Text may be empty when there is a GIF.
// the server wants some text with a GIF, so a GIF-only comment carries an invisible character (removed again when shown)
const GIF_ONLY = '\u200b';
const content = (body, { mentions, gif } = {}) => ({ body: body || (gif ? GIF_ONLY : undefined), gif: gif || undefined, mentions: mentions?.length ? mentions : undefined });
export const addComment = async (postId, body, opts) =>
  toComment((await request(`/posts/${postId}/comments`, { method: 'POST', body: content(body, opts) })).data);
export const editComment = async (id, body, { gif } = {}) => toComment((await request(`/comments/${id}`, { method: 'PATCH', body: { body: body || (gif !== null ? GIF_ONLY : ''), gif } })).data);
export const deleteComment = (id) => request(`/comments/${id}`, { method: 'DELETE' });
export async function loadReplies(commentId, { cursor, limit = 10 } = {}) {
  return page(await request(`/comments/${commentId}/replies`, { query: { cursor: cursor || undefined, limit } }), toReply);
}
export const addReply = async (commentId, body, opts) =>
  toReply((await request(`/comments/${commentId}/replies`, { method: 'POST', body: content(body, opts) })).data);
export const editReply = async (id, body, { gif } = {}) => toReply((await request(`/replies/${id}`, { method: 'PATCH', body: { body: body || (gif !== null ? GIF_ONLY : ''), gif } })).data);
/** GIF search through the API (it talks to GIPHY, no key in the browser). Returns { items, nextOffset }. */
export async function searchGifs(q, offset = 0) {
  const { data } = await request(q ? '/gifs/search' : '/gifs/trending', { query: { q: q || undefined, limit: 24, offset } });
  return data;
}
export const deleteReply = (id) => request(`/replies/${id}`, { method: 'DELETE' });
/** PUT likes, DELETE removes the like; both return { liked, likesCount }. */
export const likeComment = async (id, on) => (await request(`/comments/${id}/like`, { method: on ? 'PUT' : 'DELETE' })).data;
export const likeReply = async (id, on) => (await request(`/replies/${id}/like`, { method: on ? 'PUT' : 'DELETE' })).data;

/** Watermarked copy of a video made by the server: { status, downloadUrl, fileName }. POST queues it if it does not exist. */
export const watermark = async (mediaId, method = 'GET') => (await request(`/media/${mediaId}/watermark`, { method })).data;

/* ---------------- follow ("Subscribe") ---------------- */
export const followUser = (userId) => request(`/users/${userId}/follow`, { method: 'POST' });
export const unfollowUser = (userId) => request(`/users/${userId}/follow`, { method: 'DELETE' });
export const followStats = async (userId) => (await request(`/users/${userId}/follow-stats`)).data;
/** Newest followers first (page based). */
export async function loadFollowers(userId, { limit = 20 } = {}) {
  const { data } = await request(`/users/${userId}/followers`, { query: { limit: Math.min(limit, 50) } });
  return data.map((f) => toUser(f.user));
}
/** Every followed profile. Cursor pages like the other lists; the API allows at most 50 per page. */
export async function loadAllFollowing(userId, maxPages = 20) {
  const out = [];
  let cursor;
  for (let i = 0; i < maxPages; i++) {
    const { data, meta } = await request(`/users/${userId}/following`, { query: { cursor, limit: 50 } });
    out.push(...data.map((f) => toUser(f.user)));
    cursor = meta?.nextCursor;
    if (!cursor) break;
  }
  return out;
}

/* ---------------- shortlist (bookmarks) ---------------- */
export const saveBookmark = (id) => request(`/posts/${id}/bookmark`, { method: 'PUT' });
export const removeBookmark = (id) => request(`/posts/${id}/bookmark`, { method: 'DELETE' });
export async function loadBookmarks({ cursor, limit = 50 } = {}) {
  return page(await request('/users/me/bookmarks', { query: { cursor: cursor || undefined, limit } }), (b) => toPost(b.post));
}

/* ---------------- shares ---------------- */
export const shareLink = async (id) => (await request(`/posts/${id}/share-link`)).data.shareUrl;
/** shareType: 'copy_link' | 'external' | 'internal' (internal needs recipientUserId). Returns { shareUrl, sharesCount, ... }. */
export const recordShare = async (id, shareType, recipientUserId) =>
  (await request(`/posts/${id}/shares`, { method: 'POST', body: recipientUserId ? { shareType, recipientUserId } : { shareType } })).data;
/** People whose name starts with `q` (for "send to a user"). */
export async function searchUsers(q) {
  const { data } = await request('/search/users', { query: { q, limit: 8 } });
  return data.filter((x) => !x.isMe).map((x) => toUser(x.user));
}

/* ---------------- notifications ---------------- */
export async function loadNotifications({ cursor, limit = 20 } = {}) {
  return page(await request('/notifications', { query: { cursor: cursor || undefined, limit } }), toNotification);
}
export const unreadCount = async () => (await request('/notifications/unread-count')).data.count;
/** Some ids, or all of them when ids is left out. */
export const readNotifications = (ids) => request('/notifications/read', { method: 'POST', body: ids ? { ids } : undefined });
