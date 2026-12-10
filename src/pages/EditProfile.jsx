import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon, { Avatar } from '../components/Icon';
import CropPhoto from '../components/CropPhoto';
import { useAuth } from '../auth';
import { useApp } from '../store';
import { USE_API } from '../api/config';
import * as api from '../api/services';
import { COUNTRIES } from '../data/countries';

const MAX_MB = 5;
const digits = (v) => v.replace(/\D/g, '');
const EMPTY = { first: '', last: '', email: '', phone: '', country: '', street: '', postal: '' };

const fromAccount = (a) => ({
  first: a.firstName || '',
  last: a.lastName || '',
  email: a.email || '',
  phone: a.phone || '',
  country: a.countryId != null ? String(a.countryId) : '',
  street: a.streetAddress || '',
  postal: a.postalCode || '',
});

/**
 * /settings/profile: change photo, name, phone, country and address.
 * The data is the GhanaWorks account (GET/PATCH /auth/account). The email and the username cannot be changed.
 */
export default function EditProfile() {
  const { me, setMe, logout } = useAuth();
  const { notify } = useApp();
  const [f, setF] = useState(EMPTY);
  const [loading, setLoading] = useState(USE_API);
  const [photo, setPhoto] = useState(null); // { file, url } picked but not saved yet
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [noPhoto, setNoPhoto] = useState(false); // remove the current photo when saving
  const input = useRef(null);
  const [cropping, setCropping] = useState(null); // object URL of the picked file, open in the crop popup
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  useEffect(() => {
    if (!USE_API) return setF({ ...EMPTY, first: me.name || '', email: me.email || '', country: me.countryId || '' });
    let dead = false;
    api
      .getAccount()
      .then((a) => !dead && setF(fromAccount(a)))
      .catch((e) => !dead && notify(e.message || 'Could not load your account'))
      .finally(() => !dead && setLoading(false));
    return () => {
      dead = true;
    };
  }, []); // eslint-disable-line

  useEffect(() => () => USE_API && photo && URL.revokeObjectURL(photo.url), [photo]);

  const pick = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return notify('Choose an image file');
    if (file.size > MAX_MB * 1024 * 1024) return notify(`The photo must be smaller than ${MAX_MB} MB`);
    setCropping(URL.createObjectURL(file));
    setNoPhoto(false);
  };
  const closeCrop = () => {
    URL.revokeObjectURL(cropping);
    setCropping(null);
  };
  const cropped = (blob) => {
    setPhoto({ file: new File([blob], 'profile.jpg', { type: 'image/jpeg' }), url: URL.createObjectURL(blob) });
    closeCrop();
  };

  const save = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (!f.first.trim()) e.firstName = 'Enter your first name';
    if (!f.last.trim()) e.lastName = 'Enter your last name';
    if (f.phone && (digits(f.phone).length < 6 || digits(f.phone).length > 20)) e.phone = 'Digits only, 6 to 20 (with country code)';
    if (f.postal && digits(f.postal) !== f.postal.trim()) e.postalCode = 'Digits only';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      if (USE_API) {
        if (photo) await api.setAvatar(photo.file);
        else if (noPhoto && me.avatarUrl) await api.removeAvatar();
        const body = {
          firstName: f.first.trim(),
          lastName: f.last.trim(),
          phone: digits(f.phone) || undefined,
          countryId: f.country ? Number(f.country) : undefined,
          streetAddress: f.street.trim() || undefined,
          postalCode: f.postal.trim() || undefined,
        };
        const a = await api.updateAccount(body);
        setF(fromAccount(a));
        // the social profile (name shown on posts) follows the account
        try {
          setMe({ ...me, ...(await api.auth.me()) });
          setPhoto(null);
          setNoPhoto(false);
        } catch {
          setMe({ ...me, name: a.name || `${a.firstName} ${a.lastName}` });
        }
      } else {
        // demo mode: no server, keep the change in memory
        setMe({ ...me, name: `${f.first} ${f.last}`.trim(), email: f.email, countryId: f.country, ...(photo ? { avatarUrl: photo.url } : {}) });
      }
      notify('Profile saved');
    } catch (e2) {
      const fe = api.fieldErrors(e2);
      setErrs(fe);
      notify(
        e2.status === 403
          ? 'Please log out and log in again, then save.'
          : Object.keys(fe).length
            ? 'Please fix the highlighted fields.'
            : e2.message || 'Could not save your profile',
      );
    } finally {
      setBusy(false);
    }
  };

  const shown = photo ? { ...me, avatarUrl: photo.url } : noPhoto ? { ...me, avatarUrl: null } : me;

  return (
    <>
      <Link to="/creator/me" className="back">
        <Icon name="left" size={16} /> Back to profile
      </Link>
      <form className="card pad-card ep" onSubmit={save} noValidate>
        <h2 className="page-title">Edit profile</h2>

        <div className="ep-photo">
          <Avatar who={shown} size={92} />
          <div>
            <button type="button" className="btn btn-ghost" onClick={() => input.current?.click()}>
              Change photo
            </button>
            {(photo || noPhoto) && (
              <button type="button" className="btn btn-ghost" onClick={() => (setPhoto(null), setNoPhoto(false))}>
                Undo
              </button>
            )}
            {!photo && !noPhoto && me.avatarUrl && (
              <button type="button" className="btn btn-ghost" onClick={() => setNoPhoto(true)}>
                Remove photo
              </button>
            )}
            <p className="muted small">JPG or PNG, up to {MAX_MB} MB.</p>
          </div>
          <input ref={input} type="file" accept="image/*" hidden onChange={pick} />
        </div>

        <fieldset className="ep-set" disabled={loading}>
          <div className="ep-two">
            <label className="fld">
              <span>First name</span>
              <input className="inputs" value={f.first} onChange={set('first')} autoComplete="given-name" />
              {errs.firstName && <em className="fld-err">{errs.firstName}</em>}
            </label>
            <label className="fld">
              <span>Last name</span>
              <input className="inputs" value={f.last} onChange={set('last')} autoComplete="family-name" />
              {errs.lastName && <em className="fld-err">{errs.lastName}</em>}
            </label>
          </div>
          <label className="fld">
            <span>Username</span>
            <input className="inputs" value={me.username || me.handle || ''} disabled readOnly />
            <small className="muted">Your username cannot be changed.</small>
          </label>
          <label className="fld">
            <span>Email</span>
            <input className="inputs" type="email" value={f.email} disabled readOnly />
            <small className="muted">Your email cannot be changed here.</small>
          </label>
          <label className="fld">
            <span>Phone</span>
            <input className="inputs" type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" placeholder="e.g. 233201234567" />
            {errs.phone && <em className="fld-err">{errs.phone}</em>}
          </label>
          <label className="fld">
            <span>Country</span>
            <select className="inputs" value={f.country} onChange={set('country')}>
              <option value="">Select Country</option>
              {COUNTRIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {errs.countryId && <em className="fld-err">{errs.countryId}</em>}
          </label>
          <label className="fld">
            <span>Street address</span>
            <input className="inputs" value={f.street} onChange={set('street')} autoComplete="street-address" />
            {errs.streetAddress && <em className="fld-err">{errs.streetAddress}</em>}
          </label>
          <label className="fld">
            <span>Postal code</span>
            <input className="inputs" value={f.postal} onChange={set('postal')} autoComplete="postal-code" inputMode="numeric" />
            {errs.postalCode && <em className="fld-err">{errs.postalCode}</em>}
          </label>
        </fieldset>

        <div className="ep-actions">
          <button type="button" className="btn btn-ghost mob-only" onClick={logout}>
            Log out
          </button>
          <span className="grow" />
          <Link to="/creator/me" className="btn btn-ghost auth-link-btn">
            Cancel
          </Link>
          <button className="btn btn-blue" disabled={busy || loading}>
            {busy ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </form>
      {cropping && (
        <CropPhoto
          src={cropping}
          onDone={cropped}
          onCancel={closeCrop}
          onBroken={() => (closeCrop(), notify('This image cannot be opened. Try a JPG or PNG.'))}
        />
      )}
    </>
  );
}
