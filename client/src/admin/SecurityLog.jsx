// Admin: xavfsizlik jurnali (kirishlar, muvaffaqiyatsiz urinishlar, admin o'zgartirishlari)
import { PagedList } from './shared.jsx';

export default function SecurityLog() {
  return (
    <>
      <p className="muted">Admin hisobingiz uchun ikki bosqichli kirishni yoqing: Kabinet → Parol.</p>
      <PagedList
        url="/admin/audit"
        searchable
        head={['Vaqt', 'Foydalanuvchi', 'Harakat', 'Tafsilot', 'IP']}
        row={(e) => [new Date(e.createdAt).toLocaleString('uz-UZ'), e.email || '—', e.action, e.target || '—', e.ip || '—']}
      />
    </>
  );
}
