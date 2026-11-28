import { useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import ImageEditor from '../components/ImageEditor';
import VideoEditor from '../components/VideoEditor';
import { useApp } from '../store';

/** Route /edit/:id - edits one attached picture or video of the post being composed, then returns to the feed. */
export default function EditPhoto() {
  const { id } = useParams();
  const nav = useNavigate();
  const { state } = useLocation();
  const { draft, setDraft } = useApp();
  const back = state?.from || '/';
  const item = draft.items.find((i) => i.id === id);

  useEffect(() => {
    if (!item) nav(back, { replace: true });
  }, [item, nav, back]);
  if (!item) return null;

  const isVideo = item.file.type.startsWith('video/') || draft.kind === 'video';

  // blob === null means "nothing changed"
  const done = (blob, w, h) => {
    if (!blob) return nav(back);
    const ext = isVideo ? 'webm' : 'jpg';
    const file = new File([blob], item.file.name.replace(/\.\w+$/, '') + `-edited.${ext}`, { type: blob.type });
    const url = URL.createObjectURL(blob);
    setDraft((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, file, url, w, h, edited: true } : i)) }));
    nav(back);
  };

  const Editor = isVideo ? VideoEditor : ImageEditor;
  return <Editor src={item.url} onApply={done} onCancel={() => nav(back)} />;
}
