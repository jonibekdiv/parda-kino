// Maxsus video player: play/pause, ovoz, fullscreen, vaqt, sifat, subtitr, davom ettirish, tavsiyalar
// Boshqaruv paneli harakatsizlikda o'zi yashirinadi.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Maximize, Minimize, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useUi } from '../ui.jsx';

const HIDE_PLAYING = 2200; // ms
const HIDE_PAUSED = 3500;

const clock = (s) => {
  if (!Number.isFinite(s)) return '0:00';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(Math.floor(s % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

export default function Player({ movie }) {
  const { user } = useAuth();
  const { t } = useUi();
  const box = useRef(null);
  const video = useRef(null);
  const storageKey = `progress:${movie.id}`;
  const [quality, setQuality] = useState(() => (movie.sources.find((s) => s.quality === '480p') ?? movie.sources[0]).quality);
  const [state, setState] = useState({ playing: false, time: 0, duration: 0, volume: 1, muted: false, buffered: 0 });
  const [subtitle, setSubtitle] = useState('');
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [resumed, setResumed] = useState(0);
  const [visible, setVisible] = useState(true);
  const [waiting, setWaiting] = useState(false);
  const [full, setFull] = useState(false);
  const [scrub, setScrub] = useState(null); // vaqt chizig'i surilayotgandagi qiymat
  const hideTimer = useRef(0);
  const holding = useRef(false); // sichqoncha/barmoq slayderda bosib turilibdi
  const wasHidden = useRef(false);
  const touch = useRef(false);
  // keyingi metadata yuklanganda qaysi joydan davom etish kerak
  const pending = useRef({ time: user ? movie.mine?.position ?? 0 : Number(localStorage.getItem(storageKey) || 0), play: false, first: true });
  const lastSaved = useRef(0);
  const viewed = useRef(false);
  const source = movie.sources.find((s) => s.quality === quality) ?? movie.sources[0];

  /** Panelni ko'rsatadi va yashirish taymerini qaytadan boshlaydi */
  const wake = useCallback((delay) => {
    setVisible(true);
    clearTimeout(hideTimer.current);
    const tick = () => {
      // slayder bosib turilgan yoki ro'yxat ochiq bo'lsa kutamiz
      const active = document.activeElement;
      if (holding.current || (active?.tagName === 'SELECT' && box.current?.contains(active))) {
        hideTimer.current = setTimeout(tick, 1000);
        return;
      }
      setVisible(false);
    };
    hideTimer.current = setTimeout(tick, delay ?? (video.current?.paused ? HIDE_PAUSED : HIDE_PLAYING));
  }, []);

  useEffect(() => () => clearTimeout(hideTimer.current), []);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === box.current);
    const release = () => {
      if (!holding.current) return;
      holding.current = false;
      wake(1200); // tanlab bo'lgach tezroq yashirinadi
    };
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, [wake]);

  const save = useCallback(() => {
    const v = video.current;
    if (!v || !v.duration || v.currentTime < 1) return;
    lastSaved.current = Date.now();
    if (user) api.put(`/movies/${movie.id}/progress`, { position: v.currentTime, duration: v.duration }).catch(() => {});
    else localStorage.setItem(storageKey, String(Math.floor(v.currentTime)));
  }, [user, movie.id, storageKey]);

  useEffect(() => {
    const element = video.current;
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('pagehide', save);
      if (element?.currentTime > 1) save();
    };
  }, [save]);

  useEffect(() => {
    for (const track of video.current.textTracks) track.mode = track.language === subtitle ? 'showing' : 'disabled';
  }, [subtitle, quality]);

  const sync = () => {
    const v = video.current;
    const buffered = v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0;
    setState({ playing: !v.paused, time: v.currentTime, duration: v.duration || 0, volume: v.volume, muted: v.muted, buffered });
  };

  // ijro paytida vaqt chizig'i silliq yuradi (timeupdate sekundiga atigi 4 marta keladi)
  useEffect(() => {
    if (!state.playing || !visible) return undefined;
    let frame = requestAnimationFrame(function step() {
      const v = video.current;
      if (v) setState((s) => (Math.abs(v.currentTime - s.time) > 0.05 ? { ...s, time: v.currentTime } : s));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [state.playing, visible]);

  const toggle = () => {
    const v = video.current;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (box.current.requestFullscreen) box.current.requestFullscreen();
    else video.current.webkitEnterFullscreen?.(); // iPhone
  };

  const seek = (time) => {
    const v = video.current;
    v.currentTime = Math.max(0, Math.min(time, v.duration || 0));
    setState((s) => ({ ...s, time: v.currentTime }));
  };

  const commitScrub = () => {
    if (scrub === null) return;
    seek(scrub);
    setScrub(null);
  };

  const changeQuality = (next) => {
    const v = video.current;
    pending.current = { time: v.currentTime || pending.current.time, play: !v.paused, first: false };
    setFailed(false);
    setQuality(next);
  };

  const loaded = () => {
    const v = video.current;
    const { time, play, first } = pending.current;
    if (time > 5 && time < v.duration * 0.95) {
      v.currentTime = time;
      if (first) {
        setResumed(time);
        setTimeout(() => setResumed(0), 6000);
      }
    }
    pending.current = { time: 0, play: false, first: false };
    if (play) v.play().catch(() => {});
    sync();
  };

  const onPlay = () => {
    setEnded(false);
    sync();
    wake(HIDE_PLAYING);
    if (!viewed.current) {
      viewed.current = true;
      api.post(`/movies/${movie.id}/view`).catch(() => {});
    }
  };

  const onKey = (e) => {
    wake();
    if (['INPUT', 'SELECT', 'BUTTON'].includes(e.target.tagName)) return;
    const actions = {
      ' ': toggle, k: toggle, f: fullscreen,
      m: () => { video.current.muted = !video.current.muted; },
      ArrowRight: () => seek(video.current.currentTime + 10),
      ArrowLeft: () => seek(video.current.currentTime - 10),
      ArrowUp: () => { video.current.volume = Math.min(1, video.current.volume + 0.1); video.current.muted = false; },
      ArrowDown: () => { video.current.volume = Math.max(0, video.current.volume - 0.1); },
    };
    if (actions[e.key]) {
      e.preventDefault();
      actions[e.key]();
    }
  };

  const duration = state.duration || 0;
  const shown = scrub ?? state.time;
  const percent = (value) => (duration ? `${Math.min(100, (value / duration) * 100)}%` : '0%');
  const volume = state.muted ? 0 : state.volume;
  const show = visible || ended || failed;

  return (
    <div
      className={show ? 'player' : 'player idle'} ref={box} tabIndex={0} onKeyDown={onKey}
      onPointerMove={() => wake()}
      onPointerDownCapture={(e) => { wasHidden.current = !show; touch.current = e.pointerType === 'touch'; wake(); }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && !video.current.paused && wake(500)}
    >
      <video
        ref={video} src={source.url} poster={movie.backdropUrl || undefined} preload="metadata" playsInline
        // telefonda yashirin panel ustiga bosish avval panelni ko'rsatadi, videoni to'xtatmaydi
        onClick={() => { if (!(touch.current && wasHidden.current)) toggle(); }}
        onDoubleClick={fullscreen} onPlay={onPlay} onPause={() => { sync(); save(); wake(HIDE_PAUSED); }} onVolumeChange={sync} onLoadedMetadata={loaded}
        onProgress={sync} onWaiting={() => setWaiting(true)} onPlaying={() => setWaiting(false)} onSeeked={() => { setWaiting(false); sync(); }} onCanPlay={() => setWaiting(false)}
        onTimeUpdate={() => { sync(); if (Date.now() - lastSaved.current > 10000 && !video.current.paused) save(); }}
        onEnded={() => { setEnded(true); save(); }} onError={() => setFailed(true)}
      >
        {movie.subtitles.map((s) => <track key={s.lang} kind="subtitles" src={s.url} srcLang={s.lang} label={s.label} />)}
      </video>

      {waiting && !failed && <span className="spinner player-spinner" aria-hidden="true" />}
      {failed && <div className="player-overlay" role="alert"><p>{t('p.error')}</p></div>}
      {ended && (
        <div className="player-overlay">
          <p>{t('p.next')}</p>
          <div className="player-next">{movie.similar.slice(0, 3).map((m) => <Link key={m.id} className="btn" to={`/movies/${m.slug}`}>{m.title}</Link>)}</div>
          <button className="btn primary" onClick={() => { seek(0); toggle(); }}>{t('p.replay')}</button>
        </div>
      )}
      {resumed > 0 && !ended && (
        <div className="player-toast">
          {t('p.resume')} {clock(resumed)}
          <button className="btn ghost" onClick={() => { seek(0); setResumed(0); }}>{t('p.restart')}</button>
          <button className="btn ghost" onClick={() => setResumed(0)} aria-label={t('cancel')}><X size={16} /></button>
        </div>
      )}

      <div className="controls">
        <input
          className="seek" type="range" min="0" max={duration} step="any" value={shown} aria-label={t('p.seek')} aria-valuetext={clock(shown)}
          style={{ '--played': percent(shown), '--buffered': percent(state.buffered) }}
          onPointerDown={() => { holding.current = true; }}
          onChange={(e) => (holding.current ? setScrub(Number(e.target.value)) : seek(Number(e.target.value)))}
          onPointerUp={commitScrub} onPointerCancel={commitScrub} onBlur={commitScrub}
        />
        <button onClick={toggle} aria-label={state.playing ? t('p.pause') : t('p.play')}>{state.playing ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}</button>
        <button onClick={() => { video.current.muted = !state.muted; }} aria-label={t('p.mute')}>{volume ? <Volume2 size={21} /> : <VolumeX size={21} />}</button>
        <input
          className="volume" type="range" min="0" max="1" step="0.01" value={volume} aria-label={t('p.volume')} style={{ '--played': `${volume * 100}%` }}
          onPointerDown={() => { holding.current = true; }}
          onChange={(e) => { video.current.volume = Number(e.target.value); video.current.muted = false; }}
        />
        <span className="time">{clock(shown)} / {clock(duration)}</span>
        <span className="spacer" />
        <label>{t('p.quality')}
          <select value={quality} onChange={(e) => { changeQuality(e.target.value); e.target.blur(); wake(1200); }}>{movie.sources.map((s) => <option key={s.quality}>{s.quality}</option>)}</select>
        </label>
        {movie.subtitles.length > 0 && (
          <label>{t('p.subtitles')}
            <select value={subtitle} onChange={(e) => { setSubtitle(e.target.value); e.target.blur(); wake(1200); }}>
              <option value="">{t('p.off')}</option>
              {movie.subtitles.map((s) => <option key={s.lang} value={s.lang}>{s.label}</option>)}
            </select>
          </label>
        )}
        <button onClick={fullscreen} aria-label={t('p.full')} title={t('p.full')}>{full ? <Minimize size={21} /> : <Maximize size={21} />}</button>
      </div>
    </div>
  );
}
