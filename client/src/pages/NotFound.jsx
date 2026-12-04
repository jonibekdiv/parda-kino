import { Link } from 'react-router-dom';
import { useUi, useSeo } from '../ui.jsx';

export default function NotFound() {
  const { t } = useUi();
  useSeo('404');
  return (
    <div className="page state notfound">
      <h1>404</h1>
      <p>{t('notFound')}</p>
      <Link className="btn primary" to="/">{t('goHome')}</Link>
    </div>
  );
}
