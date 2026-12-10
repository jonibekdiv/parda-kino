// Maxsus video player: play/pause, ovoz, fullscreen, vaqt, sifat, subtitr, davom ettirish, tavsiyalar
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Maximize, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useUi } from '../ui.jsx';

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
  const [state, setState] = useState({ playing: false, time: 0, duration: 0, volume: 1, muted: false });
  const [subtitle, setSubtitle] = useState('');
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [resumed, setResumed] = useState(0);
  // keyingi metadata yuklanganda qaysi joydan davom etish kerak
  const pending = useRef({ time: user ? movie.mine?.position ?? 0 : Number(localStorage.getItem(storageKey) || 0), play: false, first: true });
  const lastSaved = useRef(0);
  const viewed = useRef(false);
  const source = movie.sources.find((s) => s.quality === quality) ?? movie.sources[0];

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
    setState({ playing: !v.paused, time: v.currentTime, duration: v.duration || 0, volume: v.volume, muted: v.muted });
  };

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

  const seek = (time) => { video.current.currentTime = Math.max(0, Math.min(time, video.current.duration || 0)); };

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
      if (first) setResumed(time);
    }
    pending.current = { time: 0, play: false, first: false };
    if (play) v.play().catch(() => {});
    sync();
  };

  const onPlay = () => {
    setEnded(false);
    sync();
    if (!viewed.current) {
      viewed.current = true;
      api.post(`/movies/${movie.id}/view`).catch(() => {});
    }
  };

  const onKey = (e) => {
    if (['INPUT', 'SELECT', 'BUTTON'].includes(e.target.tagName)) return;
    const actions = { ' ': toggle, k: toggle, f: fullscreen, m: () => { video.current.muted = !video.current.muted; }, ArrowRight: () => seek(video.current.currentTime + 10), ArrowLeft: () => seek(video.current.currentTime - 10) };
    if (actions[e.key]) {
      e.preventDefault();
      actions[e.key]();
    }
  };

  return (
    <div className="player" ref={box} tabIndex={0} onKeyDown={onKey}>
      <video
        ref={video} src={source.url} poster={movie.backdropUrl || undefined} preload="metadata" playsInline
        onClick={toggle} onPlay={onPlay} onPause={() => { sync(); save(); }} onVolumeChange={sync} onLoadedMetadata={loaded}
        onTimeUpdate={() => { sync(); if (Date.now() - lastSaved.current > 10000 && !video.current.paused) save(); }}
        onEnded={() => { setEnded(true); save(); }} onError={() => setFailed(true)}
      >
        {movie.subtitles.map((s) => <track key={s.lang} kind="subtitles" src={s.url} srcLang={s.lang} label={s.label} />)}
      </video>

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
        <input className="seek" type="range" min="0" max={state.duration || 0} step="1" value={state.time} onChange={(e) => seek(Number(e.target.value))} aria-label={t('p.seek')} />
        <button onClick={toggle} aria-label={state.playing ? t('p.pause') : t('p.play')}>{state.playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</button>
        <span className="time">{clock(state.time)} / {clock(state.duration)}</span>
        <span className="spacer" />
        <button onClick={() => { video.current.muted = !state.muted; }} aria-label={t('p.mute')}>{state.muted || !state.volume ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
        <input className="volume" type="range" min="0" max="1" step="0.05" value={state.muted ? 0 : state.volume} aria-label={t('p.volume')}
          onChange={(e) => { video.current.volume = Number(e.target.value); video.current.muted = false; }} />
        <label>{t('p.quality')}
          <select value={quality} onChange={(e) => changeQuality(e.target.value)}>{movie.sources.map((s) => <option key={s.quality}>{s.quality}</option>)}</select>
        </label>
        {movie.subtitles.length > 0 && (
          <label>{t('p.subtitles')}
            <select value={subtitle} onChange={(e) => setSubtitle(e.target.value)}>
              <option value="">{t('p.off')}</option>
              {movie.subtitles.map((s) => <option key={s.lang} value={s.lang}>{s.label}</option>)}
            </select>
          </label>
        )}
        <button onClick={fullscreen} aria-label={t('p.full')} title={t('p.full')}><Maximize size={20} /></button>
      </div>
    </div>
  );
}
