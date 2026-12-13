import { useRef, useState } from 'react';
import Icon, { Avatar } from './Icon';
import CameraModal from './CameraModal';
import MentionField, { mentionIds } from './Mention';
import { directory } from '../data/mock';
import { USE_API } from '../api/config';
import * as api from '../api/services';
import { useApp } from '../store';
import { useKnownAuthors } from '../services/search';

const KINDS = {
  video: { label: 'Video', icon: 'video', accept: 'video/*', multiple: false },
  picture: { label: 'Picture', icon: 'image', accept: 'image/*', multiple: true },
  script: { label: 'Scripts', icon: 'doc', accept: '.pdf,.docx', multiple: false },
};

const size = (b) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const dims = (url) =>
  new Promise((res) => {
    const i = new Image();
    i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight });
    i.onerror = () => res({ w: 1200, h: 900 });
    i.src = url;
  });

/** width / height / duration the API stores next to an upload */
async function mediaMeta(item, mediaType) {
  if (mediaType === 'image') return item.w ? { width: item.w, height: item.h } : dims(item.url).then((d) => ({ width: d.w, height: d.h }));
  if (mediaType === 'video') {
    return new Promise((res) => {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () => res({ width: v.videoWidth, height: v.videoHeight, durationSeconds: isFinite(v.duration) ? v.duration : undefined });
      v.onerror = () => res({});
      v.src = item.url;
    });
  }
  return {};
}

export default function Composer({ onPosted }) {
  const app = useApp();
  const [visibility, setVisibility] = useState('public');
  const [busy, setBusy] = useState(null); // upload progress while publishing: { i, n, p }
  const { text, kind, items } = app.draft;
  const patch = (p) => app.setDraft((d) => ({ ...d, ...p }));
  const [open, setOpen] = useState(items.length > 0 || !!text);
  const input = useRef(null);
  const authors = useKnownAuthors({ fetch: !app.isGuest });
  const mentionUsers = USE_API ? [...new Map([...app.subProfiles, ...authors].filter((u) => u.id !== app.me.id).map((u) => [u.id, u])).values()] : directory;

  const [chooser, setChooser] = useState(null); // 'video' | 'picture': camera or upload?
  const [camera, setCamera] = useState(null); // the webcam window, on computers
  const shot = useRef(null); // file input that opens the phone's own camera

  const upload = (k) => {
    setChooser(null);
    patch({ kind: k });
    setOpen(true);
    setTimeout(() => input.current?.click(), 0);
  };
  const pick = (k) => (k === 'script' ? upload(k) : setChooser((c) => (c === k ? null : k)));
  const useCamera = (k) => {
    setChooser(null);
    setOpen(true);
    // phones and tablets have a camera app of their own; computers get the webcam window
    if (window.matchMedia('(pointer: coarse)').matches || !navigator.mediaDevices?.getUserMedia) {
      shot.current.accept = KINDS[k].accept;
      shot.current.dataset.kind = k;
      shot.current.click();
    } else setCamera(k);
  };
  const onShot = (e) => {
    const f = [...e.target.files];
    const k = e.target.dataset.kind;
    e.target.value = '';
    if (f.length) ingest(f, k);
  };

  const ingest = (f, k) => {
    if (k === 'script' && !f.every((x) => /\.(pdf|docx)$/i.test(x.name))) {
      app.notify('Scripts must be a PDF or DOCX file');
      return;
    }
    const added = f.map((file) => ({ id: `f${Date.now()}${Math.random().toString(36).slice(2, 7)}`, file, url: URL.createObjectURL(file) }));
    app.setDraft((d) => ({
      ...d,
      kind: k,
      // adding more pictures appends; any other change of kind replaces what was attached
      items: KINDS[k].multiple && d.kind === k ? [...d.items, ...added] : added,
    }));
    setOpen(true);
  };

  const onFiles = (e) => {
    const f = [...e.target.files];
    e.target.value = '';
    if (f.length) ingest(f, kind);
  };

  // drag & drop: the kind is worked out from the dropped file(s)
  const [over, setOver] = useState(false);
  const onDrop = (e) => {
    e.preventDefault();
    setOver(false);
    const f = [...e.dataTransfer.files];
    if (!f.length) return;
    const first = f[0];
    if (first.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/i.test(first.name)) ingest([first], 'video');
    else if (first.type.startsWith('image/')) ingest(f.filter((x) => x.type.startsWith('image/')), 'picture');
    else if (/\.(pdf|docx)$/i.test(first.name)) ingest([first], 'script');
    else app.notify('Drop a video, picture, PDF or DOCX file');
  };

  const remove = (id) => app.setDraft((d) => ({ ...d, items: d.items.filter((i) => i.id !== id) }));

  const reset = () => {
    app.setDraft({ text: '', kind: null, items: [] });
    setOpen(false);
  };

  const submitApi = async () => {
    if (!items.length) return app.notify('Add a video, picture or script to post.');
    const mediaType = kind === 'video' ? 'video' : kind === 'picture' ? 'image' : 'document';
    const max = api.LIMITS_MB[mediaType];
    const big = items.find((i) => i.file.size > max * 1024 * 1024);
    if (big) return app.notify(`"${big.file.name}" is larger than the ${max} MB limit for this type.`);
    setBusy({ i: 0, n: items.length, p: 0 });
    try {
      const attachments = [];
      for (let i = 0; i < items.length; i++) {
        const meta = await mediaMeta(items[i], mediaType);
        const media = await api.uploadMedia(items[i].file, { mediaType, ...meta }, (p) => setBusy({ i, n: items.length, p }));
        await api.waitReady(media);
        attachments.push({ mediaId: media.id, sortOrder: i });
      }
      const post = await api.createPost({
        caption: text.trim() || undefined,
        mentions: mentionIds(text, mentionUsers).length ? mentionIds(text, mentionUsers) : undefined,
        visibility,
        attachments,
        idempotencyKey: crypto.randomUUID(),
      });
      app.addPost(post);
      onPosted?.(post);
      app.setDraft({ text: '', kind: null, items: [] });
      setOpen(false);
    } catch (e) {
      app.notify(e.message || 'Could not publish the post');
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    if (USE_API) return submitApi();
    if (!text.trim() && !items.length) return;
    const base = {
      id: `me-${Date.now()}`,
      creator: app.me,
      text: text.trim(),
      createdAt: Date.now(),
      likes: 0,
      comments: 0,
      commentList: [],
    };
    const title = text.trim().split('\n')[0].slice(0, 80) || items[0]?.file.name || 'New post';
    let post;
    if (!items.length) post = { ...base, type: 'text', title, media: null };
    else if (kind === 'video') post = { ...base, type: 'video', title, media: { src: items[0].url } };
    else if (kind === 'picture') {
      const images = await Promise.all(items.map(async (i) => ({ src: i.url, ...(i.w ? { w: i.w, h: i.h } : await dims(i.url)) })));
      post = { ...base, type: 'picture', title, media: { images } };
    } else {
      const f = items[0].file;
      post = { ...base, type: 'script', title, media: { src: items[0].url, kind: /\.pdf$/i.test(f.name) ? 'pdf' : 'docx', name: f.name } };
    }
    app.addPost(post);
    onPosted?.(post);
    app.setDraft({ text: '', kind: null, items: [] }); // blob urls stay alive: the post uses them
    setOpen(false);
  };

  if (app.isGuest) {
    return (
      <div className="card composer">
        <div className="composer-top">
          <Avatar who={app.me} size={40} />
          <button className="btn btn-blue" onClick={() => app.ask('create a post')}>
            Sign in to create a post
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`card composer ${over ? 'drop' : ''}`}
      onDragEnter={(e) => (e.preventDefault(), setOver(true))}
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setOver(false)}
      onDrop={onDrop}
    >
      {over && <div className="drop-hint">Drop your video, picture or script here</div>}
      <div className="composer-top">
        <Avatar who={app.me} size={40} />
        <MentionField
          multiline
          placement="below"
          users={mentionUsers}
          rows={open ? 3 : 1}
          placeholder="Create a post... (type @ to tag someone)"
          value={text}
          onFocus={() => setOpen(true)}
          onChange={(v) => patch({ text: v })}
        />
      </div>

      {items.length > 0 && kind === 'picture' && (
        <div className={`prev prev-${Math.min(items.length, 3)}`}>
          {items.map((i) => (
            <div key={i.id} className="prev-i">
              <img src={i.url} alt="" />
              <div className="prev-act">
                <button className="icon-btn" onClick={() => remove(i.id)} aria-label="Remove">
                  <Icon name="close" size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {items.length > 0 && kind === 'video' && (
        <div className="prev-video">
          <video src={items[0].url} controls preload="metadata" />
          <button className="icon-btn prev-x" onClick={() => remove(items[0].id)} aria-label="Remove">
            <Icon name="close" size={18} />
          </button>
        </div>
      )}
      {items.length > 0 && kind === 'script' && (
        <div className="prev-doc">
          <Icon name="doc" size={30} />
          <div className="grow">
            <b>{items[0].file.name}</b>
            <div className="muted small">
              {/\.pdf$/i.test(items[0].file.name) ? 'PDF' : 'Word document'} · {size(items[0].file.size)} · will show as a slider
            </div>
          </div>
          <button className="icon-btn" onClick={() => remove(items[0].id)} aria-label="Remove">
            <Icon name="close" size={18} />
          </button>
        </div>
      )}

      <div className="composer-bar">
        {Object.entries(KINDS).map(([k, v]) => (
          <button key={k} className={`pill ${kind === k ? 'on' : ''}`} onClick={() => pick(k)}>
            <Icon name={v.icon} size={18} /> {v.label}
          </button>
        ))}
        {chooser && (
          <div className="share-pop cam-choose">
            <button type="button" onClick={() => useCamera(chooser)}>
              <Icon name={chooser === 'video' ? 'video' : 'image'} size={18} /> {chooser === 'video' ? 'Record video' : 'Take photo'}
            </button>
            <button type="button" onClick={() => upload(chooser)}>
              <Icon name="doc" size={18} /> Upload from device
            </button>
          </div>
        )}
        <span className="grow" />
        {open && (
          <button className="btn btn-ghost" onClick={reset}>
            Cancel
          </button>
        )}
        {USE_API && (
          <select className="vis" value={visibility} onChange={(e) => setVisibility(e.target.value)} disabled={!!busy} aria-label="Who can see this post">
            <option value="public">Public</option>
            <option value="followers">Followers only</option>
          </select>
        )}
        <button className="btn btn-yellow" disabled={!!busy || (USE_API ? !items.length : !text.trim() && !items.length)} onClick={submit}>
          {busy ? `Uploading ${busy.i + 1}/${busy.n} · ${Math.round(busy.p * 100)}%` : 'Post'}
        </button>
      </div>
      <input
        ref={input}
        type="file"
        hidden
        accept={kind ? KINDS[kind].accept : undefined}
        multiple={kind ? KINDS[kind].multiple : false}
        onChange={onFiles}
      />
      <input ref={shot} type="file" hidden capture="environment" onChange={onShot} />
      {camera && <CameraModal mode={camera} onCapture={(file) => (setCamera(null), ingest([file], camera))} onClose={() => setCamera(null)} />}
    </div>
  );
}
