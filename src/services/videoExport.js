/**
 * Renders the edited video in the browser: plays the trimmed range through a canvas
 * (crop / rotate / flip / filters applied per frame) and records it with MediaRecorder.
 * It runs in real time, so a 30s clip takes ~30s (divided by the chosen speed). Output is WebM.
 * When a backend exists, replace this with a server side render (ffmpeg) and keep the same signature.
 */
export async function exportVideo({ src, vw, vh, rot, flip, crop, filter, start, end, speed, volume, music, watermark, onProgress, shouldCancel }) {
  const tw = rot % 2 ? vh : vw;
  const th = rot % 2 ? vw : vh;
  const K = Math.min(1, 1280 / Math.max(crop.w * tw, crop.h * th));
  const FW = tw * K;
  const FH = th * K;
  const ow = Math.max(2, Math.round((crop.w * FW) / 2) * 2);
  const oh = Math.max(2, Math.round((crop.h * FH) / 2) * 2);

  const canvas = document.createElement('canvas');
  canvas.width = ow;
  canvas.height = oh;
  const ctx = canvas.getContext('2d');

  const v = document.createElement('video');
  v.playsInline = true;
  v.crossOrigin = 'anonymous'; // lets the canvas / audio graph read remote files that send CORS headers
  v.preload = 'auto';
  v.src = src;
  await new Promise((res, rej) => {
    v.onloadeddata = res;
    v.onerror = () => rej(new Error('Could not read the video file'));
  });

  const ac = new AudioContext();
  const gain = ac.createGain();
  gain.gain.value = volume;
  const dest = ac.createMediaStreamDestination();
  ac.createMediaElementSource(v).connect(gain);
  gain.connect(dest);
  // optional custom audio (music / voiceover): plays at normal rate on the output timeline
  let bg = null;
  if (music) {
    bg = new Audio();
    bg.preload = 'auto';
    bg.loop = music.loop;
    bg.src = music.url;
    await new Promise((res, rej) => {
      bg.onloadeddata = res;
      bg.onerror = () => rej(new Error('Could not read the audio file'));
    });
    const mg = ac.createGain();
    mg.gain.value = music.volume;
    ac.createMediaElementSource(bg).connect(mg);
    mg.connect(dest);
  }
  await ac.resume();

  const stream = canvas.captureStream(30);
  if (volume > 0 || bg) dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise((res) => (rec.onstop = res));

  if (Math.abs(v.currentTime - start) > 0.01) {
    v.currentTime = start;
    await new Promise((r) => (v.onseeked = r));
  }
  v.playbackRate = speed;

  const draw = () => {
    ctx.save();
    ctx.filter = filter || 'none';
    ctx.translate(-crop.x * FW, -crop.y * FH);
    ctx.translate(FW / 2, FH / 2);
    ctx.rotate((rot * Math.PI) / 2);
    ctx.scale(flip ? -1 : 1, 1);
    const iw = rot % 2 ? FH : FW;
    const ih = rot % 2 ? FW : FH;
    ctx.drawImage(v, -iw / 2, -ih / 2, iw, ih);
    ctx.restore();
    if (watermark) {
      const fs = Math.max(14, ow / 32);
      ctx.save();
      ctx.font = `bold ${fs}px sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,.88)';
      ctx.shadowColor = 'rgba(0,0,0,.65)';
      ctx.shadowBlur = 6;
      ctx.textAlign = 'right';
      ctx.fillText(watermark, ow - fs, oh - fs);
      ctx.restore();
    }
  };

  rec.start(250);
  await v.play();
  if (bg) bg.play().catch(() => {});
  await new Promise((resolve) => {
    const finished = () => shouldCancel() || v.ended || v.currentTime >= end - 0.03;
    let over = false;
    // frame callbacks stop arriving once playback ends, so a timer also watches for the end
    const watchdog = setInterval(() => {
      if (!over && finished()) (over = true, clearInterval(watchdog), resolve());
    }, 150);
    const tick = () => {
      if (over) return;
      draw();
      onProgress(Math.min(1, Math.max(0, (v.currentTime - start) / (end - start))));
      if (finished()) return (over = true, clearInterval(watchdog), resolve());
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick);
      else requestAnimationFrame(tick);
    };
    tick();
  });
  v.pause();
  bg?.pause();
  rec.stop();
  await stopped;
  ac.close();
  if (shouldCancel()) return null;
  return { blob: new Blob(chunks, { type: 'video/webm' }), w: ow, h: oh };
}
