import { useEffect, useState } from 'react';
import type { AuthResponse, GameState } from '@krokommo/shared';
import { api, clearToken, getToken, saveToken } from './api.js';
import { AdminPanel } from './components/AdminPanel.js';
import { AuthScreen } from './components/AuthScreen.js';
import { GameScreen } from './components/GameScreen.js';
import { useI18n } from './i18n.js';

export function App() {
  const { t, setLocale } = useI18n();
  const [token, setToken] = useState<string | null>(() => getToken());
  const [state, setState] = useState<GameState | null>(null);
  const [checking, setChecking] = useState(Boolean(token));

  useEffect(() => {
    if (!token) {
      setChecking(false);
      return;
    }
    setChecking(true);
    void api.getState().then(setState).catch(() => {
      clearToken();
      setToken(null);
      setState(null);
    }).finally(() => setChecking(false));
  }, [token]);

  const authenticated = (response: AuthResponse) => {
    saveToken(response.token);
    setLocale(response.user.locale);
    setState(response.state);
    setToken(response.token);
    setChecking(false);
  };

  const logout = () => {
    clearToken();
    setToken(null);
    setState(null);
  };

  if (window.location.pathname.startsWith('/admin')) {
    return <AdminPanel />;
  }

  if (checking) {
    return <main className="auth-screen"><p className="loading">{t('connecting')}</p></main>;
  }

  if (token && state) {
    return <GameScreen state={state} onState={setState} onLogout={logout} />;
  }

  return <AuthScreen onAuthenticated={authenticated} />;
}
