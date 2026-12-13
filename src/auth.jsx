import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { USE_API } from './api/config';
import { setAuthLostHandler } from './api/client';
import { auth } from './api/services';
import { ME } from './data/mock';
import PageSkeleton from './components/PageSkeleton';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

/** Stand-in profile while nobody is signed in (the feed can be browsed, acting needs a sign-in). */
export const GUEST = { id: 'guest', name: 'Guest', handle: 'guest', color: '#64748b', isGuest: true };

const authError = () => new URLSearchParams(window.location.search).get('auth_error');

// where to come back to after the sign-in round trip
const RETURN = 'lumumba.return';
const rememberPage = () => {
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

  const setMe = useCallback((me) => setState((s) => ({ ...s, me })), []);

  const login = useCallback(() => goSignIn(), []);
  const goLogin = login;

  const isGuest = USE_API && state.status !== 'authed';
  /** true when the action may go ahead; a guest is sent to sign in */
  const ask = useCallback(
    () => {
      if (!isGuest) return true;
      goSignIn();
      return false;
    },
    [isGuest],
  );

  const value = useMemo(
    () => ({
      ...state,
      authError: raw, // ?auth_error=... from the sign-in round trip
      isGuest,
      ask,
      setMe,
      login,
      goLogin,
      logout: async () => {
        try {
          await auth.logout();
        } catch {
          /* signed out locally either way */
        }
        // signing in again would be silent while sumduma.com still knows the user, so leave for that site
        if (USE_API) window.location.href = HOME_SITE;
        else setState({ status: 'anon', me: null });
      },
    }),
    [state, raw, isGuest, ask, setMe, login, goLogin],
  );
  return (
    <Ctx.Provider value={value}>
      {children}
    </Ctx.Provider>
  );
}

/** Accounts and passwords live on this site; signing in happens there. */
export const HOME_SITE = 'https://sumduma.com/';

// stops a redirect loop if we come back from the sign-in and still have no session
const SENT = 'lumumba.sso';
const sentJustNow = () => {
  try {
    return Date.now() - Number(sessionStorage.getItem(SENT) || 0) < 20000;
  } catch {
    return false;
  }
};
const goSignIn = () => {
  rememberPage();
  try {
    sessionStorage.setItem(SENT, String(Date.now()));
  } catch {
    /* storage blocked: no loop guard */
  }
  // silent: signed in on sumduma.com -> straight back with a session, otherwise with ?auth_error=login_required
  window.location.replace(auth.loginUrl({ silent: true }));
};
/** Not signed in on sumduma.com: the visitor goes there to do it. */
const goHomeSite = () => {
  try {
    sessionStorage.removeItem(SENT); // so that coming back after signing in checks again at once
  } catch {
    /* storage blocked */
  }
  window.location.replace(HOME_SITE);
};

/**
 * There is no sign-in page here. Without a session: try the silent sign-in once, and when that
 * does not give one, send the visitor to sumduma.com.
 */
export function AuthGate({ children }) {
  const { status, authError: code, isGuest } = useAuth();
  useEffect(() => {
    if (status === 'loading' || !isGuest) return;
    // signed in there, but sumduma.com has to ask something first (e.g. permission): let it show its screen
    if (code === 'consent_required' || code === 'interaction_required') window.location.replace(auth.loginUrl());
    else if (code || sentJustNow()) goHomeSite();
    else goSignIn();
  }, [status, isGuest, code]);

  if (status === 'loading' || isGuest) return <PageSkeleton />;
  return children;
}
