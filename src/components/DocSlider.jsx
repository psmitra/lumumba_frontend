import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

/** LinkedIn style document carousel for PDF (pdf.js) and DOCX (docx-preview). One page per slide. */
export default function DocSlider({ src, kind }) {
  // the uploader's file name is private: only the kind of document is shown
  const label = kind === 'pdf' ? 'PDF document' : 'Word document';
  const box = useRef(null);
  const [page, setPage] = useState(1);
  const [count, setCount] = useState(0);
  const [err, setErr] = useState(null);
  const [loading, setLoading] = useState(true);
  const [frame, setFrame] = useState(false); // PDF shown by the browser itself
  const pdfRef = useRef(null);
  const canvas = useRef(null);
  const docxHost = useRef(null);

  // load document
  useEffect(() => {
    let dead = false;
    setLoading(true);
    setErr(null);
    setFrame(false);
    setPage(1);
    (async () => {
      try {
        if (kind === 'pdf') {
          const pdfjs = await import('pdfjs-dist');
          const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
          pdfjs.GlobalWorkerOptions.workerSrc = worker;
          const pdf = await pdfjs.getDocument(src).promise;
          if (dead) return;
          pdfRef.current = pdf;
          setCount(pdf.numPages);
        } else {
          const buf = await (await fetch(src)).arrayBuffer();
          const { renderAsync } = await import('docx-preview');
          if (dead) return;
          await renderAsync(buf, docxHost.current, null, { breakPages: true, inWrapper: true, ignoreWidth: false });
          const secs = docxHost.current.querySelectorAll('section.docx');
          setCount(secs.length);
        }
      } catch (e) {
        if (dead) return;
        // pdf.js has to download the file, which another host may block; an <iframe> does not need that
        if (kind === 'pdf' && /^https?:/.test(src)) setFrame(true);
        else setErr('Could not load this document.');
      } finally {
        if (!dead) setLoading(false);
      }
    })();
    return () => {
      dead = true;
      pdfRef.current?.destroy?.();
    };
  }, [src, kind]);

  // draw current slide
  useEffect(() => {
    if (!count) return;
    let task;
    let stale = false; // this page is no longer wanted: stop touching the canvas
    let run = 0; // only the newest draw may render; a canvas must never have two renders at once
    const draw = async () => {
      const me = ++run;
      const w = box.current.clientWidth;
      const h = box.current.clientHeight;
      if (kind === 'pdf') {
        const pg = await pdfRef.current.getPage(page);
        if (task) {
          task.cancel();
          await task.promise.catch(() => {}); // wait until the old render has really stopped
          task = null;
        }
        if (stale || me !== run) return;
        const v1 = pg.getViewport({ scale: 1 });
        const scale = Math.min(w / v1.width, h / v1.height);
        const dpr = window.devicePixelRatio || 1;
        const vp = pg.getViewport({ scale: scale * dpr });
        const c = canvas.current;
        c.width = vp.width;
        c.height = vp.height;
        c.style.width = `${vp.width / dpr}px`;
        c.style.height = `${vp.height / dpr}px`;
        const t = pg.render({ canvasContext: c.getContext('2d'), viewport: vp });
        task = t;
        await t.promise.catch(() => {});
        if (task === t) task = null;
      } else {
        const wrap = docxHost.current.querySelector('.docx-wrapper');
        const secs = [...wrap.querySelectorAll('section.docx')];
        secs.forEach((s, i) => (s.style.display = i === page - 1 ? '' : 'none'));
        wrap.style.padding = '0';
        wrap.style.background = 'transparent';
        const s = secs[page - 1];
        const z = Math.min(w / s.offsetWidth, h / s.offsetHeight);
        wrap.style.zoom = z;
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(box.current);
    return () => ((stale = true), task?.cancel?.(), ro.disconnect());
  }, [page, count, kind]);

  const go = (d) => setPage((p) => Math.min(count, Math.max(1, p + d)));
  const full = () => (document.fullscreenElement ? document.exitFullscreen() : box.current.parentElement.requestFullscreen?.());

  if (frame) {
    return (
      <div className="ds">
        <iframe className="ds-frame" src={src} title={label} />
        <div className="ds-foot">
          <span className="ds-name">
            <Icon name="doc" size={16} /> {label}
          </span>
          <a className="ds-open" href={src} target="_blank" rel="noreferrer">
            Open
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="ds" tabIndex={0} onKeyDown={(e) => (e.key === 'ArrowRight' ? go(1) : e.key === 'ArrowLeft' && go(-1))}>
      <div className="ds-stage" ref={box}>
        {loading && <div className="vp-spin" />}
        {err && (
          <p className="muted center">
            {err}
            <br />
            <a className="ds-open" href={src} target="_blank" rel="noreferrer">
              Open the file
            </a>
          </p>
        )}
        {kind === 'pdf' ? <canvas ref={canvas} className="ds-page" /> : <div ref={docxHost} className="ds-docx" />}
        {page > 1 && (
          <button className="ds-nav ds-l" onClick={() => go(-1)} aria-label="Previous page">
            <Icon name="left" />
          </button>
        )}
        {page < count && (
          <button className="ds-nav ds-r" onClick={() => go(1)} aria-label="Next page">
            <Icon name="right" />
          </button>
        )}
      </div>
      <div className="ds-foot">
        <span className="ds-name">
          <Icon name="doc" size={16} /> {label}
        </span>
        <span className="ds-dots">
          {Array.from({ length: Math.min(count, 12) }, (_, i) => (
            <i key={i} className={i + 1 === page ? 'on' : ''} onClick={() => setPage(i + 1)} />
          ))}
        </span>
        <span className="muted">
          {page} / {count || '-'}
        </span>
        <a className="ds-btn" href={src} download={`lumumba-document.${kind}`} aria-label="Download">
          <Icon name="download" size={16} />
        </a>
        <button className="ds-btn" onClick={full} aria-label="Fullscreen">
          <Icon name="full" size={16} />
        </button>
      </div>
    </div>
  );
}
