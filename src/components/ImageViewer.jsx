import { useEffect, useState } from 'react';
import Icon from './Icon';

/** Facebook style: single image shown at full width / natural ratio, 2-3 in a grid; click opens lightbox. */
export default function ImageViewer({ images }) {
  const [open, setOpen] = useState(null);
  const n = images.length;

  return (
    <>
      <div className={`imgs imgs-${Math.min(n, 3)}`}>
        {images.slice(0, 3).map((im, i) => (
          <button key={im.src} className="img-btn" onClick={() => setOpen(i)} aria-label="Open photo">
            <img src={im.src} alt="" loading="lazy" style={n === 1 ? { aspectRatio: `${im.w} / ${im.h}` } : undefined} />
          </button>
        ))}
      </div>
      {open !== null && <Lightbox images={images} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function Lightbox({ images, start, onClose }) {
  const [i, setI] = useState(start);
  const [zoom, setZoom] = useState(false);
  const n = images.length;
  const go = (d) => (setZoom(false), setI((x) => (x + d + n) % n));

  useEffect(() => {
    const k = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', k);
      document.body.style.overflow = '';
    };
  }, []);

  return (
    <div className="lb" onClick={onClose}>
      <button className="lb-x" onClick={onClose} aria-label="Close">
        <Icon name="close" size={26} />
      </button>
      {n > 1 && (
        <>
          <button className="lb-nav lb-l" onClick={(e) => (e.stopPropagation(), go(-1))} aria-label="Previous">
            <Icon name="left" size={28} />
          </button>
          <button className="lb-nav lb-r" onClick={(e) => (e.stopPropagation(), go(1))} aria-label="Next">
            <Icon name="right" size={28} />
          </button>
        </>
      )}
      <div className={`lb-stage ${zoom ? 'zoomed' : ''}`} onClick={(e) => e.stopPropagation()}>
        <img src={images[i].src} alt="" onClick={() => setZoom((z) => !z)} />
      </div>
      <div className="lb-count">
        {i + 1} / {n} · click image to {zoom ? 'fit' : 'zoom'}
      </div>
    </div>
  );
}
