import { useEffect, useState, type FormEvent } from 'react';
import { getPaymentReward, type AdminPaymentSettings, type AdminSecurityOverview, type GopayPaymentSettings, type PaypalPaymentSettings, type PaymentRecord, type PaymentStatus, type ShopConfig, type TranslationKey } from '@krokommo/shared';
import { adminApi, api, ApiError, clearToken, getToken, saveToken } from '../api.js';
import { useI18n } from '../i18n.js';

function parseItems(value: string): ShopConfig['items'] | null {
  try {
    const items = JSON.parse(value) as ShopConfig['items'];
    return Array.isArray(items) ? items : null;
  } catch {
    return null;
  }
}

const paymentStatusKeys: Record<PaymentStatus, TranslationKey> = {
  pending: 'paymentStatusPending',
  paid: 'paymentStatusPaid',
  failed: 'paymentStatusFailed',
  cancelled: 'paymentStatusCancelled'
};

const paymentPackageKeys: Record<string, TranslationKey> = {
  starter: 'paymentPackageStarter',
  warrior: 'paymentPackageWarrior',
  champion: 'paymentPackageChampion',
  'ruby-starter': 'paymentPackageRubyStarter',
  'ruby-warrior': 'paymentPackageRubyWarrior',
  'ruby-champion': 'paymentPackageRubyChampion'
};

function getErrorKey(cause: unknown): TranslationKey {
  if (cause instanceof ApiError && cause.code === 'notAdmin') {
    return 'notAdmin';
  }
  if (cause instanceof ApiError && cause.code === 'invalidCredentials') {
    return 'invalidCredentials';
  }
  if (cause instanceof ApiError && cause.code === 'invalidInput') {
    return 'invalidInput';
  }
  if (cause instanceof ApiError && cause.code === 'paymentProviderNotConfigured') {
    return 'paymentProviderNotConfigured';
  }
  if (cause instanceof ApiError && cause.code === 'paymentsUnavailable') {
    return 'paymentsUnavailable';
  }
  return 'errorGeneric';
}

export function AdminPanel() {
  const { t } = useI18n();
  const [token, setToken] = useState<string | null>(() => getToken());
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [config, setConfig] = useState<ShopConfig | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [paymentSettings, setPaymentSettings] = useState<AdminPaymentSettings | null>(null);
  const [securityOverview, setSecurityOverview] = useState<AdminSecurityOverview | null>(null);
  const [itemsText, setItemsText] = useState('');
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadConfig = async () => {
    const [result, paymentResult, paymentSettingsResult, securityResult] = await Promise.all([
      adminApi.getConfig(),
      adminApi.getPayments(),
      adminApi.getPaymentSettings(),
      adminApi.getSecurityOverview()
    ]);
    setConfig(result);
    setPayments(paymentResult.payments);
    setPaymentSettings(paymentSettingsResult);
    setSecurityOverview(securityResult);
    setItemsText(JSON.stringify(result.items, null, 2));
  };

  const handleConfigError = (cause: unknown) => {
    const key = getErrorKey(cause);
    if (key === 'invalidCredentials') {
      clearToken();
    }
    setToken(null);
    setError(key);
  };

  useEffect(() => {
    if (token) {
      void loadConfig().catch(handleConfigError);
    }
  }, [token]);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.login({ username, password });
      saveToken(result.token);
      setToken(result.token);
    } catch (cause) {
      setError(getErrorKey(cause));
      setBusy(false);
      return;
    }
    try {
      await loadConfig();
    } catch (cause) {
      handleConfigError(cause);
    } finally {
      setBusy(false);
    }
  };

  const updateConfig = <K extends keyof ShopConfig>(key: K, value: ShopConfig[K]) => {
    setConfig((current) => current ? { ...current, [key]: value } : current);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    const items = parseItems(itemsText);
    if (!items) {
      setError('invalidJson');
      setBusy(false);
      return;
    }
    try {
      if (!config) {
        setError('errorGeneric');
        return;
      }
      const result = await adminApi.saveConfig({ ...config, items });
      setConfig(result);
      setItemsText(JSON.stringify(result.items, null, 2));
      setNotice(t('configSaved'));
    } catch (cause) {
      setError(getErrorKey(cause));
    } finally {
      setBusy(false);
    }
  };

  const updatePaymentProvider = (provider: 'paypal' | 'gopay', enabled: boolean) => {
    setPaymentSettings((current) => current ? {
      ...current,
      settings: {
        ...current.settings,
        providers: { ...current.settings.providers, [provider]: enabled }
      }
    } : current);
  };

  const updatePaypalSettings = (update: Partial<PaypalPaymentSettings>) => {
    setPaymentSettings((current) => current ? {
      ...current,
      settings: {
        ...current.settings,
        providerSettings: {
          ...current.settings.providerSettings,
          paypal: { ...current.settings.providerSettings.paypal, ...update }
        }
      }
    } : current);
  };

  const updateGopaySettings = (update: Partial<GopayPaymentSettings>) => {
    setPaymentSettings((current) => current ? {
      ...current,
      settings: {
        ...current.settings,
        providerSettings: {
          ...current.settings.providerSettings,
          gopay: { ...current.settings.providerSettings.gopay, ...update }
        }
      }
    } : current);
  };

  const updatePackageReward = (packageId: string, rewardAmount: number) => {
    setPaymentSettings((current) => current ? {
      ...current,
      settings: {
        ...current.settings,
        packages: current.settings.packages.map((item) => {
          if (item.id !== packageId) {
            return item;
          }
          return getPaymentReward(item).currency === 'rubies'
            ? { ...item, rubyReward: rewardAmount }
            : { ...item, goldReward: rewardAmount };
        })
      }
    } : current);
  };

  const savePaymentSettings = async () => {
    if (!paymentSettings) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await adminApi.savePaymentSettings(paymentSettings.settings);
      setPaymentSettings(result);
      setNotice(t('paymentSettingsSaved'));
    } catch (cause) {
      setError(getErrorKey(cause));
    } finally {
      setBusy(false);
    }
  };

  const addItem = () => {
    const items = parseItems(itemsText);
    if (!items) {
      setError('invalidJson');
      return;
    }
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
  };

  const logout = () => {
    clearToken();
    setToken(null);
    setConfig(null);
    setPayments([]);
    setPaymentSettings(null);
    setSecurityOverview(null);
  };

  return (
    <main className="auth-screen">
      <section className="panel auth-panel">
        <h1>{t('adminPanel')}</h1>
        {!token ? (
          <form onSubmit={login} className="stack">
            <label>{t('username')}<input value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
            <label>{t('password')}<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            {error && <p className="error">{t(error)}</p>}
            <button type="submit" className="primary" disabled={busy}>{t('login')}</button>
          </form>
        ) : (
          <div className="stack">
            <div className="button-row">
              <button type="button" className="primary" onClick={() => void save()} disabled={busy || !config}>{t('saveConfig')}</button>
              <button type="button" onClick={addItem}>{t('addItem')}</button>
              <button type="button" onClick={logout}>{t('logout')}</button>
            </div>
            {securityOverview && (
              <section className="admin-security" aria-labelledby="admin-security-title">
                <h2 id="admin-security-title">{t('adminSecurity')}</h2>
                <p className="muted">{t('adminSecurityDescription')}</p>
                <dl className="security-overview-grid">
                  <div><dt>{t('securityJwt')}</dt><dd>{securityOverview.jwtAlgorithm}</dd></div>
                  <div><dt>{t('securityPasswordHash')}</dt><dd>{securityOverview.passwordHashAlgorithm}</dd></div>
                  <div><dt>{t('securityAdminAuthorization')}</dt><dd>{t('securityDatabaseAuthorization')}</dd></div>
                  <div><dt>{t('securityWebSocket')}</dt><dd>{t('securityJwtAuthentication')}</dd></div>
                  <div>
                    <dt>{t('securityApiKeys')}</dt>
                    <dd>
                      {securityOverview.apiKeys.enabled ? t('securityEnabled') : t('securityDisabled')}
                      {' · '}{securityOverview.apiKeys.hashAlgorithm}
                    </dd>
                  </div>
                  <div>
                    <dt>{t('securityApiKeyScopes')}</dt>
                    <dd>{securityOverview.apiKeys.scopes.map((scope) => t(scope)).join(' · ')}</dd>
                  </div>
                  <div>
                    <dt>{t('securityRateLimits')}</dt>
                    <dd>{t('securityRateLimitSummary', {
                      general: securityOverview.rateLimits.general,
                      auth: securityOverview.rateLimits.auth,
                      apiKey: securityOverview.rateLimits.apiKey,
                      window: securityOverview.rateLimits.windowSeconds
                    })}</dd>
                  </div>
                  <div><dt>{t('securityRateLimitStorage')}</dt><dd>{t('securityMemoryRateLimit')}</dd></div>
                  <div className="security-overview-wide">
                    <dt>{t('securityHeaders')}</dt>
                    <dd>{securityOverview.securityHeaders.join(' · ')}</dd>
                  </div>
                  <div className="security-overview-wide">
                    <dt>{t('securityPaymentWebhooks')}</dt>
                    <dd>
                      {t('paypal')}: {securityOverview.paymentWebhooks.paypal ? t('securityConfigured') : t('securityNotConfigured')}
                      {' · '}{t('gopay')}: {securityOverview.paymentWebhooks.gopay ? t('securityConfigured') : t('securityNotConfigured')}
                    </dd>
                  </div>
                </dl>
                <p>
                  <a href="https://github.com/krokogames/Krokommo/blob/main/docs/API.md" target="_blank" rel="noreferrer">
                    {t('apiDocumentation')}
                  </a>
                </p>
              </section>
            )}
            <div className="admin-settings">
              <label>{t('shopRotationHours')}<input type="number" min={1} max={168} value={config?.rotationHours ?? 5} onChange={(event) => updateConfig('rotationHours', Number(event.target.value))} /></label>
              <label>{t('trainingDurationMinutes')}<input type="number" min={1} value={config?.trainingDurationMinutes ?? 60} onChange={(event) => updateConfig('trainingDurationMinutes', Number(event.target.value))} /></label>
              <label>{t('trainingRewardXp')}<input type="number" min={0} value={config?.trainingRewardXp ?? 60} onChange={(event) => updateConfig('trainingRewardXp', Number(event.target.value))} /></label>
              <label>{t('trainingRewardGold')}<input type="number" min={0} value={config?.trainingRewardGold ?? 25} onChange={(event) => updateConfig('trainingRewardGold', Number(event.target.value))} /></label>
              <label>{t('tavernQuestCount')}<input type="number" min={1} max={10} value={config?.tavernQuestCount ?? 3} onChange={(event) => updateConfig('tavernQuestCount', Number(event.target.value))} /></label>
              <label>{t('tavernMinDuration')}<input type="number" min={1} value={config?.tavernMinDurationMinutes ?? 5} onChange={(event) => updateConfig('tavernMinDurationMinutes', Number(event.target.value))} /></label>
              <label>{t('tavernMaxDuration')}<input type="number" min={1} value={config?.tavernMaxDurationMinutes ?? 30} onChange={(event) => updateConfig('tavernMaxDurationMinutes', Number(event.target.value))} /></label>
              <label className="checkbox-label"><input type="checkbox" checked={config?.arenaEnabled ?? true} onChange={(event) => updateConfig('arenaEnabled', event.target.checked)} />{t('arenaEnabled')}</label>
              <label className="checkbox-label"><input type="checkbox" checked={config?.tavernEnabled ?? true} onChange={(event) => updateConfig('tavernEnabled', event.target.checked)} />{t('tavernEnabled')}</label>
              <label className="checkbox-label"><input type="checkbox" checked={config?.registrationEnabled ?? true} onChange={(event) => updateConfig('registrationEnabled', event.target.checked)} />{t('registrationEnabled')}</label>
            </div>
            <label>{t('itemsJson')}<textarea className="admin-json" value={itemsText} onChange={(event) => setItemsText(event.target.value)} rows={24} /></label>
            {paymentSettings && (
              <div>
                <h2>{t('paymentSettings')}</h2>
                <div className="admin-settings">
                  {(['paypal', 'gopay'] as const).map((provider) => {
                    const configured = paymentSettings.configuredProviders.includes(provider);
                    return (
                      <label className="checkbox-label" key={provider}>
                        <input
                          type="checkbox"
                          checked={paymentSettings.settings.providers[provider]}
                          disabled={busy || (!configured && !paymentSettings.settings.providers[provider])}
                          onChange={(event) => updatePaymentProvider(provider, event.target.checked)}
                        />
                        {t(provider)}
                        {!configured && <small> — {t('paymentProviderNotConfigured')}</small>}
                      </label>
                    );
                  })}
                  <section className="admin-payment-provider" aria-labelledby="paypal-settings-title">
                    <h3 id="paypal-settings-title">{t('paypal')}</h3>
                    <div className="admin-settings">
                      <label>{t('paymentEnvironment')}
                        <select
                          value={paymentSettings.settings.providerSettings.paypal.environment}
                          disabled={busy}
                          onChange={(event) => updatePaypalSettings({ environment: event.target.value as PaypalPaymentSettings['environment'] })}
                        >
                          <option value="sandbox">{t('paymentSandbox')}</option>
                          <option value="live">{t('paymentLive')}</option>
                        </select>
                      </label>
                      <label>{t('paymentReturnUrl')}
                        <input
                          type="url"
                          value={paymentSettings.settings.providerSettings.paypal.returnUrl}
                          disabled={busy}
                          onChange={(event) => updatePaypalSettings({ returnUrl: event.target.value })}
                        />
                      </label>
                      <label>{t('paymentCancelUrl')}
                        <input
                          type="url"
                          value={paymentSettings.settings.providerSettings.paypal.cancelUrl}
                          disabled={busy}
                          onChange={(event) => updatePaypalSettings({ cancelUrl: event.target.value })}
                        />
                      </label>
                    </div>
                  </section>
                  <section className="admin-payment-provider" aria-labelledby="gopay-settings-title">
                    <h3 id="gopay-settings-title">{t('gopay')}</h3>
                    <div className="admin-settings">
                      <label>{t('paymentEnvironment')}
                        <select
                          value={paymentSettings.settings.providerSettings.gopay.environment}
                          disabled={busy}
                          onChange={(event) => updateGopaySettings({ environment: event.target.value as GopayPaymentSettings['environment'] })}
                        >
                          <option value="test">{t('paymentTest')}</option>
                          <option value="production">{t('paymentProduction')}</option>
                        </select>
                      </label>
                      <label>{t('paymentReturnUrl')}
                        <input
                          type="url"
                          value={paymentSettings.settings.providerSettings.gopay.returnUrl}
                          disabled={busy}
                          onChange={(event) => updateGopaySettings({ returnUrl: event.target.value })}
                        />
                      </label>
                      <label>{t('paymentNotificationUrl')}
                        <input
                          type="url"
                          value={paymentSettings.settings.providerSettings.gopay.notificationUrl}
                          disabled={busy}
                          onChange={(event) => updateGopaySettings({ notificationUrl: event.target.value })}
                        />
                      </label>
                    </div>
                  </section>
                  <p className="muted admin-payment-credentials-hint">{t('paymentProviderSettingsHint')}</p>
                  {paymentSettings.settings.packages.map((paymentPackage) => {
                    const reward = getPaymentReward(paymentPackage);
                    return (
                      <label key={paymentPackage.id}>
                        {t(paymentPackageKeys[paymentPackage.id] ?? 'payments')} · {paymentPackage.amountCzk} CZK · {t(reward.currency === 'rubies' ? 'rewardRubies' : 'rewardGold')}
                        <input
                          type="number"
                          min={0}
                          max={1000000}
                          step={1}
                          value={reward.amount}
                          onChange={(event) => updatePackageReward(paymentPackage.id, Number(event.target.value))}
                        />
                      </label>
                    );
                  })}
                </div>
                <button type="button" onClick={() => void savePaymentSettings()} disabled={busy}>
                  {t('savePaymentSettings')}
                </button>
              </div>
            )}
            {notice && <p className="victory">{notice}</p>}
            {error && <p className="error">{t(error)}</p>}
            {payments.length > 0 && (
              <div>
                <h2>{t('payments')}</h2>
                <ul className="battle-list">
                  {payments.slice(0, 10).map((payment) => {
                    const reward = getPaymentReward(payment);
                    return (
                      <li key={payment.id}>
                        <strong>{t(payment.provider)}</strong>
                        <span>{payment.amountCzk} CZK · +{reward.amount} {t(reward.currency === 'rubies' ? 'rubies' : 'gold')}</span>
                        <small>{t(paymentStatusKeys[payment.status])}</small>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {config && <p className="muted">{config.items.length} items</p>}
          </div>
        )}
      </section>
    </main>
  );
}
