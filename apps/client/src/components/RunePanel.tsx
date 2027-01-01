import { useState } from 'react';
import type { GameState, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface RunePanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function RunePanel({ state, onState, hidden = false }: RunePanelProps) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);

  const apply = async (runeId: string, inventoryItemId: string) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await api.applyRune(runeId, inventoryItemId);
      onState(result.state);
      setNotice(t('runeApplied'));
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      const known = ['invalidInput', 'needGold', 'itemNotOwned', 'itemListed', 'runeAlreadyApplied'] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel runes-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('runes')}</h2>
      </div>
      <p className="muted">{t('runesDescription')}</p>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      <div className="quest-grid">
        {state.runes.map((rune) => (
          <article key={rune.id} className="quest-card rune-card">
            <h3>{rune.name[locale]}</h3>
            <p className="muted">{rune.description[locale]}</p>
            <p className="item-meta">{rune.cost} {t('gold')}</p>
          </article>
        ))}
      </div>
      <h3>{t('inventory')}</h3>
      {state.inventory.length === 0 ? (
        <p className="muted">{t('noInventory')}</p>
      ) : (
        <div className="quest-grid">
          {state.inventory.map((inventoryItem) => {
            const item = state.items.find((candidate) => candidate.id === inventoryItem.itemId);
            const appliedRune = state.runes.find((rune) => rune.id === inventoryItem.runeId);
            return (
              <article key={inventoryItem.id} className="quest-card rune-item-card">
                <div className="quest-heading">
                  <h3>{item ? `${item.icon} ${item.name[locale]}` : inventoryItem.itemId}</h3>
                  {inventoryItem.equipped && <span className="owned-badge">{t('equipped')}</span>}
                </div>
                <p className="muted">{appliedRune ? appliedRune.name[locale] : t('noRune')}</p>
                {!appliedRune && !inventoryItem.marketListed && (
                  <div className="button-row rune-actions">
                    {state.runes.map((rune) => (
                      <button
                        key={rune.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void apply(rune.id, inventoryItem.id)}
                      >
                        {rune.name[locale]} · {rune.cost} {t('gold')}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
