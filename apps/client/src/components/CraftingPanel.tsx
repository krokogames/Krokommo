import { useState } from 'react';
import { craftingRecipes, getShopItem, type GameState, type TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface CraftingPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function CraftingPanel({ state, onState, hidden = false }: CraftingPanelProps) {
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
      const known = ['trainingBlocksActions', 'needGold', 'alreadyOwned', 'itemNotOwned', 'invalidInput'] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  const trainingActive = Boolean(state.player.training);

  return (
    <section className="panel crafting-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('crafting')}</h2>
      </div>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      <div className="quest-grid crafting-list">
        {craftingRecipes.map((recipe) => {
          const resultItem = getShopItem(recipe.resultItemId);
          const requiredItem = recipe.requiredItemId ? getShopItem(recipe.requiredItemId) : undefined;
          if (!resultItem) {
            return null;
          }
          const ownedResult = state.inventory.some((item) => item.itemId === resultItem.id);
          const requiredOwned = requiredItem
            ? state.inventory.some((item) => item.itemId === requiredItem.id)
            : true;
          const available = recipe.kind === 'craft' || requiredOwned;
          return (
            <article key={recipe.id} className="quest-card crafting-card">
              <div className="quest-heading">
                <h3>{resultItem.icon} {resultItem.name[locale]}</h3>
                <span className="difficulty">{recipe.goldCost} {t('gold')}</span>
              </div>
              <p className="muted">{recipe.description[locale]}</p>
              {requiredItem && (
                <p className="item-meta">{t('requiredItem')}: {requiredItem.name[locale]}</p>
              )}
              {recipe.kind === 'upgrade' && !requiredOwned && !ownedResult && (
                <p className="muted">{t('itemNotOwned')}</p>
              )}
              <div className="button-row">
                {ownedResult ? (
                  <span className="owned-badge">{t('owned')}</span>
                ) : (
                  <button
                    type="button"
                    className="primary"
                    disabled={busy || trainingActive || !available || state.player.gold < recipe.goldCost}
                    onClick={() => void run(() => api.craftItem(recipe.id), recipe.kind === 'craft' ? 'crafted' : 'upgradedItem')}
                  >
                    {t(recipe.kind === 'craft' ? 'craftItem' : 'upgradeItem')}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
