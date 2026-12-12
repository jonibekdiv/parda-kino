// Kinolar boshqaruvi: qo'shish, tahrirlash, o'chirish, yashirish, fayl yuklash.
// Forma 4 qadamdan iborat: video, poster, asosiy ma'lumot, tavsif. Kam kerak maydonlar "Qo'shimcha" ostida.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, Circle } from 'lucide-react';
import { api, get } from '../api.js';
import { useUi } from '../ui.jsx';
import { PagedList, useAction } from './shared.jsx';

// bulutdagi serverga video fayl yuklab bo'lmaydi (so'rov hajmi cheklangan)
const CLOUD = /(\.vercel\.app|pardakino\.uz)$/.test(window.location.hostname);
const LANGS = [['uz', 'O\'zbekcha'], ['ru', 'Ruscha'], ['en', 'Inglizcha']];

const BLANK = {
  title: '', originalTitle: '', year: new Date().getFullYear(), country: '', languages: ['uz'], isTranslated: false, durationMin: 0, director: '', actors: '',
  descriptionUz: '', descriptionRu: '', descriptionEn: '', imdbRating: '', posterUrl: '', backdropUrl: '', trailerUrl: '', downloadUrl: '', telegramFileId: '',
  ageRating: 0, licenseNote: '', isHidden: false, isRecommended: false, genreIds: [], sources: [{ quality: '720p', url: '' }], subtitles: [],
};

const toForm = (m) => ({
  ...Object.fromEntries(Object.keys(BLANK).map((k) => [k, m[k] ?? BLANK[k]])),
  actors: m.actors.join(', '), genreIds: m.genres.map((g) => g.id),
  sources: m.sources.length ? m.sources : BLANK.sources,
});

const toBody = (f) => ({
  ...f, ageRating: Number(f.ageRating), year: Number(f.year), durationMin: Number(f.durationMin), imdbRating: f.imdbRating === '' ? null : Number(f.imdbRating),
  actors: f.actors.split(',').map((a) => a.trim()).filter(Boolean),
  sources: f.sources.filter((s) => s.url.trim()), // bo'sh qatorlar yuborilmaydi
});

function Upload({ kind, accept, onDone, label = 'Kompyuterdan yuklash' }) {
  const { errorText } = useUi();
  const [percent, setPercent] = useState(null);
  const send = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const data = new FormData();
    data.append('file', file);
    try {
      setPercent(0);
      const res = await api.post(`/admin/upload/${kind}`, data, { onUploadProgress: (e) => setPercent(Math.round((e.progress ?? 0) * 100)) });
      onDone(res.data.url);
    } catch (e) {
      window.alert(errorText(e));
    } finally {
      setPercent(null);
    }
  };
  return <label className="btn small">{percent === null ? label : `${percent}%`}<input type="file" accept={accept} hidden disabled={percent !== null} onChange={send} /></label>;
}

const Step = ({ number, title, hint, done, children }) => (
  <section className={done ? 'step done' : 'step'}>
    <header><span className="step-number">{done ? <Check size={18} /> : number}</span><div><h3>{title}</h3><p className="muted">{hint}</p></div></header>
    <div className="step-body">{children}</div>
  </section>
);

function Field({ label, hint, required, children }) {
  return (
    <label>
      <span>{label}{required && <em className="required"> *</em>}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

/** Video havolasi: ishlaydimi ko'rsatadi va davomiylikni o'zi aniqlaydi */
function VideoCheck({ url, onDuration }) {
  const [state, setState] = useState('');
  if (!url) return null;
  if (/youtube\.com|youtu\.be/i.test(url)) return <p className="error video-check">YouTube havolasi bu yerga to'g'ri kelmaydi. Uni pastdagi «Qo'shimcha → Treyler» maydoniga qo'ying.</p>;
  return (
    <div className="video-check">
      <video key={url} src={url} controls muted preload="metadata" onLoadStart={() => setState('')} onError={() => setState('bad')}
        onLoadedMetadata={(e) => { setState('ok'); if (Number.isFinite(e.target.duration)) onDuration(Math.max(1, Math.round(e.target.duration / 60))); }} />
      {state === 'ok' && <p className="ok">Video ochildi ✔</p>}
      {state === 'bad' && <p className="error">Video ochilmadi. Havola to'g'ridan-to'g'ri .mp4 yoki .webm fayliga olib borishi kerak.</p>}
    </div>
  );
}

function MovieForm({ id, initial, onClose }) {
  const [form, setForm] = useState(initial);
  const action = useAction();
  const filters = useQuery({ queryKey: ['filters'], queryFn: () => get('/movies/filters') });
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const text = (key, props = {}) => <input value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} />;
  const check = (key, label) => <label className="chip"><input type="checkbox" checked={form[key]} onChange={(e) => set(key, e.target.checked)} />{label}</label>;
  const toggle = (key, value) => set(key, form[key].includes(value) ? form[key].filter((v) => v !== value) : [...form[key], value]);
  const change = (key, i, patch) => setForm((f) => ({ ...f, [key]: f[key].map((r, n) => (n === i ? { ...r, ...patch } : r)) }));
  const remove = (key, i) => set(key, form[key].filter((_, n) => n !== i));

  const hasVideo = form.sources.some((s) => s.url.trim()) || !!form.telegramFileId;
  const checklist = [
    ['Kino nomi', !!form.title.trim(), true],
    ['Yili', Number(form.year) >= 1880, true],
    ['Video', hasVideo, false],
    ['Poster', !!form.posterUrl, false],
    ['Janr', form.genreIds.length > 0, false],
    ['Tavsif', !!form.descriptionUz.trim(), false],
  ];
  const ready = checklist.every(([, ok, required]) => ok || !required);

  const submit = async (e) => {
    e.preventDefault();
    if (await action(() => (id ? api.put(`/admin/movies/${id}`, toBody(form)) : api.post('/admin/movies', toBody(form))))) onClose(form.title);
  };

  return (
    <form className="movie-form" onSubmit={submit}>
      <h2>{id ? `Kinoni tahrirlash (kodi ${id})` : 'Yangi kino qo\'shish'}</h2>
      <p className="muted"><em className="required">*</em> belgisi borlari majburiy. Qolganini keyin ham to'ldirsa bo'ladi.</p>

      <Step number="1" title="Video" done={hasVideo} hint="Video faylning to'g'ridan-to'g'ri havolasini (.mp4 yoki .webm) qo'ying. Faqat tarqatishga ruxsat berilgan videolar.">
        {form.sources.map((row, i) => (
          <div className="video-row" key={i}>
            <Field label="Video havolasi">
              <input type="text" placeholder="https://sayt.uz/kino.mp4" value={row.url} onChange={(e) => change('sources', i, { url: e.target.value })} />
            </Field>
            <Field label="Sifati">
              <select value={row.quality} onChange={(e) => change('sources', i, { quality: e.target.value })}>
                {[...new Set(['360p', '480p', '720p', '1080p', row.quality])].map((q) => <option key={q}>{q}</option>)}
              </select>
            </Field>
            {!CLOUD && <Upload kind="video" accept="video/mp4,video/webm" onDone={(url) => change('sources', i, { url })} />}
            {form.sources.length > 1 && <button type="button" className="btn small" onClick={() => remove('sources', i)}>Olib tashlash</button>}
            <VideoCheck url={row.url} onDuration={(minutes) => set('durationMin', minutes)} />
          </div>
        ))}
        <button type="button" className="btn small" onClick={() => set('sources', [...form.sources, { quality: '480p', url: '' }])}>+ Yana bir sifat</button>
        <p className="notice">Havolangiz yo'qmi? Videoni Telegram botga yuboring (admin hisobidan): bot kinoni o'zi qo'shadi.</p>
      </Step>

      <Step number="2" title="Poster" done={!!form.posterUrl} hint="Tik (vertikal) rasm, JPG, PNG yoki WEBP, 4 MB gacha.">
        <div className="image-row">
          {form.posterUrl ? <img src={form.posterUrl} alt="Poster namunasi" /> : <div className="image-empty">Rasm yo'q</div>}
          <div>
            <Upload kind="image" accept="image/jpeg,image/png,image/webp" onDone={(url) => set('posterUrl', url)} label="Rasm tanlash" />
            <Field label="yoki rasm havolasi">{text('posterUrl', { placeholder: 'https://...' })}</Field>
          </div>
        </div>
      </Step>

      <Step number="3" title="Asosiy ma'lumot" done={!!form.title.trim() && form.genreIds.length > 0} hint="Kino kartasida ko'rinadigan narsalar.">
        <div className="grid">
          <Field label="Kino nomi" required>{text('title', { required: true, maxLength: 200, placeholder: 'Masalan: Sintel' })}</Field>
          <Field label="Yili" required>{text('year', { type: 'number', min: 1880, max: 2100, required: true })}</Field>
          <Field label="Davomiyligi (daqiqa)" hint="Video ochilsa o'zi to'ladi">{text('durationMin', { type: 'number', min: 0 })}</Field>
          <Field label="Yosh chegarasi">
            <select value={form.ageRating} onChange={(e) => set('ageRating', Number(e.target.value))}>{[0, 6, 12, 16, 18].map((a) => <option key={a} value={a}>{a ? `${a}+` : 'Cheklovsiz'}</option>)}</select>
          </Field>
        </div>
        <p>Janrlar <small className="muted">(bir nechtasini tanlash mumkin)</small></p>
        <div className="checks">{filters.data?.genres.map((g) => <label className="chip" key={g.id}><input type="checkbox" checked={form.genreIds.includes(g.id)} onChange={() => toggle('genreIds', g.id)} />{g.uz}</label>)}</div>
        <p>Ovoz tili</p>
        <div className="checks">{LANGS.map(([code, label]) => <label className="chip" key={code}><input type="checkbox" checked={form.languages.includes(code)} onChange={() => toggle('languages', code)} />{label}</label>)}{check('isTranslated', 'Tarjima qilingan')}</div>
      </Step>

      <Step number="4" title="Tavsif" done={!!form.descriptionUz.trim()} hint="Kino nima haqida: 2–3 gap yetarli.">
        <Field label="O'zbekcha"><textarea rows={3} maxLength={5000} value={form.descriptionUz} onChange={(e) => set('descriptionUz', e.target.value)} placeholder="Yolg'iz qiz o'z do'stini izlab safarga chiqadi..." /></Field>
        <details>
          <summary>Ruscha va inglizcha tavsif (ixtiyoriy)</summary>
          <Field label="Ruscha"><textarea rows={3} maxLength={5000} value={form.descriptionRu} onChange={(e) => set('descriptionRu', e.target.value)} /></Field>
          <Field label="Inglizcha"><textarea rows={3} maxLength={5000} value={form.descriptionEn} onChange={(e) => set('descriptionEn', e.target.value)} /></Field>
        </details>
      </Step>

      <details className="more">
        <summary>Qo'shimcha (ixtiyoriy): rejissyor, aktyorlar, treyler, subtitr va boshqalar</summary>
        <div className="grid">
          <Field label="Asl nomi">{text('originalTitle')}</Field>
          <Field label="Davlati">{text('country', { placeholder: 'Niderlandiya' })}</Field>
          <Field label="Rejissyor">{text('director')}</Field>
          <Field label="Aktyorlar" hint="Vergul bilan ajrating">{text('actors')}</Field>
          <Field label="IMDb reytingi" hint="0 dan 10 gacha">{text('imdbRating', { type: 'number', min: 0, max: 10, step: 0.1 })}</Field>
          <Field label="Treyler" hint="YouTube yoki video havolasi">{text('trailerUrl', { placeholder: 'https://youtube.com/...' })}</Field>
          <Field label="Yuklab olish havolasi" hint="«Yuklab olish» tugmasi uchun">{text('downloadUrl', { placeholder: 'https://...' })}</Field>
          <Field label="Telegram fayl kodi" hint="Bot orqali qo'shilganda o'zi to'ladi">{text('telegramFileId')}</Field>
          <Field label="Litsenziya / manba" hint="Masalan: Blender Foundation, CC BY">{text('licenseNote')}</Field>
        </div>
        <p>Banner fon rasmi <small className="muted">(yotiq rasm, bosh sahifada ko'rinadi)</small></p>
        <div className="image-row">
          {form.backdropUrl ? <img className="wide-art" src={form.backdropUrl} alt="Fon namunasi" /> : <div className="image-empty wide-art">Rasm yo'q</div>}
          <div>
            <Upload kind="image" accept="image/jpeg,image/png,image/webp" onDone={(url) => set('backdropUrl', url)} label="Rasm tanlash" />
            <Field label="yoki rasm havolasi">{text('backdropUrl', { placeholder: 'https://...' })}</Field>
          </div>
        </div>
        <p>Subtitrlar <small className="muted">(.vtt fayl)</small></p>
        {form.subtitles.map((row, i) => (
          <div className="repeat" key={i}>
            <select aria-label="Til" value={row.lang} onChange={(e) => change('subtitles', i, { lang: e.target.value, label: LANGS.find(([c]) => c === e.target.value)[1] })}>{LANGS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select>
            <input className="url" required aria-label="Subtitr havolasi" placeholder="Fayl yuklang yoki havola qo'ying" value={row.url} onChange={(e) => change('subtitles', i, { url: e.target.value })} />
            <Upload kind="subtitle" accept=".vtt" onDone={(url) => change('subtitles', i, { url })} />
            <button type="button" className="btn small" onClick={() => remove('subtitles', i)}>Olib tashlash</button>
          </div>
        ))}
        <button type="button" className="btn small" onClick={() => set('subtitles', [...form.subtitles, { lang: 'uz', label: 'O\'zbekcha', url: '' }])}>+ Subtitr</button>
      </details>

      <div className="save-bar">
        <ul>{checklist.map(([label, ok, required]) => <li key={label} className={ok ? 'ok' : required ? 'error' : 'muted'}>{ok ? <Check size={15} /> : <Circle size={12} />} {label}</li>)}</ul>
        <div className="checks">{check('isRecommended', 'Bosh bannerda ko\'rsatish')}{check('isHidden', 'Hozircha yashirin saqlash')}</div>
        <div className="actions">
          <button className="btn primary" disabled={!ready}>{id ? 'O\'zgarishni saqlash' : 'Kinoni saytga qo\'shish'}</button>
          <button type="button" className="btn" onClick={() => onClose()}>Bekor qilish</button>
        </div>
      </div>
    </form>
  );
}

export default function Movies() {
  const action = useAction();
  const [editing, setEditing] = useState(null); // { id, initial }
  const [saved, setSaved] = useState('');
  const edit = (id) => action(async () => setEditing({ id, initial: toForm((await api.get(`/admin/movies/${id}`)).data) }));
  const close = (title) => {
    setEditing(null);
    setSaved(title || '');
    window.scrollTo(0, 0);
  };

  if (editing) return <MovieForm key={editing.id ?? 'new'} {...editing} onClose={close} />;
  return (
    <>
      {saved && <p className="notice" role="status">«{saved}» saqlandi ✔</p>}
      <div className="actions"><button className="btn primary" onClick={() => { setSaved(''); setEditing({ id: null, initial: BLANK }); }}>+ Kino qo'shish</button></div>
      <PagedList url="/admin/movies" searchable head={['Kod', 'Nomi', 'Yil', 'Ko\'rish', 'Yuklash', 'Holat', 'Amallar']} row={(m) => [
        m.id, <Link to={`/movies/${m.slug}`}>{m.title}</Link>, m.year, m.views, m.downloads, m.isHidden ? 'Yashirin' : 'Ochiq',
        <div className="actions">
          <button className="btn small" onClick={() => edit(m.id)}>Tahrirlash</button>
          <button className="btn small" onClick={() => action(() => api.patch(`/admin/movies/${m.id}/visibility`, { isHidden: !m.isHidden }))}>{m.isHidden ? 'Ko\'rsatish' : 'Yashirish'}</button>
          <button className="btn small" onClick={() => action(() => api.delete(`/admin/movies/${m.id}`), `"${m.title}" butunlay o'chirilsinmi?`)}>O'chirish</button>
        </div>,
      ]} />
    </>
  );
}
