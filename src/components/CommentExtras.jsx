import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import GifPicker from './GifPicker';
import { useApp } from '../store';
import { USE_API } from '../api/config';
import * as api from '../api/services';

const EMOJIS = ('😀 😃 😄 😁 😆 😅 😂 🤣 😊 🙂 😉 😍 🥰 😘 😋 😎 🤩 🥳 😏 😌 😴 🤔 🤗 🤭 😐 🙄 😮 😲 🥺 😢 😭 😤 ' +
  '😡 🤯 😱 🥵 🥶 🤢 🤮 🤒 👍 👎 👏 🙌 🙏 🤝 💪 ✌️ 👌 🤞 👋 🫶 ❤️ 🧡 💛 💚 💙 💜 🖤 💔 💯 🔥 ✨ 🎉 ' +
  '🎂 🎁 🌹 🌞 🌍 ⚽ 🏆 🎵 🎬 📷 ☕ 🍕 🇬🇭 👀 💀 🤡').split(' ');

const MAX_MB = 10;

// A KLIPY GIF has no place in the API's `gif` field, so its link travels inside the comment text and is shown as a GIF.
const KLIPY_LINK = /https:\/\/(?:[\w-]+\.)*klipy\.(?:com|co)\/\S+/i;
export const klipyLink = (url) => /^https:\/\/(?:[\w-]+\.)*klipy\.(?:com|co)\//i.test(url || '');
/** Splits a comment text into the words and the KLIPY GIF (if it carries one). */
export function splitKlipy(body) {
  const m = KLIPY_LINK.exec(body || '');
  if (!m) return { text: body || '', gif: null };
  return { text: (body.slice(0, m.index) + body.slice(m.index + m[0].length)).trim(), gif: { source: 'klipy', url: m[0], title: 'GIF' } };
}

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
    if (!USE_API) return onGif({ source: 'upload', url: URL.createObjectURL(f) }); // demo: the file stays in the browser
    setBusy(true);
    try {
      const media = await api.uploadMedia(f, { mediaType: 'image' });
      await api.waitReady(media);
      onGif({ source: 'upload', mediaId: media.id, url: media.fileUrl });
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
      <button
        type="button"
        className="cx-btn cx-gif"
        aria-label="Add GIF"
        disabled={busy}
        onClick={() => (USE_API ? setOpen((o) => (o === 'gif' ? null : 'gif')) : file.current?.click())}
      >
        {busy ? '...' : 'GIF'}
      </button>
      <input ref={file} type="file" accept="image/gif" hidden onChange={pick} />
      {open === 'gif' && (
        <GifPicker onPick={(g) => (onGif(g), setOpen(null))} />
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

/** A GIF under a comment. GIPHY gives a much smaller looping MP4 of the same GIF: use it when there is one. */
export function GifImage({ gif, onRemove }) {
  return (
    <span className="cx-img">
      {gif.mp4Url ? (
        <video src={gif.mp4Url} poster={gif.stillUrl || undefined} aria-label={gif.title || 'GIF'} autoPlay loop muted playsInline />
      ) : (
        <img src={gif.url} alt={gif.title || 'GIF'} loading="lazy" />
      )}
      {onRemove && (
        <button type="button" aria-label="Remove GIF" onClick={onRemove}>
          <Icon name="close" size={14} />
        </button>
      )}
    </span>
  );
}
