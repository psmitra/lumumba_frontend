import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon, { Avatar } from './Icon';
import { useApp } from '../store';

const ICON = { like: 'heart', comment: 'comment', reply: 'comment', mention: 'comment', subscribe: 'users', post: 'video' };
const COLOR = { like: '#e0364f', comment: '#1a5bd8', reply: '#1a5bd8', mention: '#7c3aed', subscribe: '#1f8a4c', post: '#f7b928' };

const ago = (t) => {
  const m = Math.max(1, Math.round((Date.now() - t) / 60000));
  if (m < 2) return 'Just now';
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.round(m / 60)}h`;
  return `${Math.round(m / 1440)}d`;
};

// a comment quote may contain the link of a GIF: show the word instead
const GIF_LINK = /(blob:|https?:\/\/)\S*(\.gif|sslip\.io|giphy|tenor)\S*/gi;

/** Notification rows with All / Unread tabs. Used in the bell dropdown and on the Notifications page. */
export function NotificationList({ limit, onNavigate }) {
  const { notifs, markRead, markAllRead, unread, moreNotifs } = useApp();
  const nav = useNavigate();
  const [tab, setTab] = useState('all');
  const list = (tab === 'unread' ? notifs.filter((n) => !n.read) : notifs).slice(0, limit || undefined);

  const open = (n) => {
    markRead(n.id);
    onNavigate?.();
    if (!n.post) return nav(`/creator/${n.who.id}`);
    const q = new URLSearchParams();
    if (n.commentId) q.set('comment', n.commentId);
    if (n.replyId) q.set('reply', n.replyId);
    nav(`/post/${n.post.id}${q.size ? `?${q}` : ''}`);
  };

  return (
    <>
      <div className="nt-bar">
        <div className="tabs">
          <button className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>
            All
          </button>
          <button className={tab === 'unread' ? 'on' : ''} onClick={() => setTab('unread')}>
            Unread{unread > 0 && ` (${unread})`}
          </button>
        </div>
        <button className="nt-link" onClick={markAllRead} disabled={!unread}>
          Mark all as read
        </button>
      </div>
      <div className="nt-list">
        {list.length === 0 && <p className="muted center pad">{tab === 'unread' ? "You're all caught up." : 'No notifications yet.'}</p>}
        {list.map((n) => (
          <button key={n.id} className={`nt-item ${n.read ? '' : 'unread'}`} onClick={() => open(n)}>
            <span className="nt-av">
              <Avatar who={n.who} size={46} />
              <span className="nt-type" style={{ background: COLOR[n.type] }}>
                <Icon name={ICON[n.type]} size={11} fill={n.type === 'like'} />
              </span>
            </span>
            <span className="nt-txt">
              <span>
                <b>{n.who.name}</b> {n.text}
              </span>
              {n.quote && <span className="nt-quote">{n.quote.replace(GIF_LINK, 'GIF')}</span>}
              <small className={n.read ? '' : 'new'}>{ago(n.at)}</small>
            </span>
            {!n.read && <i className="nt-dot" />}
          </button>
        ))}
        {!limit && moreNotifs && (
          <button className="nt-more" onClick={moreNotifs}>
            Show older notifications
          </button>
        )}
      </div>
    </>
  );
}

export function NotificationBell() {
  const { unread, refreshNotifs } = useApp();
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);

  useEffect(() => {
    const h = (e) => !wrap.current?.contains(e.target) && setOpen(false);
    const k = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', h);
    window.addEventListener('keydown', k);
    return () => {
      document.removeEventListener('mousedown', h);
      window.removeEventListener('keydown', k);
    };
  }, []);

  return (
    <div className="nt-wrap" ref={wrap}>
      <button className={`icon-btn light ${open ? 'active' : ''}`} onClick={() => (!open && refreshNotifs(), setOpen((o) => !o))} aria-label="Notifications">
        <Icon name="bell" />
        {unread > 0 && <span className="nt-badge">{unread > 10 ? '10+' : unread}</span>}
      </button>
      {open && (
        <div className="nt-pop">
          <header>
            <h3>Notifications</h3>
          </header>
          <NotificationList limit={8} onNavigate={() => setOpen(false)} />
          <Link to="/notifications" className="nt-all" onClick={() => setOpen(false)}>
            See all notifications
          </Link>
        </div>
      )}
    </div>
  );
}

export function NotificationsPage() {
  return (
    <>
      <h2 className="page-title">Notifications</h2>
      <div className="card nt-page">
        <NotificationList />
      </div>
    </>
  );
}
