import { useUi, useSeo } from '../ui.jsx';

export default function About() {
  const { t } = useUi();
  useSeo(t('about.title'), t('home.aboutText'));
  return (
    <div className="page narrow">
      <h1>{t('about.title')}</h1>
      <p>{t('home.aboutText')}</p>
      <p>{t('about.license')}</p>
      <p><a href="https://studio.blender.org/films/" target="_blank" rel="noreferrer">Blender Studio</a></p>
    </div>
  );
}
