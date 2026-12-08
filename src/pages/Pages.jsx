import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Feed from '../components/Feed';
import Composer from '../components/Composer';
import NewPosts from '../components/NewPosts';
import PostCard from '../components/PostCard';
import Icon, { Avatar } from '../components/Icon';
import { useApp } from '../store';
import { GUEST_PREVIEW, USE_API } from '../api/config';
import * as api from '../api/services';
import { creators, fetchPosts, findUser, getPostById } from '../data/mock';
import { searchPosts, searchCreators, searchEngine } from '../services/search';

function TypedFeed({ type, title, composer = true }) {
  const { myPosts, me, isGuest } = useApp();
  const [refresh, setRefresh] = useState({ round: 0, type, posts: [] }); // "new posts" reloads only the feed
  const top = refresh.type === type ? refresh.posts : [];
  const loader = useMemo(
    () =>
      USE_API
        ? async (cursor) => {
            try {
              return await api.loadFeed(type === 'all' ? 'home' : type, { cursor });
            } catch (e) {
              if (GUEST_PREVIEW && e.status === 401) {
                // signed-out visitor and the API wants a token: show sample posts (marked so actions ask to sign in)
                const r = await fetchPosts({ type, cursor });
                return { ...r, items: r.items.map((p) => ({ ...p, preview: true })) };
              }
              throw e;
            }
          }
        : (cursor) => fetchPosts({ type, cursor }),
    [type],
  );
  const mine = myPosts.filter((p) => type === 'all' || p.type === type);
  return (
    <>
      {title && <h2 className="page-title">{title}</h2>}
      {composer && <Composer />}
      {USE_API && !isGuest && (
        <NewPosts
          key={`new-${type}-${refresh.round}`}
          type={type}
          meId={me.id}
          onShow={(posts) => setRefresh((r) => ({ round: r.round + 1, type, posts: [...posts, ...(r.type === type ? r.posts : [])] }))}
        />
      )}
      <Feed
        key={`${type}-${refresh.round}`}
        loader={loader}
        prepend={[...mine, ...top.filter((p) => !mine.some((m) => m.id === p.id))]}
      />
    </>
  );
}

export const Home = () => <TypedFeed type="all" />;
export const Videos = () => <TypedFeed type="video" title="Videos" />;
export const Pictures = () => <TypedFeed type="picture" title="Pictures" />;
export const Scripts = () => <TypedFeed type="script" title="Scripts" />;

function CreatorRow({ c }) {
  const app = useApp();
  const on = app.isSub(c.id);
  return (
    <div className="creator">
      <Avatar who={c} size={48} />
      <div className="grow">
        <b>{c.name}</b>
      </div>
      <button className={`btn ${on ? 'btn-ghost' : 'btn-blue'}`} onClick={() => app.toggleSub(c)}>
        {on ? 'Unsubscribe' : 'Subscribe'}
      </button>
    </div>
  );
}

export function Subscriptions() {
  const app = useApp();
  const snapshot = useRef(app.subs);
  const liveSubs = useRef(app.subs);
  liveSubs.current = app.subs;
  const [sel, setSel] = useState(null); // creator picked in the strip
  const loader = useMemo(() => {
    if (USE_API) {
      // the API has no "followed people only" feed yet: take the home feed and keep posts of people I follow
      return sel
        ? (cursor) => api.loadUserPosts(sel, { cursor })
        : async (cursor) => {
            const r = await api.loadFeed('home', { cursor, limit: 20 });
            return { ...r, items: r.items.filter((p) => liveSubs.current.includes(p.creator.id)) };
          };
    }
    return sel
      ? (cursor) => fetchPosts({ creatorId: sel, cursor })
      : async (cursor) => {
          const r = await fetchPosts({ type: 'all', cursor, limit: 30 });
          return { ...r, items: r.items.filter((p) => snapshot.current.includes(p.creator.id)) };
        };
  }, [sel]);
  const subscribed = USE_API ? app.subProfiles : creators.filter((c) => app.subs.includes(c.id));
  const suggested = USE_API ? [] : creators.filter((c) => !app.subs.includes(c.id));
  return (
    <>
      <h2 className="page-title">Subscriptions</h2>
      <div className="card">
        <div className="strip">
          {subscribed.length === 0 && <span className="muted">You have not subscribed to anyone yet.</span>}
          {subscribed.length > 0 && (
            <button className={`strip-i ${sel ? '' : 'on'}`} onClick={() => setSel(null)}>
              <span className="strip-all">
                <Icon name="users" size={24} />
              </span>
              <span>All</span>
            </button>
          )}
          {subscribed.map((c) => (
            <button key={c.id} className={`strip-i ${sel === c.id ? 'on' : ''}`} onClick={() => setSel(sel === c.id ? null : c.id)}>
              <Avatar who={c} size={52} />
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      </div>
      {app.subs.length > 0 && (
        <Feed
          key={`subs-${sel || 'all'}`}
          loader={loader}
          filter={(p) => (sel ? p.creator.id === sel : app.subs.includes(p.creator.id))}
          empty="No posts from your subscriptions yet."
        />
      )}
      {suggested.length > 0 && (
        <div className="card pad-card">
          <h3>Creators you may like</h3>
          {suggested.map((c) => (
            <CreatorRow key={c.id} c={c} />
          ))}
        </div>
      )}
    </>
  );
}

const SEARCH_TABS = [
  ['all', 'All'],
  ['video', 'Videos'],
  ['picture', 'Pictures'],
  ['script', 'Scripts'],
  ['creators', 'Creators'],
];

export function Search() {
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') || '';
  const type = sp.get('type') || 'all';
  const { myPosts } = useApp();
  const [people, setPeople] = useState(() => searchCreators(q));
  useEffect(() => {
    setPeople(searchCreators(q));
    if (USE_API && q.trim()) searchPosts(q, { size: 1 }).then(() => setPeople(searchCreators(q))).catch(() => {}); // fills the author list
  }, [q]);
  const loader = useMemo(
    () => async (cursor) => {
      const r = await searchPosts(q, { type, from: cursor, size: 6, extra: myPosts });
      const next = cursor + r.items.length;
      return { items: r.items, next, hasMore: r.items.length > 0 && next < r.total };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, type],
  );
  const [draft, setDraft] = useState(q);
  useEffect(() => setDraft(q), [q]);
  return (
    <>
      <form
        className="mob-search"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) setSp({ q: draft.trim(), type });
        }}
      >
        <Icon name="search" size={18} />
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Search videos, pictures, creators..." autoFocus={!q} />
      </form>
      {!q && <p className="center muted pad">Search for videos, pictures, scripts and creators.</p>}
      {q && <h2 className="page-title">
        Results for "{q}" <small className="engine">{searchEngine === 'elasticsearch' ? 'Elasticsearch' : searchEngine === 'api' ? 'Latest posts' : 'Local index'}</small>
      </h2>}
      {q && <div className="card tabs wide">
        {SEARCH_TABS.map(([k, l]) => (
          <button key={k} className={type === k ? 'on' : ''} onClick={() => setSp({ q, type: k })}>
            {l}
          </button>
        ))}
      </div>}
      {(type === 'all' || type === 'creators') && people.length > 0 && (
        <div className="card pad-card">
          <h3>Creators</h3>
          {people.map((c) => (
            <CreatorRow key={c.id} c={c} />
          ))}
        </div>
      )}
      {type === 'creators' && people.length === 0 && <p className="center muted pad">No creators found.</p>}
      {type !== 'creators' && q && <Feed key={`${q}|${type}`} loader={loader} empty={`No posts match "${q}".`} />}
    </>
  );
}

export function CreatorPage() {
  const { id: rawId } = useParams();
  const app = useApp();
  const id = USE_API && rawId === 'me' ? app.me.id : rawId; // /creator/me is my own profile
  const [apiUser, setApiUser] = useState(null);
  const [stats, setStats] = useState(null);
  useEffect(() => {
    if (!USE_API) return;
    setApiUser(null);
    setStats(null);
    api
      .getUser(id)
      .then(setApiUser)
      .catch(() => api.loadUserPosts(id, { limit: 1 }).then((r) => setApiUser(r.items[0]?.creator || null)).catch(() => {}));
    api.followStats(id).then(setStats).catch(() => {});
  }, [id]);
  const c = USE_API
    ? id === app.me.id
      ? app.me
      : apiUser || { id, name: `User ${id}`, handle: id, color: '#64748b' }
    : findUser(id);
  const isCreator = USE_API || creators.some((x) => x.id === id); // regular members have a profile but no posts yet
  const loader = useMemo(
    () => (USE_API ? (cursor) => api.loadUserPosts(id, { cursor }) : (cursor) => fetchPosts({ creatorId: id, cursor })),
    [id],
  );
  if (!c) return <p className="center muted pad">Creator not found.</p>;
  const self = id === app.me.id;
  const mine = !USE_API && self; // demo mode keeps my posts in memory
  return (
    <>
      <div className="card pad-card creator-head">
        <Avatar who={c} size={72} />
        <div className="grow">
          <h2 className="page-title" style={{ margin: 0 }}>{c.name}</h2>
            {stats && (
            <div className="muted small">
              {stats.followersCount} followers · {stats.followingCount} following
            </div>
          )}
        </div>
        {self && (
          <Link to="/settings/profile" className="btn btn-blue auth-link-btn">
            Edit profile
          </Link>
        )}
        {!self && (
          <button
            className={`btn ${app.isSub(c.id) ? 'btn-ghost' : 'btn-blue'}`}
            onClick={() => {
              const was = app.isSub(c.id);
              app.toggleSub(c);
              if (USE_API) {
                setStats((s) => s && { ...s, followersCount: Math.max(0, s.followersCount + (was ? -1 : 1)) });
                setTimeout(() => api.followStats(id).then(setStats).catch(() => {}), 800); // settle on the server's number
              }
            }}
          >
            {app.isSub(c.id) ? 'Unsubscribe' : 'Subscribe'}
          </button>
        )}
      </div>
      {mine ? (
        app.myPosts.length ? app.myPosts.map((p) => <PostCard key={p.id} post={p} />) : <p className="center muted pad">You have not posted yet.</p>
      ) : isCreator ? (
        <Feed key={id} loader={loader} empty="No posts yet." />
      ) : (
        <p className="center muted pad">{c.name} has not posted yet.</p>
      )}
    </>
  );
}

export function PostPage() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const { myPosts, shortlist } = useApp();
  const [apiPost, setApiPost] = useState(null);
  const [loadError, setLoadError] = useState(null);
  useEffect(() => {
    if (!USE_API) return;
    setApiPost(null);
    setLoadError(null);
    api.getPost(id).then(setApiPost).catch((e) => setLoadError(e.message));
  }, [id]);
  const post = USE_API ? apiPost : myPosts.find((p) => p.id === id) || shortlist.find((p) => p.id === id) || getPostById(id);
  return (
    <>
      <Link to="/" className="back">
        <Icon name="left" size={16} /> Back to feed
      </Link>
      {post ? <PostCard key={`${post.id}|${sp.get('comment')}|${sp.get('reply')}`} post={post} focus={sp.get('comment') ? { id: sp.get('comment'), replyId: sp.get('reply') } : null} /> : <p className="center muted pad">{USE_API ? loadError || 'Loading...' : 'Post not found.'}</p>}
    </>
  );
}

export function Brand({ src, name, blurb }) {
  return (
    <div className="card brand-page">
      <img src={src} alt={name} />
      <p>{blurb}</p>
      <span className="tagchip">Live stream connects when the API is provided</span>
    </div>
  );
}
