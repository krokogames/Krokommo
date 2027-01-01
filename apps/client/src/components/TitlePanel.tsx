import { useState } from 'react';
import type { GameState, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface TitlePanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function TitlePanel({ state, onState, hidden = false }: TitlePanelProps) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);

  const run = async (action: () => Promise<{ state: GameState }>, message: TranslationKey) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await action();
      onState(result.state);
      setNotice(t(message));
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      const known = ['invalidInput', 'titleLocked', 'titleNotEquipped'] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel titles-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('titles')}</h2>
      </div>
      <p className="muted">{t('titlesDescription')}</p>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      <div className="quest-grid">
        {state.titles.map(({ definition, unlocked, equipped }) => (
          <article key={definition.id} className="quest-card title-card">
            <div className="quest-heading">
              <h3>{definition.name[locale]}</h3>
              {equipped && <span className="owned-badge">{t('equipped')}</span>}
            </div>
            <p className="muted">{definition.description[locale]}</p>
            {!unlocked && <p className="item-meta">{t('titleLocked')}</p>}
            <div className="button-row">
              {equipped ? (
                <button type="button" disabled={busy} onClick={() => void run(() => api.unequipTitle(), 'titleUnequipped')}>
                  {t('unequip')}
                </button>
              ) : (
                <button
                  type="button"
                  className="primary"
                  disabled={busy || !unlocked}
                  onClick={() => void run(() => api.equipTitle(definition.id), 'titleEquipped')}
                >
                  {t('equipTitle')}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
