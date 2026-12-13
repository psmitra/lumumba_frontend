import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';

// mp4 first: it plays everywhere; webm is what older Chrome / Firefox can record
const VIDEO_TYPES = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Webcam window: takes a photo (mode "picture") or records a clip (mode "video") and hands back a File. */
export default function CameraModal({ mode, onCapture, onClose }) {
  const view = useRef(null);
  const stream = useRef(null);
  const rec = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(null); // null = not recording

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: mode === 'video' });
        if (dead) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        view.current.srcObject = s;
        setReady(true);
      } catch (e) {
        if (!dead) setError(e?.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in the browser, then try again.' : 'No camera could be opened.');
      }
    })();
    return () => {
      dead = true;
      if (rec.current?.state === 'recording') {
        rec.current.onstop = null; // closed while recording: throw the clip away
        rec.current.stop();
      }
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, [mode]);

  const recording = seconds !== null;
  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  const snap = () => {
    const v = view.current;
    if (!v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob((b) => b && onCapture(new File([b], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' })), 'image/jpeg', 0.92);
  };

  const record = () => {
    if (rec.current?.state === 'recording') return rec.current.stop();
    if (!window.MediaRecorder) return setError('This browser cannot record video. Upload a video instead.');
    const wanted = VIDEO_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(stream.current, wanted ? { mimeType: wanted } : undefined);
    const parts = [];
    r.ondataavailable = (e) => e.data.size && parts.push(e.data);
    r.onstop = () => {
      const type = (r.mimeType || wanted || 'video/webm').split(';')[0]; // the API wants the plain type
      onCapture(new File(parts, `video-${Date.now()}.${type === 'video/mp4' ? 'mp4' : 'webm'}`, { type }));
    };
    rec.current = r;
    r.start(1000);
    setSeconds(0);
  };

  return createPortal(
    <div className="cam" role="dialog" aria-modal="true" aria-label={mode === 'video' ? 'Record a video' : 'Take a photo'}>
      <div className="cam-box">
        <div className="cam-head">
          <b>{mode === 'video' ? 'Record a video' : 'Take a photo'}</b>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close camera">
            <Icon name="close" size={18} />
          </button>
        </div>
        {error ? <p className="cam-error">{error}</p> : <video ref={view} autoPlay playsInline muted />}
        {!error && (
          <button type="button" className={`btn ${recording ? 'cam-stop' : 'btn-blue'}`} disabled={!ready} onClick={mode === 'video' ? record : snap}>
            {mode !== 'video' ? 'Take photo' : recording ? `Stop (${clock(seconds)})` : 'Start recording'}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
