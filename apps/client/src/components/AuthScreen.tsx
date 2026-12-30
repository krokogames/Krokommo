import { useState, type FormEvent } from 'react';
import type { AuthResponse, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface AuthScreenProps {
  onAuthenticated: (response: AuthResponse) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const { t, locale, setLocale } = useI18n();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setShowError(false);
    try {
      const response = mode === 'login'
        ? await api.login({ username, password })
        : await api.register({ username, password, locale });
      onAuthenticated(response);
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      setError(code === 'invalidCredentials' || code === 'usernameTaken' || code === 'invalidInput' || code === 'registrationDisabled' ? code : 'errorGeneric');
      setShowError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-screen">
      <section className="auth-hero">
        <p className="eyebrow">AURELIA ARENA</p>
        <h1>{t('appTitle')}</h1>
        <p>{t('appTagline')}</p>
      </section>
      <section className="panel auth-panel">
        <div className="language-switch" aria-label={t('language')}>
          <button type="button" className={locale === 'en' ? 'active' : ''} onClick={() => setLocale('en')}>EN</button>
          <button type="button" className={locale === 'cs' ? 'active' : ''} onClick={() => setLocale('cs')}>CS</button>
        </div>
        <div className="mode-switch">
          <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>{t('login')}</button>
          <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>{t('register')}</button>
        </div>
        <p className="muted">{mode === 'login' ? t('loginToPlay') : t('registerToPlay')}</p>
        <form onSubmit={submit} className="stack">
          <label>
            {t('username')}
            <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required />
          </label>
          <label>
            {t('password')}
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required />
          </label>
          {showError && <p className="error">{t(error)}</p>}
          <button type="submit" className="primary" disabled={busy}>
            {mode === 'login' ? t('login') : t('register')}
          </button>
        </form>
      </section>
    </main>
  );
}
