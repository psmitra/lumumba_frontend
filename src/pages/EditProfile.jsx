import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon, { Avatar } from '../components/Icon';
import { useAuth } from '../auth';
import { useApp } from '../store';
import { USE_API } from '../api/config';
import * as api from '../api/services';
import { COUNTRIES } from '../data/countries';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_MB = 5;

const dims = (url) =>
  new Promise((res) => {
    const i = new Image();
    i.onload = () => res({ width: i.naturalWidth, height: i.naturalHeight });
    i.onerror = () => res({});
    i.src = url;
  });

/** /settings/profile: change photo, name, email, phone and country. The username is fixed. */
export default function EditProfile() {
  const { me, setMe } = useAuth();
  const { notify } = useApp();
  const [f, setF] = useState({ name: me.name || '', email: me.email || '', phone: me.phone || '', country: me.countryId || '' });
  const [photo, setPhoto] = useState(null); // { file, url } picked but not saved yet
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  // fields the API returns later than the first render (my profile loads after sign-in)
  useEffect(() => {
    setF({ name: me.name || '', email: me.email || '', phone: me.phone || '', country: me.countryId || '' });
  }, [me.id]); // eslint-disable-line

  useEffect(() => () => photo && URL.revokeObjectURL(photo.url), [photo]);

  const pick = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return notify('Choose an image file');
    if (file.size > MAX_MB * 1024 * 1024) return notify(`The photo must be smaller than ${MAX_MB} MB`);
    setPhoto({ file, url: URL.createObjectURL(file) });
  };

  const save = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (!f.name.trim()) e.name = 'Enter your name';
    if (f.email && !EMAIL.test(f.email.trim())) e.email = 'Enter a valid email';
    if (f.phone && f.phone.replace(/\D/g, '').length < 7) e.phone = 'Enter a valid phone number';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      let next;
      if (USE_API) {
        const body = { displayName: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), countryId: f.country || undefined };
        if (photo) {
          const m = await api.uploadMedia(photo.file, { mediaType: 'image', ...(await dims(photo.url)) });
          await api.waitReady(m);
          body.avatarMediaId = m.id;
        }
        next = await api.updateMe(body);
      } else {
        // demo mode: no server, keep the change in memory
        next = { ...me, name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), countryId: f.country, ...(photo ? { avatarUrl: photo.url } : {}) };
      }
      setMe({ ...me, ...next });
      setPhoto(null);
      notify('Profile saved');
    } catch (e2) {
      const d = e2.details?.[0];
      if (d?.field) setErrs({ [d.field === 'displayName' ? 'name' : d.field === 'countryId' ? 'country' : d.field]: d.message });
      notify(e2.status === 404 || e2.status === 405 ? 'Saving the profile is not available yet.' : e2.message || 'Could not save your profile');
    } finally {
      setBusy(false);
    }
  };

  const shown = photo ? { ...me, avatarUrl: photo.url } : me;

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
            {photo && (
              <button type="button" className="btn btn-ghost" onClick={() => setPhoto(null)}>
                Undo
              </button>
            )}
            <p className="muted small">JPG or PNG, up to {MAX_MB} MB.</p>
          </div>
          <input ref={input} type="file" accept="image/*" hidden onChange={pick} />
        </div>

        <label className="fld">
          <span>Full name</span>
          <input className="inputs" value={f.name} onChange={set('name')} autoComplete="name" />
          {errs.name && <em className="fld-err">{errs.name}</em>}
        </label>
        <label className="fld">
          <span>Username</span>
          <input className="inputs" value={me.username || me.handle || ''} disabled readOnly />
          <small className="muted">Your username cannot be changed.</small>
        </label>
        <label className="fld">
          <span>Email</span>
          <input className="inputs" type="email" value={f.email} onChange={set('email')} autoComplete="email" />
          {errs.email && <em className="fld-err">{errs.email}</em>}
        </label>
        <label className="fld">
          <span>Phone</span>
          <input className="inputs" type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" />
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
          {errs.country && <em className="fld-err">{errs.country}</em>}
        </label>

        <div className="ep-actions">
          <Link to="/creator/me" className="btn btn-ghost auth-link-btn">
            Cancel
          </Link>
          <button className="btn btn-blue" disabled={busy}>
            {busy ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </form>
    </>
  );
}
