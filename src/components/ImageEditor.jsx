import { useEffect, useMemo, useRef, useState } from 'react';
import Icon, { LogoMark } from './Icon';

export const PRESETS = [
  ['none', 'Normal', ''],
  ['vivid', 'Vivid', 'saturate(140%) contrast(110%)'],
  ['drama', 'Drama', 'contrast(130%) saturate(120%) brightness(90%)'],
  ['warm', 'Warm', 'sepia(.3) saturate(130%) hue-rotate(-10deg)'],
  ['cool', 'Cool', 'saturate(110%) hue-rotate(15deg) brightness(105%)'],
  ['fade', 'Fade', 'contrast(85%) brightness(110%) saturate(80%)'],
  ['vintage', 'Vintage', 'sepia(.5) contrast(90%) brightness(110%) saturate(85%)'],
  ['sepia', 'Sepia', 'sepia(.8)'],
  ['bw', 'B&W', 'grayscale(1) contrast(110%)'],
  ['noir', 'Noir', 'grayscale(1) contrast(150%) brightness(90%)'],
];
export const ADJ0 = { brightness: 100, contrast: 100, saturate: 100, hue: 0, blur: 0 };
export const ADJ = [
  ['brightness', 'Brightness', 40, 180, 100],
  ['contrast', 'Contrast', 40, 180, 100],
  ['saturate', 'Saturation', 0, 200, 100],
  ['hue', 'Hue', -180, 180, 0],
  ['blur', 'Blur', 0, 10, 0],
];
export const ASPECTS = [
  ['free', 'Free'],
  ['orig', 'Original'],
  ['1:1', '1:1'],
  ['4:5', '4:5'],
  ['16:9', '16:9'],
  ['9:16', '9:16'],
];
export const FULL = { x: 0, y: 0, w: 1, h: 1 };
export const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function filterString(presetCss, a, scale) {
  const adj = `brightness(${a.brightness}%) contrast(${a.contrast}%) saturate(${a.saturate}%) hue-rotate(${a.hue}deg)${
    a.blur ? ` blur(${(a.blur * scale).toFixed(2)}px)` : ''
  }`;
  return `${presetCss} ${adj}`.trim();
}

function paint(canvas, img, rot, flip, filter, w, h, angle = 0) {
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  g.filter = filter || 'none';
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate((angle * Math.PI) / 180);
  if (angle) {
    // zoom just enough that the tilted photo still covers the whole frame (no empty corners)
    const a = (Math.abs(angle) * Math.PI) / 180;
    const c = Math.cos(a);
    const n = Math.sin(a);
    const z = Math.max((w * c + h * n) / w, (w * n + h * c) / h);
    g.scale(z, z);
  }
  g.rotate((rot * Math.PI) / 2);
  g.scale(flip ? -1 : 1, 1);
  const iw = rot % 2 ? h : w;
  const ih = rot % 2 ? w : h;
  g.drawImage(img, -iw / 2, -ih / 2, iw, ih);
  g.restore();
}

export function resize(c, mode, dx, dy, ratio, dw, dh) {
  let l = c.x, t = c.y, r = c.x + c.w, b = c.y + c.h;
  const MIN = 0.06;
  if (mode.includes('w')) l = clamp(l + dx, 0, r - MIN);
  if (mode.includes('e')) r = clamp(r + dx, l + MIN, 1);
  if (mode.includes('n')) t = clamp(t + dy, 0, b - MIN);
  if (mode.includes('s')) b = clamp(b + dy, t + MIN, 1);
  if (ratio) {
    // keep the pixel aspect ratio: derive one side from the other, shrinking if it would overflow
    const horizontal = mode === 'n' || mode === 's';
    let w = r - l;
    let h = b - t;
    if (horizontal) w = (h * dh * ratio) / dw;
    else h = (w * dw) / ratio / dh;
    const maxH = mode.includes('n') ? b : 1 - t;
    const maxW = mode.includes('w') ? r : 1 - l;
    if (h > maxH) { h = maxH; w = (h * dh * ratio) / dw; }
    if (w > maxW) { w = maxW; h = (w * dw) / ratio / dh; }
    if (mode.includes('w')) l = r - w; else r = l + w;
    if (mode.includes('n')) t = b - h; else b = t + h;
  }
  return { x: l, y: t, w: r - l, h: b - t };
}

/** Full-page photo editor. onApply(blob, w, h) is called with the edited JPEG. */
export default function ImageEditor({ src, onApply, onCancel }) {
  const [img, setImg] = useState(null);
  const [rot, setRot] = useState(0);
  const [flip, setFlip] = useState(false);
  const [angle, setAngle] = useState(0);
  const [adj, setAdj] = useState(ADJ0);
  const [preset, setPreset] = useState('none');
  const [aspect, setAspect] = useState('free');
  const [crop, setCrop] = useState(FULL);
  const [tab, setTab] = useState('filters');
  const [box, setBox] = useState({ w: 640, h: 420 });
  const canvas = useRef(null);
  const stage = useRef(null);
  const drag = useRef(null);

  useEffect(() => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => setImg(i);
    i.src = src;
  }, [src]);

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onCancel]);

  useEffect(() => {
    const el = stage.current;
    const measure = () => setBox({ w: Math.max(120, el.clientWidth - 48), h: Math.max(120, el.clientHeight - 48) });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const tw = img ? (rot % 2 ? img.naturalHeight : img.naturalWidth) : 1;
  const th = img ? (rot % 2 ? img.naturalWidth : img.naturalHeight) : 1;
  const s = Math.min(box.w / tw, box.h / th);
  const dw = Math.round(tw * s);
  const dh = Math.round(th * s);
  const presetCss = PRESETS.find((p) => p[0] === preset)[2];
  const ratioOf = (a) => (a === 'free' ? null : a === 'orig' ? tw / th : a.split(':').reduce((x, y) => x / y));
  const ratio = ratioOf(aspect);

  useEffect(() => {
    if (img) paint(canvas.current, img, rot, flip, filterString(presetCss, adj, 1), dw, dh, angle);
  }, [img, rot, flip, presetCss, adj, dw, dh, angle]);

  const fit = (a) => {
    const r = ratioOf(a);
    if (!r) return FULL;
    let w, h;
    if (tw / th > r) { h = 1; w = (th * r) / tw; } else { w = 1; h = tw / r / th; }
    return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
  };

  const pickAspect = (a) => (setAspect(a), setCrop(fit(a)));
  const rotate = () => (setRot((r) => (r + 1) % 4), setCrop(FULL), setAspect('free'));
  const mirror = () => (setFlip((f) => !f), setCrop(FULL), setAspect('free'));
  const reset = () => (setRot(0), setFlip(false), setAngle(0), setAdj(ADJ0), setPreset('none'), setAspect('free'), setCrop(FULL));

  const down = (e, mode) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { mode, sx: e.clientX, sy: e.clientY, c: crop };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.sx) / dw;
    const dy = (e.clientY - d.sy) / dh;
    if (d.mode === 'move') setCrop({ ...d.c, x: clamp(d.c.x + dx, 0, 1 - d.c.w), y: clamp(d.c.y + dy, 0, 1 - d.c.h) });
    else setCrop(resize(d.c, d.mode, dx, dy, ratio, dw, dh));
  };
  const up = () => (drag.current = null);

  const apply = () => {
    const k = Math.min(1, 2400 / Math.max(tw, th));
    const fw = Math.round(tw * k);
    const fh = Math.round(th * k);
    const full = document.createElement('canvas');
    paint(full, img, rot, flip, filterString(presetCss, adj, fw / 800), fw, fh, angle);
    const sw = Math.max(1, Math.round(crop.w * fw));
    const sh = Math.max(1, Math.round(crop.h * fh));
    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    out.getContext('2d').drawImage(full, Math.round(crop.x * fw), Math.round(crop.y * fh), sw, sh, 0, 0, sw, sh);
    out.toBlob((b) => onApply(b, sw, sh), 'image/jpeg', 0.92);
  };

  const dirty = useMemo(
    () => rot || flip || angle || preset !== 'none' || JSON.stringify(adj) !== JSON.stringify(ADJ0) || crop !== FULL,
    [rot, flip, angle, preset, adj, crop],
  );

  return (
    <div className="edp">
      <header className="edp-head">
        <button className="edp-back" onClick={onCancel}>
          <Icon name="left" size={18} /> Back
        </button>
        <LogoMark size={28} />
        <b>Edit photo</b>
        <span className="grow" />
        <button className="btn edp-reset" onClick={reset} disabled={!dirty}>
          Reset
        </button>
        <button className="btn btn-yellow" onClick={apply} disabled={!img}>
          Done
        </button>
      </header>

      <div className="edp-body">
        <div className="edp-stage" ref={stage}>
          {!img && <div className="vp-spin" />}
          <div className="ed-wrap" style={{ width: dw, height: dh }}>
            <canvas ref={canvas} style={{ width: dw, height: dh }} />
            {tab === 'crop' && img && (
              <div
                className="crop"
                style={{ left: crop.x * dw, top: crop.y * dh, width: crop.w * dw, height: crop.h * dh }}
                onPointerDown={(e) => down(e, 'move')}
                onPointerMove={move}
                onPointerUp={up}
              >
                <i className="g g1" /><i className="g g2" /><i className="g g3" /><i className="g g4" />
                {HANDLES.map((m) => (
                  <b key={m} className={`h h-${m}`} onPointerDown={(e) => down(e, m)} onPointerMove={move} onPointerUp={up} />
                ))}
              </div>
            )}
          </div>
        </div>

        <aside className="edp-panel">
          <div className="edp-tabs">
            {[['filters', 'Filters'], ['adjust', 'Adjust'], ['crop', 'Crop']].map(([k, l]) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                {l}
              </button>
            ))}
          </div>

          <div className="edp-content">
            {tab === 'filters' && (
              <div className="edp-filters">
                {PRESETS.map(([k, label, css]) => (
                  <button key={k} className={preset === k ? 'on' : ''} onClick={() => setPreset(k)}>
                    <img src={src} alt="" style={{ filter: css || 'none' }} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}

            {tab === 'adjust' &&
              ADJ.map(([k, label, min, max, def]) => {
                const pct = ((adj[k] - min) / (max - min)) * 100;
                return (
                  <div className="rg-row" key={k}>
                    <div className="rg-top">
                      <span>{label}</span>
                      <button className="rg-val" onClick={() => setAdj({ ...adj, [k]: def })} title="Reset">
                        {adj[k]}
                      </button>
                    </div>
                    <input
                      className="rg"
                      type="range"
                      min={min}
                      max={max}
                      value={adj[k]}
                      style={{ '--p': `${pct}%` }}
                      onChange={(e) => setAdj({ ...adj, [k]: +e.target.value })}
                    />
                  </div>
                );
              })}

            {tab === 'crop' && (
              <>
                <h4>Aspect ratio</h4>
                <div className="edp-chips">
                  {ASPECTS.map(([k, l]) => (
                    <button key={k} className={aspect === k ? 'on' : ''} onClick={() => pickAspect(k)}>
                      {l}
                    </button>
                  ))}
                </div>
                <h4>Free rotate</h4>
                <div className="rg-row">
                  <div className="rg-top">
                    <span>Straighten</span>
                    <span className="rot-box">
                      <input
                        type="number"
                        min="-45"
                        max="45"
                        value={angle}
                        onChange={(e) => setAngle(clamp(Math.round(+e.target.value || 0), -45, 45))}
                      />
                      °
                    </span>
                  </div>
                  <input
                    className="rg"
                    type="range"
                    min="-45"
                    max="45"
                    value={angle}
                    style={{ '--p': `${((angle + 45) / 90) * 100}%` }}
                    onChange={(e) => setAngle(+e.target.value)}
                    onDoubleClick={() => setAngle(0)}
                  />
                </div>
                <h4>Transform</h4>
                <div className="edp-chips">
                  <button onClick={rotate}>Rotate 90°</button>
                  <button onClick={() => (setRot((r) => (r + 3) % 4), setCrop(FULL), setAspect("free"))}>Rotate -90°</button>
                  <button className={flip ? 'on' : ''} onClick={mirror}>
                    Flip
                  </button>
                  <button onClick={() => (setCrop(FULL), setAspect('free'))}>Reset crop</button>
                </div>
                <p className="muted small">Drag the box to move it, drag the handles to resize.</p>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
