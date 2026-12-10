// Kinolar boshqaruvi: qo'shish, tahrirlash, o'chirish, yashirish, fayl yuklash
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, get } from '../api.js';
import { useUi } from '../ui.jsx';
import { PagedList, useAction } from './shared.jsx';

const BLANK = {
  title: '', originalTitle: '', year: new Date().getFullYear(), country: '', languages: [], isTranslated: false, durationMin: 0, director: '', actors: '',
  descriptionUz: '', descriptionRu: '', descriptionEn: '', imdbRating: '', posterUrl: '', backdropUrl: '', trailerUrl: '', downloadUrl: '', telegramFileId: '',
  ageRating: 0, licenseNote: '', isHidden: false,isRecommended: false, genreIds: [], sources: [], subtitles: [],
};

const toForm = (m) => ({
  ...Object.fromEntries(Object.keys(BLANK).map((k) => [k, m[k] ?? BLANK[k]])),
  actors: m.actors.join(', '), genreIds: m.genres.map((g) => g.id),
});

const toBody = (f) => ({
  ...f, ageRating: Number(f.ageRating), year: Number(f.year),durationMin: Number(f.durationMin), imdbRating: f.imdbRating === '' ? null : Number(f.imdbRating),
  actors: f.actors.split(',').map((a) => a.trim()).filter(Boolean),
});

function Upload({ kind, accept, onDone }) {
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
  return <label className="btn small">{percent === null ? 'Fayl yuklash' : `${percent}%`}<input type="file" accept={accept} hidden disabled={percent !== null} onChange={send} /></label>;
}

function MovieForm({ id, initial, onClose }) {
  const [form, setForm] = useState(initial);
  const action = useAction();
  const filters = useQuery({ queryKey: ['filters'], queryFn: () => get('/movies/filters') });
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const input = (key, label, props = {}) => <label>{label}<input value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} /></label>;
  const area = (key, label) => <label className="wide">{label}<textarea rows={3} maxLength={5000} value={form[key]} onChange={(e) => set(key, e.target.value)} /></label>;
  const check = (key, label) => <label><input type="checkbox" checked={form[key]} onChange={(e) => set(key, e.target.checked)} />{label}</label>;
  const toggle = (key, value) => set(key, form[key].includes(value) ? form[key].filter((v) => v !== value) : [...form[key], value]);
  const file = (key, label, kind, accept) => <div>{input(key, label)}<Upload kind={kind} accept={accept} onDone={(url) => set(key, url)} /></div>;

  const rows = (key, blank, first, kind, accept) => {
    const change = (i, patch) => setForm((f) => ({ ...f, [key]: f[key].map((r, n) => (n === i ? { ...r, ...patch } : r)) }));
    return (
      <>
        {form[key].map((row, i) => (
          <div className="repeat" key={i}>
            {first(row, (patch) => change(i, patch))}
            <input className="url" required placeholder="https://... yoki fayl yuklang" aria-label="URL" value={row.url} onChange={(e) => change(i, { url: e.target.value })} />
            <Upload kind={kind} accept={accept} onDone={(url) => change(i, { url })} />
            <button type="button" className="btn small" onClick={() => set(key, form[key].filter((_, n) => n !== i))}>Olib tashlash</button>
          </div>
        ))}
        <button type="button" className="btn small" onClick={() => set(key, [...form[key], { ...blank }])}>+ Qo'shish</button>
      </>
    );
  };

  const submit = async (e) => {
    e.preventDefault();
    if (await action(() => (id ? api.put(`/admin/movies/${id}`, toBody(form)) : api.post('/admin/movies', toBody(form))))) onClose();
  };

  return (
    <form className="admin-form" onSubmit={submit}>
      <h2 className="wide">{id ? `Kinoni tahrirlash (ID ${id})` : 'Yangi kino'}</h2>
      {input('title', 'Kino nomi', { required: true })}
      {input('originalTitle', 'Asl nomi')}
      {input('year', 'Yili', { type: 'number', min: 1880, max: 2100, required: true })}
      {input('country', 'Davlati')}
      {input('durationMin', 'Davomiyligi (daqiqa)', { type: 'number', min: 0 })}
      {input('director', 'Rejissyor')}
      <label>Yosh chegarasi<select value={form.ageRating} onChange={(e) => set('ageRating', Number(e.target.value))}>{[0, 6, 12, 16, 18].map((a) => <option key={a} value={a}>{a ? `${a}+` : 'Cheklovsiz'}</option>)}</select></label>
      {input('actors', 'Aktyorlar (vergul bilan)')}
      {input('imdbRating', 'IMDb reytingi', { type: 'number', min: 0, max: 10, step: 0.1 })}
      <div className="wide"><p>Janrlar</p><div className="checks">{filters.data?.genres.map((g) => <label key={g.id}><input type="checkbox" checked={form.genreIds.includes(g.id)} onChange={() => toggle('genreIds', g.id)} />{g.uz}</label>)}</div></div>
      <div className="wide"><p>Audio tillari</p><div className="checks">{['uz', 'ru', 'en'].map((l) => <label key={l}><input type="checkbox" checked={form.languages.includes(l)} onChange={() => toggle('languages', l)} />{l}</label>)}{check('isTranslated', 'Tarjima qilingan')}{check('isRecommended', 'Tavsiya etilgan')}{check('isHidden', 'Vaqtincha yashirish')}</div></div>
      {area('descriptionUz', 'Tavsif (o\'zbekcha)')}
      {area('descriptionRu', 'Tavsif (ruscha)')}
      {area('descriptionEn', 'Tavsif (inglizcha)')}
      {file('posterUrl', 'Poster', 'image', 'image/jpeg,image/png,image/webp')}
      {file('backdropUrl', 'Fon rasmi', 'image', 'image/jpeg,image/png,image/webp')}
      {input('trailerUrl', 'Treyler (YouTube yoki video URL)')}
      {file('downloadUrl', 'Yuklab olish havolasi', 'video', 'video/mp4,video/webm')}
      {input('telegramFileId', 'Telegram file_id (botdan olinadi)')}
      {input('licenseNote', 'Litsenziya / manba')}
      <div className="wide">
        <p>Video manbalari</p>
        {rows('sources', { quality: '480p', url: '' }, (row, change) => <input required size={6} aria-label="Sifat" value={row.quality} onChange={(e) => change({ quality: e.target.value })} />, 'video', 'video/mp4,video/webm')}
      </div>
      <div className="wide">
        <p>Subtitrlar (.vtt)</p>
        {rows('subtitles', { lang: 'uz', label: 'O\'zbekcha', url: '' }, (row, change) => (
          <>
            <select aria-label="Til" value={row.lang} onChange={(e) => change({ lang: e.target.value })}><option>uz</option><option>ru</option><option>en</option></select>
            <input required aria-label="Nomi" value={row.label} onChange={(e) => change({ label: e.target.value })} />
          </>
        ), 'subtitle', '.vtt')}
      </div>
      <div className="actions wide"><button className="btn primary">Saqlash</button><button type="button" className="btn" onClick={onClose}>Bekor qilish</button></div>
    </form>
  );
}

export default function Movies() {
  const action = useAction();
  const [editing, setEditing] = useState(null); // { id, initial }
  const edit = (id) => action(async () => setEditing({ id, initial: toForm((await api.get(`/admin/movies/${id}`)).data) }));

  if (editing) return <MovieForm key={editing.id ?? 'new'} {...editing} onClose={() => setEditing(null)} />;
  return (
    <>
      <div className="actions"><button className="btn primary" onClick={() => setEditing({ id: null, initial: BLANK })}>Kino qo'shish</button></div>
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
