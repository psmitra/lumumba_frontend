import { useEffect, useMemo, useRef, useState } from 'react';
import Icon, { LogoMark } from './Icon';
import { PRESETS, ADJ, ADJ0, ASPECTS, FULL, HANDLES, clamp, resize, filterString } from './ImageEditor';
import { exportVideo } from '../services/videoExport';

const fmt = (s) => {
  if (!isFinite(s)) return '0:00.0';
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
};
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const MIN_LEN = 0.3;
const ADJ_V = ADJ.filter(([k]) => k !== 'blur');

/** Full-page video editor: trim, crop, rotate/flip, filters, speed and volume. onApply(blob|null, w, h). */
export default function VideoEditor({ src, onApply, onCancel }) {
  const [meta, setMeta] = useState(null); // { w, h, dur }
  const [rot, setRot] = useState(0);
  const [flip, setFlip] = useState(false);
  const [adj, setAdj] = useState(ADJ0);
  const [preset, setPreset] = useState('none');
  const [aspect, setAspect] = useState('free');
  const [crop, setCrop] = useState(FULL);
  const [trim, setTrim] = useState([0, 0]);
  const [speed, setSpeed] = useState(1);
  const [vol, setVol] = useState(1);
  const [muted, setMuted] = useState(false);
  const [music, setMusic] = useState(null); // custom audio: { name, url, dur }
  const [musicVol, setMusicVol] = useState(1);
  const [mixMode, setMixMode] = useState('mix'); // 'mix' with the original sound, or 'replace' it
  const [loop, setLoop] = useState(true);
  const audio = useRef(null);
  const audioInput = useRef(null);
  const [tab, setTab] = useState('trim');
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [thumbs, setThumbs] = useState([]);
  const [box, setBox] = useState({ w: 640, h: 360 });
  const [progress, setProgress] = useState(null); // null = idle, 0..1 while rendering
  const [error, setError] = useState(null);
  const vid = useRef(null);
  const stage = useRef(null);
  const track = useRef(null);
  const drag = useRef(null);
  const inited = useRef(false);
  const cancelled = useRef(false);

  const init = (v) => {
    if (inited.current || !isFinite(v.duration) || !v.videoWidth) return;
    inited.current = true;
    v.currentTime = 0;
    setMeta({ w: v.videoWidth, h: v.videoHeight, dur: v.duration });
    setTrim([0, v.duration]);
  };

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && progress === null && onCancel();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onCancel, progress]);

  useEffect(() => {
    const el = stage.current;
    const measure = () => setBox({ w: Math.max(120, el.clientWidth - 48), h: Math.max(120, el.clientHeight - 48) });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // frame strip for the timeline
  useEffect(() => {
    if (!meta) return;
    let dead = false;
    (async () => {
      try {
        const v = document.createElement('video');
        v.muted = true;
        v.src = src;
        await new Promise((r) => (v.onloadeddata = r));
        const c = document.createElement('canvas');
        c.width = 120;
        c.height = Math.round((120 * meta.h) / meta.w);
        const out = [];
        for (let i = 0; i < 10 && !dead; i++) {
          v.currentTime = ((i + 0.5) / 10) * meta.dur;
          await new Promise((r) => (v.onseeked = r));
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          out.push(c.toDataURL('image/jpeg', 0.6));
        }
        if (!dead) setThumbs(out);
      } catch {
        /* timeline just shows no thumbnails */
      }
    })();
    return () => {
      dead = true;
    };
  }, [meta, src]);

  useEffect(() => {
    const v = vid.current;
    v.playbackRate = speed;
    v.volume = vol;
    v.muted = muted || (!!music && mixMode === 'replace');
  }, [speed, vol, muted, meta, music, mixMode]);

  useEffect(() => {
    if (!audio.current) return;
    audio.current.volume = musicVol;
    audio.current.loop = loop;
  }, [musicVol, loop, music]);

  const vw = meta?.w || 640;
  const vh = meta?.h || 360;
  const dur = meta?.dur || 0;
  const tw = rot % 2 ? vh : vw;
  const th = rot % 2 ? vw : vh;
  const s = Math.min(box.w / tw, box.h / th);
  const dw = Math.round(tw * s);
  const dh = Math.round(th * s);
  const presetCss = PRESETS.find((p) => p[0] === preset)[2];
  const css = filterString(presetCss, adj, 0);
  const ratioOf = (a) => (a === 'free' ? null : a === 'orig' ? tw / th : a.split(':').reduce((x, y) => x / y));
  const ratio = ratioOf(aspect);

  const fit = (a) => {
    const r = ratioOf(a);
    if (!r) return FULL;
    let w, h;
    if (tw / th > r) { h = 1; w = (th * r) / tw; } else { w = 1; h = tw / r / th; }
    return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
  };
  const pickAspect = (a) => (setAspect(a), setCrop(fit(a)));
  const rotate = (d) => (setRot((r) => (r + d + 4) % 4), setCrop(FULL), setAspect('free'));
  const mirror = () => (setFlip((f) => !f), setCrop(FULL), setAspect('free'));

  const dirty = useMemo(
    () =>
      !!meta &&
      (trim[0] > 0.01 || trim[1] < dur - 0.01 || crop !== FULL || rot || flip || preset !== 'none' ||
        JSON.stringify(adj) !== JSON.stringify(ADJ0) || speed !== 1 || muted || vol !== 1 || !!music),
    [meta, trim, dur, crop, rot, flip, preset, adj, speed, muted, vol, music],
  );
  const reset = () => {
    setRot(0); setFlip(false); setAdj(ADJ0); setPreset('none'); setAspect('free'); setCrop(FULL);
    setTrim([0, dur]); setSpeed(1); setVol(1); setMuted(false); setMusic(null); setMusicVol(1); setMixMode('mix'); setLoop(true);
  };

  /* ---------- preview playback, limited to the trim range ---------- */
  const toggle = () => {
    const v = vid.current;
    if (!v.paused) return v.pause();
    if (v.currentTime < trim[0] || v.currentTime >= trim[1] - 0.05) v.currentTime = trim[0];
    v.play().catch(() => {});
  };
  // keep the custom audio in step with the preview (it runs on the output timeline, so it is not sped up)
  const syncAudio = (play) => {
    const a = audio.current;
    const v = vid.current;
    if (!a || !music) return;
    let off = Math.max(0, (v.currentTime - trim[0]) / speed);
    if (loop && music.dur) off %= music.dur;
    else if (music.dur && off >= music.dur) return a.pause();
    a.currentTime = off;
    if (play) a.play().catch(() => {});
  };
  const onAudioFile = (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setError(null);
    const url = URL.createObjectURL(f);
    const a = new Audio(url);
    a.onloadedmetadata = () => setMusic({ name: f.name, url, dur: a.duration });
    a.onerror = () => setError('That audio file could not be read.');
  };
  const onTime = (e) => {
    const v = e.target;
    if (v.currentTime > 1e6) return (v.currentTime = 0);
    setT(v.currentTime);
    if (inited.current && v.currentTime >= trim[1] - 0.02) {
      v.pause();
      v.currentTime = trim[0];
    }
  };

  /* ---------- timeline / crop dragging ---------- */
  const xToTime = (e) => {
    const r = track.current.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width, 0, 1) * dur;
  };
  const down = (e, mode) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { mode, sx: e.clientX, sy: e.clientY, c: crop };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    if (d.mode === 'ts') {
      const v = clamp(xToTime(e), 0, trim[1] - MIN_LEN);
      setTrim([v, trim[1]]);
      vid.current.currentTime = v;
    } else if (d.mode === 'te') {
      const v = clamp(xToTime(e), trim[0] + MIN_LEN, dur);
      setTrim([trim[0], v]);
      vid.current.currentTime = Math.max(trim[0], v - 0.05);
    } else {
      const dx = (e.clientX - d.sx) / dw;
      const dy = (e.clientY - d.sy) / dh;
      if (d.mode === 'move') setCrop({ ...d.c, x: clamp(d.c.x + dx, 0, 1 - d.c.w), y: clamp(d.c.y + dy, 0, 1 - d.c.h) });
      else setCrop(resize(d.c, d.mode, dx, dy, ratio, dw, dh));
    }
  };
  const up = () => (drag.current = null);
  const seek = (e) => {
    vid.current.pause();
    vid.current.currentTime = clamp(xToTime(e), trim[0], trim[1]);
  };

  /* ---------- export ---------- */
  const apply = async () => {
    if (!dirty) return onApply(null);
    cancelled.current = false;
    setError(null);
    setProgress(0);
    vid.current.pause();
    try {
      const r = await exportVideo({
        src, vw, vh, rot, flip, crop, filter: css, start: trim[0], end: trim[1], speed,
        volume: muted || (music && mixMode === 'replace') ? 0 : vol,
        music: music ? { url: music.url, volume: musicVol, loop } : null,
        onProgress: setProgress, shouldCancel: () => cancelled.current,
      });
      setProgress(null);
      if (r) onApply(r.blob, r.w, r.h);
    } catch (e) {
      setProgress(null);
      setError(e.message || 'Could not render the video in this browser.');
    }
  };

  const pct = (x) => `${(x / (dur || 1)) * 100}%`;

  return (
    <div className="edp">
      <header className="edp-head">
        <button className="edp-back" onClick={onCancel} disabled={progress !== null}>
          <Icon name="left" size={18} /> Back
        </button>
        <LogoMark size={28} />
        <b>Edit video</b>
        <span className="grow" />
        <button className="btn edp-reset" onClick={reset} disabled={!dirty || progress !== null}>
          Reset
        </button>
        <button className="btn btn-yellow" onClick={apply} disabled={!meta || progress !== null}>
          Done
        </button>
      </header>

      <div className="edp-body">
        <div className="edp-left">
          <div className="edp-stage" ref={stage}>
            {!meta && <div className="vp-spin" />}
            <div className="ed-wrap" style={{ width: dw, height: dh }}>
              <div className="vclip">
                <video
                  ref={vid}
                  src={src}
                  playsInline
                  preload="auto"
                  style={{
                    width: rot % 2 ? dh : dw,
                    height: rot % 2 ? dw : dh,
                    transform: `translate(-50%, -50%) rotate(${rot * 90}deg) scaleX(${flip ? -1 : 1})`,
                    filter: css || 'none',
                  }}
                  onClick={tab === 'crop' ? undefined : toggle}
                  onLoadedMetadata={(e) => (e.target.duration === Infinity ? (e.target.currentTime = 1e101) : init(e.target))}
                  onDurationChange={(e) => init(e.target)}
                  onTimeUpdate={onTime}
                  onPlay={() => (setPlaying(true), syncAudio(true))}
                  onPause={() => (setPlaying(false), audio.current?.pause())}
                  onSeeked={() => !vid.current.paused && syncAudio(true)}
                />
              </div>
              {tab === 'crop' && meta && (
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

          <div className="vtl">
            <div className="vtl-row">
              <button className="vtl-play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
                <Icon name={playing ? 'pause' : 'play'} size={18} />
              </button>
              <span className="vtl-time">
                {fmt(t)} / {fmt(dur)}
              </span>
              <span className="grow" />
              <span className="vtl-len">
                Clip {fmt(trim[0])} – {fmt(trim[1])} · {fmt((trim[1] - trim[0]) / speed)}
              </span>
            </div>
            <div className="vtl-track" ref={track} onPointerDown={seek}>
              <div className="vtl-thumbs">
                {thumbs.map((u, i) => (
                  <img key={i} src={u} alt="" draggable="false" />
                ))}
              </div>
              <div className="vtl-dim" style={{ left: 0, width: pct(trim[0]) }} />
              <div className="vtl-dim" style={{ left: pct(trim[1]), right: 0 }} />
              <div className="vtl-sel" style={{ left: pct(trim[0]), width: pct(trim[1] - trim[0]) }} />
              <div className="vtl-head" style={{ left: pct(t) }} />
              <b className="vtl-h vtl-hs" style={{ left: pct(trim[0]) }} onPointerDown={(e) => down(e, 'ts')} onPointerMove={move} onPointerUp={up} />
              <b className="vtl-h vtl-he" style={{ left: pct(trim[1]) }} onPointerDown={(e) => down(e, 'te')} onPointerMove={move} onPointerUp={up} />
            </div>
          </div>
        </div>

        <aside className="edp-panel">
          <div className="edp-tabs">
            {[['trim', 'Trim'], ['crop', 'Crop'], ['filters', 'Filters'], ['speed', 'Speed'], ['audio', 'Audio']].map(([k, l]) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                {l}
              </button>
            ))}
          </div>

          <div className="edp-content">
            {error && <p className="vtl-err">{error}</p>}

            {tab === 'trim' && (
              <>
                <h4>Trim</h4>
                <p className="muted small">Drag the yellow handles on the timeline, or move the playhead and cut there.</p>
                <div className="edp-chips">
                  <button onClick={() => setTrim([clamp(t, 0, trim[1] - MIN_LEN), trim[1]])}>Start here</button>
                  <button onClick={() => setTrim([trim[0], clamp(t, trim[0] + MIN_LEN, dur)])}>End here</button>
                  <button onClick={() => setTrim([0, dur])}>Reset trim</button>
                </div>
                <div className="vtl-stats">
                  <div><span>Start</span><b>{fmt(trim[0])}</b></div>
                  <div><span>End</span><b>{fmt(trim[1])}</b></div>
                  <div><span>Length</span><b>{fmt(trim[1] - trim[0])}</b></div>
                </div>
              </>
            )}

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
                <h4>Transform</h4>
                <div className="edp-chips">
                  <button onClick={() => rotate(1)}>Rotate 90°</button>
                  <button onClick={() => rotate(-1)}>Rotate -90°</button>
                  <button className={flip ? 'on' : ''} onClick={mirror}>Flip</button>
                  <button onClick={() => (setCrop(FULL), setAspect('free'))}>Reset crop</button>
                </div>
                <p className="muted small">Drag the box to move it, drag the handles to resize.</p>
              </>
            )}

            {tab === 'filters' && (
              <>
                <div className="edp-filters">
                  {PRESETS.map(([k, label, c]) => (
                    <button key={k} className={preset === k ? 'on' : ''} onClick={() => setPreset(k)}>
                      {thumbs[0] ? <img src={thumbs[0]} alt="" style={{ filter: c || 'none' }} /> : <i className="ph" />}
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
                <h4 style={{ marginTop: 18 }}>Adjust</h4>
                {ADJ_V.map(([k, label, min, max, def]) => (
                  <div className="rg-row" key={k}>
                    <div className="rg-top">
                      <span>{label}</span>
                      <button className="rg-val" onClick={() => setAdj({ ...adj, [k]: def })} title="Reset">{adj[k]}</button>
                    </div>
                    <input
                      className="rg"
                      type="range"
                      min={min}
                      max={max}
                      value={adj[k]}
                      style={{ '--p': `${((adj[k] - min) / (max - min)) * 100}%` }}
                      onChange={(e) => setAdj({ ...adj, [k]: +e.target.value })}
                    />
                  </div>
                ))}
              </>
            )}

            {tab === 'speed' && (
              <>
                <h4>Playback speed</h4>
                <div className="edp-chips">
                  {SPEEDS.map((x) => (
                    <button key={x} className={speed === x ? 'on' : ''} onClick={() => setSpeed(x)}>
                      {x}x
                    </button>
                  ))}
                </div>
                <p className="muted small">The exported video plays at this speed.</p>
              </>
            )}

            {tab === 'audio' && (
              <>
                <h4>Original sound</h4>
                <div className="edp-chips">
                  <button className={muted ? 'on' : ''} onClick={() => setMuted((m) => !m)}>
                    {muted ? 'Muted' : 'Mute original'}
                  </button>
                </div>
                <div className="rg-row">
                  <div className="rg-top">
                    <span>Original volume</span>
                    <button className="rg-val" onClick={() => setVol(1)}>{Math.round(vol * 100)}</button>
                  </div>
                  <input className="rg" type="range" min="0" max="1" step="0.05" value={vol}
                    style={{ '--p': `${vol * 100}%` }} onChange={(e) => setVol(+e.target.value)} />
                </div>

                <h4>Add your own audio</h4>
                {!music ? (
                  <button className="aud-add" onClick={() => audioInput.current.click()}>
                    <Icon name="mic" size={20} /> Choose a music or voiceover file
                  </button>
                ) : (
                  <>
                    <div className="aud-file">
                      <Icon name="mic" size={20} />
                      <div className="grow">
                        <b>{music.name}</b>
                        <div className="muted small">{fmt(music.dur)}</div>
                      </div>
                      <button className="icon-btn" onClick={() => (audio.current?.pause(), setMusic(null))} aria-label="Remove audio">
                        <Icon name="close" size={18} />
                      </button>
                    </div>
                    <div className="edp-chips">
                      <button className={mixMode === 'mix' ? 'on' : ''} onClick={() => setMixMode('mix')}>Mix with original</button>
                      <button className={mixMode === 'replace' ? 'on' : ''} onClick={() => setMixMode('replace')}>Replace original</button>
                      <button className={loop ? 'on' : ''} onClick={() => setLoop((l) => !l)}>Loop to fit</button>
                    </div>
                    <div className="rg-row">
                      <div className="rg-top">
                        <span>Your audio volume</span>
                        <button className="rg-val" onClick={() => setMusicVol(1)}>{Math.round(musicVol * 100)}</button>
                      </div>
                      <input className="rg" type="range" min="0" max="1" step="0.05" value={musicVol}
                        style={{ '--p': `${musicVol * 100}%` }} onChange={(e) => setMusicVol(+e.target.value)} />
                    </div>
                    <p className="muted small">Your audio starts at the beginning of the trimmed clip. Press play to preview the mix.</p>
                  </>
                )}
              </>
            )}
          </div>
        </aside>
      </div>

      {music && <audio ref={audio} src={music.url} preload="auto" loop={loop} />}
      <input ref={audioInput} type="file" accept="audio/*" hidden onChange={onAudioFile} />

      {progress !== null && (
        <div className="vbusy">
          <div className="vbusy-box">
            <b>Processing your video...</b>
            <div className="vbusy-bar">
              <i style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <span className="muted small">{Math.round(progress * 100)}% - rendering plays the clip in real time, keep this tab open.</span>
            <button className="btn btn-ghost" onClick={() => (cancelled.current = true)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
