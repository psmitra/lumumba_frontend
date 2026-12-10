import { useRef, useState } from 'react';

const OUT = 800; // size of the saved square photo
const BOX = Math.min(280, window.innerWidth - 64); // size of the crop area on screen
const MAX_ZOOM = 4;

/**
 * Facebook style crop popup: drag the picture, zoom with the slider; what is inside the circle is kept.
 * onDone(blob) gets a square JPEG.
 */
export default function CropPhoto({ src, onDone, onCancel, onBroken }) {
  const img = useRef(null);
  const drag = useRef(null);
  const [size, setSize] = useState(null); // natural size of the picture
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // top left corner of the picture inside the box

  const scale = size ? (BOX / Math.min(size.w, size.h)) * zoom : 1;
  const clamp = (p, s) => ({
    x: Math.min(0, Math.max(BOX - size.w * s, p.x)),
    y: Math.min(0, Math.max(BOX - size.h * s, p.y)),
  });

  const loaded = (e) => {
    const { naturalWidth: w, naturalHeight: h } = e.target;
    const s = BOX / Math.min(w, h);
    setSize({ w, h });
    setPos({ x: (BOX - w * s) / 2, y: (BOX - h * s) / 2 }); // start in the middle
  };

  // zoom around the middle of the box
  const changeZoom = (z) => {
    const next = Math.min(MAX_ZOOM, Math.max(1, z));
    const s = (BOX / Math.min(size.w, size.h)) * next;
    const k = s / scale;
    setPos((p) => clamp({ x: BOX / 2 - (BOX / 2 - p.x) * k, y: BOX / 2 - (BOX / 2 - p.y) * k }, s));
    setZoom(next);
  };

  const down = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
  };
  const move = (e) => drag.current && size && setPos(clamp({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y }, scale));
  const up = () => (drag.current = null);
  const keys = (e) => {
    const step = { ArrowLeft: [10, 0], ArrowRight: [-10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key];
    if (!step || !size) return;
    e.preventDefault();
    setPos((p) => clamp({ x: p.x + step[0], y: p.y + step[1] }, scale));
  };

  const done = () => {
    const c = document.createElement('canvas');
    c.width = c.height = OUT;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; // see-through PNGs would turn black in a JPEG
    g.fillRect(0, 0, OUT, OUT);
    g.drawImage(img.current, -pos.x / scale, -pos.y / scale, BOX / scale, BOX / scale, 0, 0, OUT, OUT);
    c.toBlob((blob) => blob && onDone(blob), 'image/jpeg', 0.9);
  };

  return (
    <div className="modal-bg">
      <div className="modal crop" role="dialog" aria-label="Crop photo">
        <header>
          <b>Crop photo</b>
        </header>
        <div
          className="crop-box"
          style={{ width: BOX, height: BOX }}
          tabIndex={0}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={keys}
          onWheel={(e) => size && changeZoom(zoom - e.deltaY / 500)}
        >
          <img
            ref={img}
            src={src}
            alt=""
            draggable={false}
            onLoad={loaded}
            onError={onBroken}
            style={size ? { width: size.w * scale, height: size.h * scale, left: pos.x, top: pos.y } : { visibility: 'hidden' }}
          />
          <span className="crop-ring" />
        </div>
        <p className="muted small">Drag to move the photo.</p>
        <label className="crop-zoom">
          <span>Zoom</span>
          <input type="range" min="1" max={MAX_ZOOM} step="0.01" value={zoom} disabled={!size} onChange={(e) => changeZoom(+e.target.value)} />
        </label>
        <div className="crop-btns">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn btn-blue" disabled={!size} onClick={done}>
            Apply
          </button>
        </div>
      </div>
    </div>
  );
}
