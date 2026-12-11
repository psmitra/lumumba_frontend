// Converts API DTOs into the shapes the UI already uses (same as src/data/mock.js).
const COLORS = ['#1f8a4c', '#c2410c', '#7c3aed', '#0e7490', '#be185d', '#a16207', '#1d4ed8', '#4d7c0f'];
const colorFor = (id) => COLORS[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
const firstLine = (s, n = 70) => (s || '').split('\n')[0].trim().slice(0, n);

/** ProfileSummaryDto -> user */
export function toUser(p) {
  if (!p) return { id: 'deleted', name: 'Deleted user', handle: 'deleted', color: '#94a3b8' };
  const id = String(p.userId);
  return {
    id,
    name: p.displayName || p.username || `User ${id}`,
    handle: p.username || id,
    color: colorFor(id),
    avatarUrl: p.avatarUrl || null,
    bio: p.bio || null,
  };
}

/** ProfileResponseDto (GET /auth/me) -> the signed-in user */
export function toMe(p) {
  return {
    ...toUser({ ...p, userId: p.externalUserId }),
    username: p.username || '',
    email: p.email || '',
    phone: p.phone || '',
    countryId: p.countryId != null ? String(p.countryId) : '',
  };
}

const docKind = (a) => (a.mimeType === 'application/pdf' || /\.pdf$/i.test(a.fileName) ? 'pdf' : 'docx');

// the API makes 360p / 480p / 720p copies a little after upload (`qualities`, smallest first); the original stays too
const toSources = (v) => {
  const list = (v.qualities || []).filter((q) => q.url).map((q) => ({ label: `${q.quality}p`, src: q.url }));
  return list.length ? [...list, { label: 'Original', src: v.url }] : undefined;
};

/** PostResponseDto -> post. The first attachment type is the main one, the rest go to `more`. */
export function toPost(dto) {
  const atts = [...(dto.attachments || [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const ready = atts.filter((a) => a.url);
  const parts = [];
  ready.filter((a) => a.mediaType === 'video').forEach((v) => parts.push({ type: 'video', media: { src: v.url, sources: toSources(v), poster: v.thumbnailUrl || undefined, mediaId: v.mediaId, watermarkedUrl: v.watermarkedUrl || null, name: v.fileName } }));
  const images = ready.filter((a) => a.mediaType === 'image');
  if (images.length) {
    parts.push({ type: 'picture', media: { images: images.map((i) => ({ src: i.url, w: i.width || 1200, h: i.height || 900, mediaId: i.mediaId, watermarkedUrl: i.watermarkedUrl || null })) } });
  }
  ready.filter((a) => a.mediaType === 'document').forEach((d) => parts.push({ type: 'script', media: { src: d.url, kind: docKind(d), name: d.fileName, mediaId: d.mediaId, watermarkedUrl: d.watermarkedUrl || null } }));
  const [first, ...more] = parts;
  return {
    id: dto.id,
    api: true,
    creator: toUser(dto.author),
    type: first?.type || 'text',
    title: firstLine(dto.caption) || (first ? { video: 'Video', picture: 'Picture', script: 'Script' }[first.type] : 'Post'),
    text: dto.caption || '',
    media: first?.media || null,
    more,
    processing: atts.length > ready.length, // some attachment has no URL yet (still being processed)
    visibility: dto.visibility,
    likes: dto.likesCount,
    comments: dto.commentsCount,
    shares: dto.sharesCount,
    liked: !!dto.isLiked,
    saved: !!dto.isSaved,
    isMine: !!dto.isMine,
    createdAt: new Date(dto.createdAt).getTime(),
  };
}

/** CommentResponseDto -> comment */
export function toComment(dto) {
  return {
    id: dto.id,
    who: toUser(dto.user),
    text: dto.isDeleted ? '[deleted]' : (dto.body || '').replace(/\u200b/g, ''),
    at: new Date(dto.createdAt).getTime(),
    likes: dto.likesCount || 0,
    liked: !!dto.isLiked,
    replies: [],
    repliesCount: dto.repliesCount ?? 0,
    isMine: !!dto.isMine,
    isEdited: !!dto.isEdited,
    isDeleted: !!dto.isDeleted,
    gif: dto.gif || null,
  };
}

/** ReplyResponseDto -> reply */
export function toReply(dto) {
  return {
    id: dto.id,
    who: toUser(dto.user),
    text: (dto.body || '').replace(/\u200b/g, ''),
    gif: dto.gif || null,
    at: new Date(dto.createdAt).getTime(),
    likes: dto.likesCount || 0,
    liked: !!dto.isLiked,
    isMine: !!dto.isMine,
    isEdited: !!dto.isEdited,
  };
}

const NOTE = {
  new_follower: ['subscribe', 'subscribed to you'],
  post_like: ['like', 'liked your post'],
  post_comment: ['comment', 'commented on your post'],
  comment_reply: ['reply', 'replied to your comment'],
  comment_like: ['like', 'liked your comment'],
  mention: ['mention', 'mentioned you'],
};

/** NotificationResponseDto -> notification row */
export function toNotification(n) {
  const [type, text] = NOTE[n.type] || ['comment', 'sent you an update'];
  return {
    id: String(n.id),
    type,
    text,
    who: toUser(n.actor),
    post: n.postId ? { id: n.postId } : null,
    commentId: n.commentId || null,
    replyId: n.replyId || null,
    quote: n.text || '',
    at: new Date(n.createdAt).getTime(),
    read: !!n.isRead,
  };
}
