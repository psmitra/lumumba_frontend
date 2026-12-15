import { useEffect, useRef, useState } from 'react';
import { NavLink, Link, Outlet, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import Icon, { Avatar } from './Icon';
import { NotificationBell } from './Notifications';
import { useApp } from '../store';
import { useAuth } from '../auth';
import { PLATFORMS } from '../data/platforms';
import useCountryLogo from './useCountryLogo';
import { USE_API } from '../api/config';
import { searchPosts, searchCreators, searchEngine } from '../services/search';

function SearchBox() {
  const nav = useNavigate();
  const loc = useLocation();
  const [sp] = useSearchParams();
  const [q, setQ] = useState(loc.pathname === '/search' ? sp.get('q') || '' : '');
  const [open, setOpen] = useState(false);
  const [show, setShow] = useState(false); // phone: the search box opens from the icon
  const inp = useRef(null);
  const [sug, setSug] = useState({ posts: [], people: [] });
  const wrap = useRef(null);
  const { myPosts } = useApp();

  useEffect(() => {
    if (!q.trim()) return setSug({ posts: [], people: [] });
    const t = setTimeout(async () => {
      const r = await searchPosts(q, { size: 5, extra: myPosts });
      setSug({ posts: r.items, people: searchCreators(q).slice(0, 3) });
    }, 250);
    return () => clearTimeout(t);
  }, [q, myPosts]);

  useEffect(() => {
    const h = (e) => !wrap.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const go = (e) => {
    e?.preventDefault();
    if (!q.trim()) return;
    setOpen(false);
    setShow(false);
    nav(`/search?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <div className={`search ${show ? 'show' : ''}`} ref={wrap}>
      <button
        type="button"
        className="icon-btn light search-ico"
        aria-label="Search"
        onClick={() => {
          setShow(true);
          setTimeout(() => inp.current?.focus(), 0);
        }}
      >
        <Icon name="search" size={22} />
      </button>
      <form onSubmit={go}>
        <Icon name="search" size={18} />
        <input
          ref={inp}
          value={q}
          placeholder="Search videos, pictures, creators and more..."
          onChange={(e) => (setQ(e.target.value), setOpen(true))}
          onFocus={() => setOpen(true)}
        />
      </form>
      <button type="button" className="icon-btn light search-x" aria-label="Close search" onClick={() => (setShow(false), setOpen(false))}>
        <Icon name="close" size={20} />
      </button>
      {open && q.trim() && (sug.posts.length > 0 || sug.people.length > 0) && (
        <div className="sug">
          {sug.people.map((c) => (
            <Link key={c.id} to={`/search?q=${encodeURIComponent(c.handle)}&type=creators`} onClick={() => setOpen(false)}>
              <Avatar who={c} size={26} /> {c.name}
            </Link>
          ))}
          {sug.posts.map((p) => (
            <Link key={p.id} to={`/post/${p.id}`} onClick={() => setOpen(false)}>
              <Icon name={p.type === 'video' ? 'video' : p.type === 'picture' ? 'image' : 'doc'} size={16} /> {p.title}
            </Link>
          ))}
          <button onClick={go}>
            <Icon name="search" size={16} /> See all results for "{q}" <small>({searchEngine})</small>
          </button>
        </div>
      )}
    </div>
  );
}

function Topbar() {
  const { me, isGuest } = useApp();
  const { logout, goLogin } = useAuth();
  return (
    <header className="topbar">
      <Link to="/" className="brand">
        <img src="/brand/lumumba-dark.png" alt="Lumumba" />
      </Link>
      <SearchBox />
      <div className="top-r">
        {isGuest ? (
          <button className="btn btn-yellow" onClick={goLogin}>
            Sign in
          </button>
        ) : (
          <>
            <NotificationBell />
            <Link to="/creator/me" className="me">
              <Avatar who={me} size={34} /> <span className="hide-sm me-name">{me.name}</span>
            </Link>
            {USE_API && (
              <button className="icon-btn light" title="Log out" aria-label="Log out" onClick={logout}>
                <Icon name="logout" size={18} />
              </button>
            )}
          </>
        )}
      </div>
    </header>
  );
}

const NAV = [
  ['/', 'Home', 'home', true],
  ['/videos', 'Videos', 'video'],
  ['/pictures', 'Pictures', 'image'],
  ['/scripts', 'Scripts', 'doc'],
  ['/subscriptions', 'Subscriptions', 'users'],
];

const MOBILE_NAV = [
  ['/shortlist', 'Shortlist', 'bookmark'],
  ['/creator/me', 'Profile', 'user'],
];

function Sidebar() {
  const country = useCountryLogo(); // sumduma logo of the visitor's country (by browser location)
  return (
    <aside className="side">
      <nav>
        {NAV.map(([to, label, icon, end]) => (
          <NavLink key={to} to={to} end={end} className={`nav-i ${to === '/' ? '' : 'nav-desk'}`}>
            <Icon name={icon} size={22} /> <span>{label}</span>
          </NavLink>
        ))}
        {/* phone bottom bar: Home, Shortlist, Profile (search is the icon in the top bar) */}
        {MOBILE_NAV.map(([to, label, icon]) => (
          <NavLink key={to} to={to} className="nav-i nav-mob">
            <Icon name={icon} size={22} /> <span>{label}</span>
          </NavLink>
        ))}
        {PLATFORMS.map((p) => (
          <a key={p.url} href={p.url} target="_blank" rel="noopener" className="nav-i brandlink">
            <img src={p.logo} alt={p.name} />
          </a>
        ))}
        {country && (
          <a href="https://sumduma.com/" target="_blank" rel="noopener" className="nav-i brandlink country" title={country.name}>
            <img src={country.src} alt={country.name} />
          </a>
        )}
      </nav>
      <div className="tag">
        <small>CONNECT · CREATE · EXPLORE</small>
        <hr />
        <em>A more inspired internet together.</em>
      </div>
    </aside>
  );
}

const TABS = [
  ['all', 'All'],
  ['video', 'Videos'],
  ['picture', 'Pictures'],
  ['script', 'Scripts'],
];
const LABEL = { video: 'Video', picture: 'Picture', script: 'Scripts', text: 'Post' };

function Shortlist() {
  const { shortlist, toggleShortlist } = useApp();
  const [tab, setTab] = useState('all');
  const list = shortlist.filter((p) => tab === 'all' || p.type === tab);
  const thumb = (p) =>
    p.type === 'video' ? p.media?.poster : p.type === 'picture' ? p.media.images[0].src : null;
  return (
    <aside className="right">
      <div className="card sl">
        <h3>
          <span className="sl-ic">
            <Icon name="bookmark" size={16} fill />
          </span>
          Shortlist
          <small>Watch and use later</small>
        </h3>
        <div className="tabs">
          {TABS.map(([k, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
        {list.length === 0 && <p className="muted pad center">Nothing saved yet.</p>}
        {list.map((p) => (
          <div key={p.id} className="sl-item">
            <div className="sl-th">
              {thumb(p) ? <img src={thumb(p)} alt="" /> : <Icon name={p.type === 'script' ? 'doc' : 'video'} size={28} />}
            </div>
            <div className="sl-info">
              <b>{p.title}</b>
              <span className="tagchip">{LABEL[p.type]}</span>
              <div className="sl-btns">
                <Link className="btn btn-blue sm" to={`/post/${p.id}`}>
                  Open
                </Link>
                <button className="btn btn-ghost sm" onClick={() => toggleShortlist(p)}>
                  Remove
                </button>
              </div>
            </div>
          </div>
        ))}
        <p className="muted center pad small">
          Save what inspires you.
          <br />
          Watch and use later.
        </p>
      </div>
    </aside>
  );
}

export default function Layout() {
  const { toast } = useApp();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <>
      <Topbar />
      <div className="shell">
        <Sidebar />
        <main className="main">
          <nav className="chips" aria-label="Sections">
            {NAV.slice(1).map(([to, label]) => (
              <NavLink key={to} to={to} className="chip">
                {label}
              </NavLink>
            ))}
          </nav>
          <Outlet />
        </main>
        <Shortlist />
        <footer className="mfoot">
          <div className="mfoot-brands">
            {PLATFORMS.map((p) => (
              <a key={p.url} href={p.url} target="_blank" rel="noopener">
                <img src={p.logo} alt={p.name} />
              </a>
            ))}
          </div>
          <div className="tag">
            <small>CONNECT · CREATE · EXPLORE</small>
            <hr />
            <em>A more inspired internet together.</em>
          </div>
        </footer>
      </div>
      {toast && <div className="toast">{toast.msg}</div>}
    </>
  );
}
