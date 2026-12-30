import { useEffect, useState, type FormEvent } from 'react';
import type { ShopConfig } from '@krokommo/shared';
import { adminApi, clearAdminToken, getAdminToken, saveAdminToken } from '../api.js';
import { useI18n } from '../i18n.js';

export function AdminPanel() {
  const { t } = useI18n();
  const [token, setToken] = useState<string | null>(() => getAdminToken());
  const [password, setPassword] = useState('');
  const [config, setConfig] = useState<ShopConfig | null>(null);
  const [itemsText, setItemsText] = useState('');
  const [rotationHours, setRotationHours] = useState(5);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadConfig = async () => {
    const result = await adminApi.getConfig();
    setConfig(result);
    setItemsText(JSON.stringify(result.items, null, 2));
    setRotationHours(result.rotationHours);
  };

  useEffect(() => {
    if (token) {
      void loadConfig().catch(() => {
        clearAdminToken();
        setToken(null);
      });
    }
  }, [token]);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await adminApi.login(password);
      saveAdminToken(result.token);
      setToken(result.token);
      await loadConfig();
    } catch {
      setError(t('invalidCredentials'));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const items = JSON.parse(itemsText) as ShopConfig['items'];
      if (!Array.isArray(items)) {
        throw new Error('Items must be an array.');
      }
      const result = await adminApi.saveConfig({ items, rotationHours });
      setConfig(result);
      setItemsText(JSON.stringify(result.items, null, 2));
      setNotice(t('configSaved'));
    } catch {
      setError(t('invalidJson'));
    } finally {
      setBusy(false);
    }
  };

  const addItem = () => {
    try {
      const items = JSON.parse(itemsText) as ShopConfig['items'];
      items.push({
        id: `new-item-${Date.now()}`,
        slot: 'armor',
        rarity: 'common',
        name: { en: 'New item', cs: 'Nový předmět' },
        description: { en: 'New item description', cs: 'Popis nového předmětu' },
        icon: '📦',
        price: 0,
        attackBonus: 0,
        defenseBonus: 0,
        maxHealthBonus: 0
      });
      setItemsText(JSON.stringify(items, null, 2));
    } catch {
      setError(t('invalidJson'));
    }
  };

  const logout = () => {
    clearAdminToken();
    setToken(null);
    setConfig(null);
  };

  return (
    <main className="auth-screen">
      <section className="panel auth-panel">
        <h1>{t('adminPanel')}</h1>
        {!token ? (
          <form onSubmit={login} className="stack">
            <label>{t('password')}<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            {error && <p className="error">{error}</p>}
            <button type="submit" className="primary" disabled={busy}>{t('login')}</button>
          </form>
        ) : (
          <div className="stack">
            <div className="button-row">
              <button type="button" className="primary" onClick={() => void save()} disabled={busy}>{t('saveConfig')}</button>
              <button type="button" onClick={addItem}>{t('addItem')}</button>
              <button type="button" onClick={logout}>{t('logout')}</button>
            </div>
            <label>{t('shopRotationHours')}<input type="number" min={1} max={168} value={rotationHours} onChange={(event) => setRotationHours(Number(event.target.value))} /></label>
            <label>{t('itemsJson')}<textarea className="admin-json" value={itemsText} onChange={(event) => setItemsText(event.target.value)} rows={24} /></label>
            {notice && <p className="victory">{notice}</p>}
            {error && <p className="error">{error}</p>}
            {config && <p className="muted">{config.items.length} items</p>}
          </div>
        )}
      </section>
    </main>
  );
}
