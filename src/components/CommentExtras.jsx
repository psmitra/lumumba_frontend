import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import GifPicker, { GIPHY_KEY } from './GifPicker';
import { useApp } from '../store';
import { API_URL, USE_API } from '../api/config';
import * as api from '../api/services';

const EMOJIS = ('😀 😃 😄 😁 😆 😅 😂 🤣 😊 🙂 😉 😍 🥰 😘 😋 😎 🤩 🥳 😏 😌 😴 🤔 🤗 🤭 😐 🙄 😮 😲 🥺 😢 😭 😤 ' +
  '😡 🤯 😱 🥵 🥶 🤢 🤮 🤒 👍 👎 👏 🙌 🙏 🤝 💪 ✌️ 👌 🤞 👋 🫶 ❤️ 🧡 💛 💚 💙 💜 🖤 💔 💯 🔥 ✨ 🎉 ' +
  '🎂 🎁 🌹 🌞 🌍 ⚽ 🏆 🎵 🎬 📷 ☕ 🍕 🇬🇭 👀 💀 🤡').split(' ');

/*
 * The comment API only stores text, so a GIF travels as its link inside the comment body.
 * Only links from our own file server (and Giphy / Tenor) are shown as pictures.
 */
const GIF_HOSTS = ['lulumba-staging.2.24.127.129.sslip.io', 'media.tenor.com', 'i.giphy.com', 'media.giphy.com'];
const host = (u) => {
  try {
    return new URL(u, window.location.origin).hostname;
  } catch {
    return '';
  }
};
const trusted = (u) => {
  if (u.startsWith('blob:')) return !USE_API; // demo mode: the file stays in the browser
  const h = host(u);
  return GIF_HOSTS.includes(h) || /^media\d\.giphy\.com$/.test(h) || h.endsWith('.sumduma.com') || (!!API_URL && h === host(API_URL));
};
const isGif = (w) => /^(blob:\S+#\.gif|https?:\/\/\S+\.gif(\?\S*)?)$/i.test(w) && trusted(w);

/** Separates the GIF link (if any) from the words of a comment. */
export function splitGif(body) {
  const gif = (body || '').split(/\s+/).find(isGif);
  return gif ? { text: body.replace(gif, '').trim(), gif } : { text: body, gif: null };
}

const MAX_MB = 10;

/** Emoji and GIF buttons of the comment box. */
export default function CommentExtras({ onEmoji, onGif, busy, setBusy }) {
  const { notify } = useApp();
  const [open, setOpen] = useState(null); // 'emoji' | 'gif'
  const wrap = useRef(null);
  const file = useRef(null);

  useEffect(() => {
    if (!open) return;
    const away = (e) => !wrap.current?.contains(e.target) && setOpen(null);
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  const pick = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.type !== 'image/gif') return notify('Choose a GIF file');
    if (f.size > MAX_MB * 1024 * 1024) return notify(`The GIF must be smaller than ${MAX_MB} MB`);
    if (!USE_API) return onGif(`${URL.createObjectURL(f)}#.gif`);
    setBusy(true);
    try {
      const media = await api.uploadMedia(f, { mediaType: 'image' });
      await api.waitReady(media);
      if (!isGif(media.fileUrl || '')) throw new Error('The server did not return a GIF link');
      onGif(media.fileUrl);
    } catch (err) {
      notify(err.message || 'Could not upload the GIF');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cx" ref={wrap}>
      <button type="button" className="cx-btn" aria-label="Add emoji" aria-expanded={open === 'emoji'} onClick={() => setOpen((o) => (o === 'emoji' ? null : 'emoji'))}>
        <Icon name="smile" size={20} />
      </button>
      <button type="button" className="cx-btn cx-gif" aria-label="Add GIF" disabled={busy}
        onClick={() => (GIPHY_KEY ? setOpen((o) => (o === 'gif' ? null : 'gif')) : file.current?.click())}
      >
        {busy ? '...' : 'GIF'}
      </button>
      <input ref={file} type="file" accept="image/gif" hidden onChange={pick} />
      {open === 'gif' && (
        <GifPicker
          onPick={(url) => (onGif(url), setOpen(null))}
          onUpload={() => (setOpen(null), file.current?.click())}
        />
      )}
      {open === 'emoji' && (
        <div className="cx-pop" onKeyDown={(e) => e.key === 'Escape' && setOpen(null)}>
          {EMOJIS.map((x) => (
            <button type="button" key={x} onClick={() => onEmoji(x)}>
              {x}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function GifImage({ src, onRemove }) {
  return (
    <span className="cx-img">
      <img src={src} alt="GIF" loading="lazy" />
      {onRemove && (
        <button type="button" aria-label="Remove GIF" onClick={onRemove}>
          <Icon name="close" size={14} />
        </button>
      )}
    </span>
  );
}
