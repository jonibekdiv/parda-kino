// Ikki bosqichli kirish: kirishda kod so'rash va kabinetda yoqish/o'chirish
import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useUi } from '../ui.jsx';

function CodeInput({ value, onChange, label }) {
  return (
    <label>{label}
      <input value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required />
    </label>
  );
}

/** Parol (yoki Telegram) tasdiqlangach ikkinchi bosqich */
export function MfaStep() {
  const { mfaToken, start, cancelMfa } = useAuth();
  const { t, errorText } = useUi();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const send = async (e) => {
    e.preventDefault();
    setError('');
    try {
      start((await api.post('/auth/mfa/verify', { mfaToken, code })).data);
    } catch (err) {
      setError(errorText(err));
      setCode('');
    }
  };
  return (
    <div className="page narrow">
      <h1>{t('mfa.title')}</h1>
      <p>{t('mfa.prompt')}</p>
      <form className="form" onSubmit={send}>
        <CodeInput value={code} onChange={setCode} label={t('mfa.code')} />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary">{t('login')}</button>
        <button type="button" className="btn ghost" onClick={cancelMfa}>{t('cancel')}</button>
      </form>
    </div>
  );
}

export function MfaSettings() {
  const { user, setUser } = useAuth();
  const { t, errorText } = useUi();
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const run = async (fn) => {
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(errorText(err));
    }
  };
  const done = (data) => { setUser(data.user); setSetup(null); setCode(''); setPassword(''); };

  return (
    <section className="mfa">
      <h2>{t('mfa.title')}</h2>
      <p className="muted">{t('mfa.about')}</p>
      {user.mfaEnabled ? (
        <form className="form" onSubmit={(e) => { e.preventDefault(); run(async () => done((await api.post('/auth/mfa/disable', { password, code })).data)); }}>
          <p><b>{t('mfa.on')}</b></p>
          <label>{t('a.currentPassword')}<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <CodeInput value={code} onChange={setCode} label={t('mfa.code')} />
          <button className="btn">{t('mfa.disable')}</button>
        </form>
      ) : setup ? (
        <form className="form" onSubmit={(e) => { e.preventDefault(); run(async () => done((await api.post('/auth/mfa/enable', { code })).data)); }}>
          <p>{t('mfa.addKey')}</p>
          <code className="mfa-key">{setup.secret.match(/.{1,4}/g).join(' ')}</code>
          <p><a href={setup.uri}>{t('mfa.openApp')}</a></p>
          <CodeInput value={code} onChange={setCode} label={t('mfa.code')} />
          <button className="btn primary">{t('mfa.enable')}</button>
        </form>
      ) : (
        <button type="button" className="btn primary" onClick={() => run(async () => setSetup((await api.post('/auth/mfa/setup')).data))}>{t('mfa.enable')}</button>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
