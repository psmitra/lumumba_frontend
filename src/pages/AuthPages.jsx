import { useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth';
import { USE_API } from '../api/config';
import * as api from '../api/services';
import { COUNTRIES } from '../data/countries';
import { PLATFORMS } from '../data/platforms';
import Icon from '../components/Icon';
import useCountryLogo from '../components/useCountryLogo';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const digits = (v) => v.replace(/\D/g, '');

function Shell({ title, sub, children, big }) {
  const countryLogo = useCountryLogo();
  return (
    <div className="login">
      <div className={`login-card auth-card${big ? ' auth-big' : ''}`}>
        <img src="/brand/lumumba.png" alt="Lumumba" />
        {title && <h1>{title}</h1>}
        {sub && <p className={title ? 'muted' : 'auth-tagline'}>{sub}</p>}
        {children}
        <div className="auth-brands">
          {countryLogo && (
            <a className="auth-country" href="https://sumduma.com/" target="_blank" rel="noopener">
              <img src={countryLogo.src} alt={`Sumduma ${countryLogo.name}`} />
            </a>
          )}
          {PLATFORMS.map((p) => (
            <a key={p.url} href={p.url} target="_blank" rel="noopener">
              <img src={p.logo} alt={p.name} />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

function Field({ label, error, children, wide }) {
  return (
    <label className={`fld${wide ? ' wide' : ''}`}>
      <span>{label}</span>
      {children}
      {error && <em className="fld-err">{error}</em>}
    </label>
  );
}

function Password({ value, onChange, autoComplete, placeholder = 'Password' }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw">
      <input
        className="inputs"
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
      />
      <button type="button" className="pw-eye" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((s) => !s)}>
        <Icon name={show ? 'eye-off' : 'eye'} size={20} />
      </button>
    </div>
  );
}

/** /login: email or username + password. */
export function LoginPage() {
  const { status, completeLogin } = useAuth();
  const { state } = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (status === 'authed') return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (!EMAIL.test(email.trim()) || !password) return setErr('Enter your email and your password.');
    setBusy(true);
    setErr('');
    try {
      await api.auth.loginPassword({ email: email.trim(), password });
      await completeLogin();
    } catch (e2) {
      setErr(e2.status === 401 ? 'Wrong email or password.' : e2.message || 'Could not sign in');
      setBusy(false);
    }
  };

  return (
    <Shell title={state?.why ? `Sign in to ${state.why}` : ''} sub="Connect, create, explore.">
      <form className="auth-form" onSubmit={submit} noValidate>
        <Field label="Email">
          <input className="inputs" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="Email" />
        </Field>
        <Field label="Password">
          <Password value={password} onChange={setPassword} autoComplete="current-password" />
        </Field>
        <div className="auth-row">
          <Link to="/forgot-password">Forgot password?</Link>
        </div>
        {err && <p className="login-err">{err}</p>}
        <button className="btn btn-blue login-btn" disabled={busy}>
          {busy ? 'Signing in...' : 'Log in'}
        </button>
      </form>
      <p className="auth-foot">
        New here? <Link to="/signup">Create an account</Link>
      </p>
    </Shell>
  );
}

/** /signup: name, username, email, phone, country and a password. */
export function SignupPage() {
  const { status, completeLogin } = useAuth();
  const [f, setF] = useState({ first: '', last: '', email: '', phone: '', country: '', password: '', confirm: '' });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [top, setTop] = useState('');
  const [done, setDone] = useState(false);
  if (status === 'authed') return <Navigate to="/" replace />;
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: typeof v === 'string' ? v : v.target.value }));

  const validate = () => {
    const e = {};
    if (!f.first.trim()) e.firstName = 'Enter your first name';
    if (!f.last.trim()) e.lastName = 'Enter your last name';
    if (!EMAIL.test(f.email.trim())) e.email = 'Enter a valid email';
    if (digits(f.phone).length < 6 || digits(f.phone).length > 20) e.phone = 'Digits only, 6 to 20 (with country code)';
    if (!f.country) e.country = 'Select your country';
    if (f.password.length < 8) e.password = 'At least 8 characters';
    if (f.confirm !== f.password) e.confirm = 'Passwords do not match';
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    const e = validate();
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setTop('');
    try {
      const signedIn = await api.auth.register({
        firstName: f.first.trim(),
        lastName: f.last.trim(),
        email: f.email.trim(),
        phone: digits(f.phone),
        countryId: Number(f.country),
        password: f.password,
      });
      if (signedIn) await completeLogin();
      else setDone(true); // the account exists but sign-in failed: show the login form
    } catch (e2) {
      const fe = api.fieldErrors(e2);
      setErrs(fe);
      setTop(Object.keys(fe).length ? 'Please fix the highlighted fields.' : e2.message || 'Could not create your account');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Shell title="Account created" sub="You can now log in with your email or username.">
        <Link className="btn btn-blue login-btn auth-link-btn" to="/login">
          Go to login
        </Link>
      </Shell>
    );
  }

  return (
    <Shell title="Create your account" big>
      <form className="auth-form auth-grid" onSubmit={submit} noValidate>
        <Field label="First name *" error={errs.firstName}>
          <input className="inputs" value={f.first} onChange={set('first')} autoComplete="given-name" placeholder="First name" />
        </Field>
        <Field label="Last name *" error={errs.lastName}>
          <input className="inputs" value={f.last} onChange={set('last')} autoComplete="family-name" placeholder="Last name" />
        </Field>
        <Field label="Email *" error={errs.email}>
          <input className="inputs" type="email" value={f.email} onChange={set('email')} autoComplete="email" placeholder="Email" />
        </Field>
        <Field label="Phone * (with country code)" error={errs.phone}>
          <input className="inputs" type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" placeholder="e.g. 233201234567" />
        </Field>
        <Field label="Country *" error={errs.countryId || errs.country} wide>
          <select className="inputs" value={f.country} onChange={set('country')}>
            <option value="">Select Country *</option>
            {COUNTRIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Password *" error={errs.password}>
          <Password value={f.password} onChange={set('password')} autoComplete="new-password" />
        </Field>
        <Field label="Confirm password *" error={errs.confirm}>
          <Password value={f.confirm} onChange={set('confirm')} autoComplete="new-password" placeholder="Confirm password" />
        </Field>
        {top && <p className="login-err wide">{top}</p>}
        <button className="btn btn-blue login-btn wide" disabled={busy}>
          {busy ? 'Creating account...' : 'Sign up'}
        </button>
      </form>
      <p className="auth-foot">
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </Shell>
  );
}

/** /forgot-password: asks for the email and sends a reset link. */
export function ForgotPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) return setErr('Enter a valid email');
    setBusy(true);
    setErr('');
    try {
      if (USE_API) await api.auth.forgotPassword(email.trim());
      setSent(true);
    } catch (e2) {
      setErr(e2.status === 404 ? 'Password reset is not available yet.' : e2.message || 'Could not send the reset link');
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Shell title="Check your email" sub={`If an account exists for ${email.trim()}, we have sent a link to reset your password.`}>
        <Link className="btn btn-blue login-btn auth-link-btn" to="/login">
          Back to login
        </Link>
      </Shell>
    );
  }
  return (
    <Shell title="Forgot your password?" sub="Enter your email and we will send you a link to reset it.">
      <form className="auth-form" onSubmit={submit} noValidate>
        <Field label="Email">
          <input className="inputs" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="Email" />
        </Field>
        {err && <p className="login-err">{err}</p>}
        <button className="btn btn-blue login-btn" disabled={busy}>
          {busy ? 'Sending...' : 'Send reset link'}
        </button>
      </form>
      <p className="auth-foot">
        <Link to="/login">Back to login</Link>
      </p>
    </Shell>
  );
}

/** /reset-password?token=...: the page the email link opens. */
export function ResetPage() {
  const [sp] = useSearchParams();
  const token = sp.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (password.length < 8) return setErr('Use at least 8 characters');
    if (password !== confirm) return setErr('Passwords do not match');
    setBusy(true);
    setErr('');
    try {
      await api.auth.resetPassword({ token, password });
      setDone(true);
    } catch (e2) {
      setErr(e2.status === 404 ? 'Password reset is not available yet.' : e2.message || 'This link is invalid or has expired');
    } finally {
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <Shell title="Link not valid" sub="This reset link is missing or has expired.">
        <Link className="btn btn-blue login-btn auth-link-btn" to="/forgot-password">
          Request a new link
        </Link>
      </Shell>
    );
  }
  if (done) {
    return (
      <Shell title="Password changed" sub="You can now log in with your new password.">
        <Link className="btn btn-blue login-btn auth-link-btn" to="/login">
          Go to login
        </Link>
      </Shell>
    );
  }
  return (
    <Shell title="Choose a new password">
      <form className="auth-form" onSubmit={submit} noValidate>
        <Field label="New password">
          <Password value={password} onChange={setPassword} autoComplete="new-password" placeholder="New password" />
        </Field>
        <Field label="Confirm password">
          <Password value={confirm} onChange={setConfirm} autoComplete="new-password" placeholder="Confirm password" />
        </Field>
        {err && <p className="login-err">{err}</p>}
        <button className="btn btn-blue login-btn" disabled={busy}>
          {busy ? 'Saving...' : 'Change password'}
        </button>
      </form>
    </Shell>
  );
}
