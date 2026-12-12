// Telegram orqali kirish: kod olinadi, botda tasdiqlanadi, sayt natijani so'rab turadi
import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useUi } from '../ui.jsx';

export default function TelegramLogin() {
  const { start } = useAuth();
  const { t, errorText } = useUi();
  const [login, setLogin] = useState(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!login) return undefined;
    const started = Date.now();
    const timer = setInterval(async () => {
      if (Date.now() - started > 5 * 60000) {
        setLogin(null);
        return;
      }
      try {
        const { data } = await api.post('/auth/telegram/check', { code: login.code });
        if (data.user || data.mfaRequired) {
          setLogin(null);
          start(data);
        }
      } catch (e) {
        setMessage(errorText(e));
        setLogin(null);
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [login, start, errorText]);

  const begin = async () => {
    setMessage('');
    try {
      setLogin((await api.post('/auth/telegram/start')).data);
    } catch (e) {
      setMessage(errorText(e));
    }
  };

  return (
    <div className="tg-login">
      {login ? (
        <>
          <p>{t('tg.number')} <b className="tg-number">{login.number}</b></p>
          <a className="btn telegram" href={login.url} target="_blank" rel="noreferrer"><Send size={17} /> {t('tg.open')}</a>
          <p className="muted" role="status">{t('tg.waiting')}</p>
        </>
      ) : <button type="button" className="btn telegram" onClick={begin}><Send size={17} /> {t('tg.login')}</button>}
      {message && <p className="error" role="alert">{message}</p>}
    </div>
  );
}
