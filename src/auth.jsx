import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { USE_API } from './api/config';
import { setAuthLostHandler } from './api/client';
import { auth } from './api/services';
import { ME } from './data/mock';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

const authError = () => new URLSearchParams(window.location.search).get('auth_error');

// one silent sign-in attempt per tab session (prevents a redirect loop when GhanaWorks has no session)
const SILENT = 'lumumba.silent';
const silentTried = () => {
  try {
    return sessionStorage.getItem(SILENT) === '1';
  } catch {
    return true;
  }
};
const markSilent = (on) => {
  try {
    on ? sessionStorage.setItem(SILENT, '1') : sessionStorage.removeItem(SILENT);
  } catch {
    /* storage blocked: the silent attempt is skipped */
  }
};

/**
 * Without VITE_API_URL the demo user is signed in. With it, the user signs in through the
 * API (GhanaWorks SSO): the refresh cookie is exchanged for an access token held in memory.
 */
export function AuthProvider({ children }) {
  const [state, setState] = useState(USE_API ? { status: 'loading', me: null } : { status: 'authed', me: ME });
  const [raw] = useState(authError);
  const error = raw === 'login_required' ? null : raw; // silent sign-in found no GhanaWorks session: just show the button

  useEffect(() => {
    if (!USE_API) return;
    let dead = false;
    setAuthLostHandler(() => setState({ status: 'anon', me: null }));
    (async () => {
      try {
        await auth.refresh();
        const me = await auth.me();
        markSilent(false);
        if (!dead) setState({ status: 'authed', me });
      } catch (e) {
        if (dead) return;
        // signed out of the app: if GhanaWorks still has a session, sign in silently (no screen)
        if (e?.status === 401 && !authError() && !silentTried()) {
          markSilent(true);
          window.location.href = auth.loginUrl({ silent: true });
          return;
        }
        setState({ status: 'anon', me: null });
      }
    })();
    return () => {
      dead = true;
    };
  }, []);

  // drop ?auth_error=... from the address bar once it has been read
  useEffect(() => {
    if (raw) window.history.replaceState(null, '', window.location.pathname);
  }, [raw]);

  const value = useMemo(
    () => ({
      ...state,
      error,
      login: () => (window.location.href = auth.loginUrl()),
      logout: async () => {
        try {
          await auth.logout();
        } catch {
          /* signed out locally either way */
        }
        markSilent(true); // do not bounce straight back in after an explicit log out
        setState({ status: 'anon', me: null });
      },
    }),
    [state, error],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Shows the app only when signed in; otherwise a loading state or the sign-in screen. */
export function AuthGate({ children }) {
  const { status, error, login } = useAuth();
  if (status === 'authed') return children;
  return (
    <div className="login">
      <div className="login-card">
        <img src="/brand/lumumba.png" alt="Lumumba" />
        {status === 'loading' ? (
          <div className="vp-spin" style={{ position: 'static', margin: '24px auto' }} />
        ) : (
          <>
            <h1>Welcome to Lumumba</h1>
            <p className="muted">Connect, create, explore. Sign in with your GhanaWorks account to continue.</p>
            {error && <p className="login-err">Sign in failed ({error}). Please try again.</p>}
            <button className="btn btn-yellow login-btn" onClick={login}>
              Sign in with GhanaWorks
            </button>
          </>
        )}
      </div>
    </div>
  );
}
