import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { ApiKeyRecord, ApiKeyScope, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

export function SecurityPanel({ hidden = false }: { hidden?: boolean }) {
  const { t, locale } = useI18n();
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<ApiKeyScope[]>(['game:read']);
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleError = (cause: unknown) => {
    const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
    const known = ['invalidInput', 'invalidCredentials', 'apiKeysUnavailable', 'rateLimitExceeded'] as TranslationKey[];
    setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
  };

  const load = useCallback(async () => {
    const result = await api.getApiKeys();
    setKeys(result.keys);
    setError(null);
  }, []);

  useEffect(() => {
    if (!hidden) {
      void load().catch(handleError);
    }
  }, [hidden, load]);

  const toggleScope = (scope: ApiKeyScope) => {
    setScopes((current) => current.includes(scope)
      ? current.filter((candidate) => candidate !== scope)
      : [...current, scope]);
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || scopes.length === 0) {
      setError('invalidInput');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.createApiKey({ name, scopes });
      setKeys((current) => [result.key, ...current.filter((key) => key.id !== result.key.id)]);
      setSecret(result.secret);
      setName('');
      setScopes(['game:read']);
      setNotice(t('apiKeyCreated'));
    } catch (cause) {
      handleError(cause);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (keyId: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.revokeApiKey(keyId);
      setKeys((current) => current.map((key) => key.id === keyId ? updated : key));
      setSecret(null);
      setNotice(t('apiKeyRevoked'));
    } catch (cause) {
      handleError(cause);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel security-panel" hidden={hidden}>
      <h2>{t('apiSecurity')}</h2>
      <p className="muted">{t('apiSecurityDescription')}</p>
      <p>
        <a href="https://github.com/krokogames/Krokommo/blob/main/docs/API.md" target="_blank" rel="noreferrer">
          {t('apiDocumentation')}
        </a>
      </p>
      {notice && <div className="notice">{notice}</div>}
      {error && <div className="error-banner">{t(error)}</div>}
      {secret && (
        <div className="api-key-secret">
          <strong>{t('apiKeySecretTitle')}</strong>
          <code className="api-key-secret-value">{secret}</code>
          <p className="muted">{t('apiKeySecretWarning')}</p>
          <button type="button" onClick={() => setSecret(null)}>{t('dismiss')}</button>
        </div>
      )}
      <form onSubmit={create} className="stack api-key-form">
        <label>
          {t('apiKeyName')}
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
        </label>
        <fieldset>
          <legend>{t('apiKeyScopes')}</legend>
          <label className="checkbox-label">
            <input type="checkbox" checked={scopes.includes('game:read')} onChange={() => toggleScope('game:read')} />
            {t('game:read')}
          </label>
          <label className="checkbox-label">
            <input type="checkbox" checked={scopes.includes('game:write')} onChange={() => toggleScope('game:write')} />
            {t('game:write')}
          </label>
        </fieldset>
        <button type="submit" className="primary" disabled={busy || scopes.length === 0}>
          {t('createApiKey')}
        </button>
      </form>
      <h3>{t('yourApiKeys')}</h3>
      {keys.length === 0 ? (
        <p className="muted">{t('noApiKeys')}</p>
      ) : (
        <ul className="api-key-list">
          {keys.map((key) => (
            <li key={key.id}>
              <div>
                <strong>{key.name}</strong>
                <small>{key.scopes.map((scope) => t(scope)).join(' · ')}</small>
                <small>
                  {t('createdAt')}: {new Date(key.createdAt).toLocaleString(locale)}
                  {' · '}{t('lastUsedAt')}: {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleString(locale) : '—'}
                </small>
              </div>
              {key.revokedAt ? (
                <span className="owned-badge">{t('revoked')}</span>
              ) : (
                <button type="button" disabled={busy} onClick={() => void revoke(key.id)}>
                  {t('revokeApiKey')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
