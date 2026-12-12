import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import TelegramLogin from '../components/TelegramLogin.jsx';
import { MfaStep } from '../components/Mfa.jsx';
import { useAuth } from '../auth.jsx';
import { useUi, useSeo } from '../ui.jsx';

function Form({ title, fields, submit, onSubmit, children }) {
  const { t, errorText } = useUi();
  const [values, setValues] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useSeo(title);
  const send = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSubmit(values);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="page narrow">
      <h1>{title}</h1>
      <form className="form" onSubmit={send}>
        {fields.map(([name, label, type = 'text', extra = {}]) => (
          <label key={name}>{t(label)}
            <input type={type} name={name} required value={values[name] ?? ''} onChange={(e) => setValues({ ...values, [name]: e.target.value })} {...extra} />
          </label>
        ))}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{submit}</button>
      </form>
      {children}
    </div>
  );
}

const newPassword = ['password', 'a.passwordHint', 'password', { minLength: 8, maxLength: 72, autoComplete: 'new-password' }];
export const DevLink = ({ url }) => {
  const { t } = useUi();
  return url ? <p className="notice"><a href={url}>{t('a.devLink')}</a></p> : null;
};

export function Login() {
  const { user, login, mfaToken } = useAuth();
  const { t } = useUi();
  const from = useLocation().state?.from || '/';
  if (user) return <Navigate to={from} replace />;
  if (mfaToken) return <MfaStep />;
  return (
    <Form title={t('login')} submit={t('login')} onSubmit={login} fields={[['email', 'a.email', 'email', { autoComplete: 'email' }], ['password', 'a.password', 'password', { autoComplete: 'current-password' }]]}>
      <TelegramLogin />
      <p><Link to="/forgot-password">{t('a.forgot')}</Link></p>
      <p><Link to="/register" state={{ from }}>{t('register')}</Link></p>
    </Form>
  );
}

export function Register() {
  const { user, register } = useAuth();
  const { t } = useUi();
  const navigate = useNavigate();
  const [devLink, setDevLink] = useState(null);
  if (user && devLink === null) return <Navigate to="/profile" replace />;
  if (devLink) return <div className="page narrow"><h1>{t('register')}</h1><p>{t('a.verifyNeeded')}</p><DevLink url={devLink} /></div>;
  return (
    <Form title={t('register')} submit={t('register')}
      fields={[['firstName', 'a.firstName', 'text', { maxLength: 50 }], ['lastName', 'a.lastName', 'text', { required: false, maxLength: 50 }], ['email', 'a.email', 'email', { autoComplete: 'email' }], newPassword]}
      onSubmit={async (v) => {
        setDevLink('');
        try {
          const data = await register(v);
          if (data.devLink) setDevLink(data.devLink);
          else navigate('/profile');
        } catch (e) {
          setDevLink(null);
          throw e;
        }
      }}>
      <TelegramLogin />
      <p><Link to="/login">{t('login')}</Link></p>
    </Form>
  );
}

export function Forgot() {
  const { t } = useUi();
  const [result, setResult] = useState(null);
  return (
    <Form title={t('a.forgot')} submit={t('a.sendLink')} fields={[['email', 'a.email', 'email']]} onSubmit={async (v) => setResult((await api.post('/auth/forgot-password', v)).data)}>
      {result && <><p className="notice" role="status">{t('a.linkSent')}</p><DevLink url={result.devLink} /></>}
    </Form>
  );
}

export function Reset() {
  const { t } = useUi();
  const token = useSearchParams()[0].get('token');
  const [done, setDone] = useState(false);
  if (done) return <div className="page narrow"><p>{t('a.resetDone')}</p><Link className="btn primary" to="/login">{t('login')}</Link></div>;
  return <Form title={t('a.newPassword')} submit={t('a.setPassword')} fields={[newPassword]} onSubmit={async (v) => { await api.post('/auth/reset-password', { token, ...v }); setDone(true); }} />;
}

export function Verify() {
  const { t, errorText } = useUi();
  const { user, reload } = useAuth();
  const token = useSearchParams()[0].get('token');
  const [status, setStatus] = useState({ done: false, error: null });
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current || user === undefined) return;
    sent.current = true; // token bir martalik
    api.post('/auth/verify-email', { token })
      .then(async () => { setStatus({ done: true }); if (user) await reload(); })
      .catch((error) => setStatus({ error }));
  }, [token, user, reload]);
  useSeo(t('a.email'));
  return (
    <div className="page narrow">
      <p role="status">{status.error ? errorText(status.error) : status.done ? t('a.verified') : t('a.verifying')}</p>
      <Link className="btn primary" to="/">{t('goHome')}</Link>
    </div>
  );
}
