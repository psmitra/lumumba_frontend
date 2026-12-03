import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { USE_API } from './api/config';
import { setAuthLostHandler } from './api/client';
import { auth } from './api/services';
import { ME } from './data/mock';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

/** Stand-in profile while nobody is signed in (the feed can be browsed, acting needs a sign-in). */
export const GUEST = { id: 'guest', name: 'Guest', handle: 'guest', color: '#64748b', isGuest: true };

const authError = () => new URLSearchParams(window.location.search).get('auth_error');

// where to come back to after the sign-in round trip
const RETURN = 'lumumba.return';
const rememberPage = () => {
  if (PUBLIC.some((p) => window.location.pathname.startsWith(p))) return; // keep the page the user came from
  try {
    sessionStorage.setItem(RETURN, window.location.pathname + window.location.search);
  } catch {
    /* storage blocked: the user lands on the home page after signing in */
  }
};
const takeReturn = () => {
  try {
    const p = sessionStorage.getItem(RETURN);
    sessionStorage.removeItem(RETURN);
    return p;
  } catch {
    return null;
  }
};

/**
 * Without VITE_API_URL the demo user is signed in. With it, the feed opens for everyone; signing in
 * is only asked for when someone likes, comments, shares, follows or posts.
 * The refresh cookie is exchanged for an access token held in memory.
 */
export function AuthProvider({ children }) {
  const nav = useNavigate();
  const [state, setState] = useState(USE_API ? { status: 'loading', me: null } : { status: 'authed', me: ME });
  const [raw] = useState(authError);
  const error = raw === 'login_required' ? null : raw;

  useEffect(() => {
    if (!USE_API) return;
    let dead = false;
    setAuthLostHandler(() => setState((s) => (s.status === 'anon' ? s : { status: 'anon', me: null })));
    (async () => {
      try {
        await auth.refresh();
        const me = await auth.me();
        const back = takeReturn();
        if (back && back !== window.location.pathname + window.location.search) nav(back, { replace: true });
        if (!dead) setState({ status: 'authed', me });
      } catch {
        if (!dead) setState({ status: 'anon', me: null }); // not signed in: browse as a guest
      }
    })();
    return () => {
      dead = true;
    };
  }, []); // eslint-disable-line

  // drop ?auth_error=... from the address bar once it has been read
  useEffect(() => {
    if (raw) window.history.replaceState(null, '', window.location.pathname);
  }, [raw]);

  /** after a password login / sign-up: load my profile and go back to where I was */
  const completeLogin = useCallback(async () => {
    const me = await auth.me();
    setState({ status: 'authed', me });
    nav(takeReturn() || '/', { replace: true });
  }, [nav]);
  const setMe = useCallback((me) => setState((s) => ({ ...s, me })), []);

  const login = useCallback(() => {
    rememberPage();
    window.location.href = auth.loginUrl();
  }, []);

  const goLogin = useCallback(() => {
    rememberPage();
    nav('/login');
  }, [nav]);

  const isGuest = USE_API && state.status !== 'authed';
  /** true when the action may go ahead; for a guest it opens the /login page and returns false */
  const ask = useCallback(
    (what) => {
      if (!isGuest) return true;
      rememberPage();
      nav('/login', { state: { why: what } });
      return false;
    },
    [isGuest, nav],
  );

  const value = useMemo(
    () => ({
      ...state,
      error,
      isGuest,
      ask,
      completeLogin,
      setMe,
      login,
      goLogin,
      logout: async () => {
        try {
          await auth.logout();
        } catch {
          /* signed out locally either way */
        }
        setState({ status: 'anon', me: null });
      },
    }),
    [state, error, isGuest, ask, completeLogin, setMe, login, goLogin],
  );
  return (
    <Ctx.Provider value={value}>
      {children}
    </Ctx.Provider>
  );
}

/** The only pages a signed-out visitor can open. */
const PUBLIC = ['/login', '/signup', '/forgot-password', '/reset-password'];

/** Shows a loading state while the session is checked; after that the app opens, signed in or not. */
export function AuthGate({ children }) {
  const { status, error, isGuest } = useAuth();
  const { pathname } = useLocation();
  // the login / sign up pages open straight away: they do not need to wait for the session check
  if (status === 'loading' && !PUBLIC.some((p) => pathname.startsWith(p))) {
    return (
      <div className="login">
        <div className="login-card">
          <img src="/brand/lumumba.png" alt="Lumumba" />
          <div className="vp-spin" style={{ position: 'static', margin: '24px auto' }} />
        </div>
      </div>
    );
  }
  // not a public site: without a session only the login page opens
  if (isGuest && !PUBLIC.some((p) => pathname.startsWith(p))) {
    rememberPage();
    return <Navigate to="/login" replace />;
  }
  return (
    <>
      {error && <p className="login-err login-bar">Sign in failed ({error}). Please try again.</p>}
      {children}
    </>
  );
}
