import { useEffect, useRef, useState } from 'react';
import Icon, { LogoMark } from './Icon';

const fmt = (s) => {
  if (!isFinite(s)) return '0:00';
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};
const SPEEDS = [0.5, 1, 1.25, 1.5, 2];

// like Facebook: videos autoplay muted; once the user turns sound on, later videos start with sound too
let wantSound = false;

// picks a sensible default rendition from the connection; falls back to the first one
const autoPick = (list) => {
  const c = navigator.connection;
  const want = c?.saveData || (c?.downlink && c.downlink < 1.5) ? '360p' : '720p';
  return list.find((s) => s.label === want) || list[0];
};

export default function VideoPlayer({ src, poster, handle = 'lumumba', sources }) {
  const box = useRef(null);
  const vid = useRef(null);
  const hideTimer = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [buf, setBuf] = useState(0);
  const [vol, setVol] = useState(1);
  const [muted, setMuted] = useState(!wantSound);
  const userPaused = useRef(false); // the user paused it, so scrolling back must not restart it
  const autoStart = useRef(false); // true while playback is started by scrolling into view
  const [speed, setSpeed] = useState(1);
  const [full, setFull] = useState(false);
  const [show, setShow] = useState(true);
  const [waiting, setWaiting] = useState(false);
  const [started, setStarted] = useState(false); // controls only appear once playback has begun
  const list = sources && sources.length > 1 ? sources : null;
  const [quality, setQuality] = useState('Auto');
  const [menu, setMenu] = useState(false);
  const [vh, setVh] = useState(0); // real height of the loaded file, used as the label when there is only one version
  const pending = useRef(null); // position / play state to restore after switching quality
  const auto = list ? autoPick(list) : null;
  const active = list ? (quality === 'Auto' ? auto : list.find((x) => x.label === quality)) : null;
  const curSrc = active ? active.src : src;

  // autoplay when mostly in view, pause when scrolled away
  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => {
        const v = vid.current;
        if (!v) return;
        if (e.intersectionRatio >= 0.6) {
          if (userPaused.current || !v.paused) return;
          autoStart.current = true;
          v.muted = !wantSound;
          v.play().catch(() => {
            v.muted = true; // the browser refused sound without a gesture: fall back to muted
            v.play().catch(() => {});
          });
          setTimeout(() => (autoStart.current = false), 400);
        } else if (e.intersectionRatio < 0.25) {
          v.pause();
          userPaused.current = false;
        }
      },
      { threshold: [0, 0.25, 0.6, 1] },
    );
    io.observe(box.current);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const h = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', h);
    return () => document.removeEventListener('fullscreenchange', h);
  }, []);

  const wake = () => {
    setShow(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => vid.current && !vid.current.paused && setShow(false), 2500);
  };

  const toggle = () => {
    const v = vid.current;
    if (v.paused) {
      userPaused.current = false;
      v.play().catch(() => {});
    } else {
      userPaused.current = true;
      v.pause();
    }
  };
  const toggleMute = () => {
    const v = vid.current;
    if (v.muted && v.volume === 0) v.volume = 1;
    v.muted = !v.muted; // volumechange keeps the state (and the shared preference) in sync
  };
  const onMove = () => (setStarted(true), wake());
  const seekTo = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    vid.current.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur;
  };
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : box.current.requestFullscreen?.());
  const pick = (label) => {
    const next = label === 'Auto' ? auto : list.find((x) => x.label === label);
    const v = vid.current;
    if (next.src !== curSrc) pending.current = { t: v.currentTime, play: !v.paused };
    setQuality(label);
    setMenu(false);
  };
  const cycleSpeed = () => {
    const n = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    vid.current.playbackRate = n;
    setSpeed(n);
  };

  const onKey = (e) => {
    const v = vid.current;
    if (e.key === ' ' || e.key === 'k') (e.preventDefault(), toggle());
    else if (e.key === 'ArrowRight') v.currentTime += 5;
    else if (e.key === 'ArrowLeft') v.currentTime -= 5;
    else if (e.key === 'm') toggleMute();
    else if (e.key === 'f') toggleFull();
    wake();
  };

  return (
    <div
      ref={box}
      className={`vp ${full ? 'vp-full' : ''} ${started ? '' : 'vp-new'} ${show || !playing ? '' : 'vp-idle'}`}
      tabIndex={0}
      onKeyDown={onKey}
      onMouseMove={onMove}
      onMouseLeave={() => (setMenu(false), playing && setShow(false))}
    >
      <video
        ref={vid}
        src={curSrc}
        poster={poster}
        preload="metadata"
        playsInline
        loop
        muted={muted}
        onClick={toggle}
        onPlay={() => {
          setPlaying(true);
          if (!autoStart.current) (setStarted(true), wake()); // an autoplay start keeps the controls hidden
        }}
        onPause={() => (setPlaying(false), setShow(true))}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onLoadedMetadata={(e) => {
          const v = e.target;
          setVh(v.videoHeight);
          // recorded WebM files report an infinite duration until the end is reached once
          if (v.duration === Infinity) v.currentTime = 1e101;
          else setDur(v.duration);
          v.playbackRate = speed;
          if (pending.current) {
            v.currentTime = pending.current.t;
            if (pending.current.play) v.play().catch(() => {});
            pending.current = null;
          }
        }}
        onDurationChange={(e) => isFinite(e.target.duration) && setDur(e.target.duration)}
        onTimeUpdate={(e) => (e.target.currentTime > 1e6 ? (e.target.currentTime = 0) : setCur(e.target.currentTime))}
        onProgress={(e) => {
          const b = e.target.buffered;
          if (b.length) setBuf(b.end(b.length - 1));
        }}
        onVolumeChange={(e) => {
          setVol(e.target.volume);
          setMuted(e.target.muted);
          wantSound = !e.target.muted;
        }}
      />
      <div className="vp-mark">
        <LogoMark size={26} />
        <span>
          Lumu<b>mba</b>
          <small>@{handle}</small>
        </span>
      </div>
      <button
        className="vp-mute"
        onClick={(e) => (e.stopPropagation(), toggleMute())}
        aria-label={muted || vol === 0 ? 'Unmute' : 'Mute'}
        title={muted || vol === 0 ? 'Unmute' : 'Mute'}
      >
        <Icon name={muted || vol === 0 ? 'mute' : 'volume'} size={18} />
      </button>
      {waiting && <div className="vp-spin" />}
      {!playing && (
        <button className="vp-big" onClick={toggle} aria-label="Play">
          <Icon name="play" size={34} />
        </button>
      )}
      <div className="vp-mini" aria-hidden="true">
        <i className="vp-mini-buf" style={{ width: `${dur ? (buf / dur) * 100 : 0}%` }} />
        <i style={{ width: `${dur ? (cur / dur) * 100 : 0}%` }} />
      </div>
      <div className="vp-bar">
        <div className="vp-seek" onClick={seekTo}>
          <div className="vp-buf" style={{ width: `${dur ? (buf / dur) * 100 : 0}%` }} />
          <div className="vp-prog" style={{ width: `${dur ? (cur / dur) * 100 : 0}%` }} />
        </div>
        <div className="vp-row">
          <button onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
            <Icon name={playing ? 'pause' : 'play'} size={18} />
          </button>
          <button onClick={toggleMute} aria-label="Mute">
            <Icon name={muted || vol === 0 ? 'mute' : 'volume'} size={18} />
          </button>
          <input
            className="vp-vol"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={muted ? 0 : vol}
            onChange={(e) => {
              vid.current.volume = +e.target.value;
              vid.current.muted = +e.target.value === 0;
            }}
          />
          <span className="vp-time">
            {fmt(cur)} / {fmt(dur)}
          </span>
          <span className="grow" />
          <div className="vp-q">
            <button className="vp-speed" onClick={() => setMenu((m) => !m)} aria-label="Quality">
              {list ? (quality === 'Auto' ? `Auto (${auto.label})` : quality) : vh ? `${vh}p` : 'HD'}
            </button>
            {menu && (
              <div className="vp-menu">
                <small>Quality</small>
                {list ? (
                  ['Auto', ...list.map((x) => x.label)].map((l) => (
                    <button key={l} className={quality === l ? 'on' : ''} onClick={() => pick(l)}>
                      <span className="vp-tick">{quality === l && <Icon name="check" size={14} />}</span>
                      {l === 'Auto' ? `Auto (${auto.label})` : l}
                    </button>
                  ))
                ) : (
                  <>
                    <button className="on" onClick={() => setMenu(false)}>
                      <span className="vp-tick">
                        <Icon name="check" size={14} />
                      </span>
                      {vh ? `${vh}p` : 'Original'} (original)
                    </button>
                    <em className="vp-note">Other qualities appear once the server has processed this video.</em>
                  </>
                )}
              </div>
            )}
          </div>
          <button className="vp-speed" onClick={cycleSpeed}>
            {speed}x
          </button>
          <button onClick={toggleFull} aria-label="Fullscreen">
            <Icon name="full" size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
