import { useState } from 'react';
import { getItemRubyPrice, type GameState, type TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface ShopProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function Shop({ state, onState, hidden = false }: ShopProps) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);
  const visibleItems = state.player.shopRotation
    ? state.items.filter((item) => state.player.shopRotation?.itemIds.includes(item.id))
    : state.items;

  const run = async (action: () => Promise<{ state: GameState }>, message: TranslationKey) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await action();
      onState(result.state);
      setNotice(t(message));
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      setError(code === 'alreadyOwned' || code === 'needGold' || code === 'needRubies' || code === 'invalidInput' || code === 'itemNotInShop' ? code : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel shop-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('shop')}</h2>
        <span className="gold-balance">{state.player.gold} {t('gold')}</span>
        <span className="gold-balance">{state.player.rubies} {t('rubies')}</span>
      </div>
      {state.player.shopRotation && (
        <p className="muted">
          {t('shopRotation', { hours: Math.max(1, Math.ceil((new Date(state.player.shopRotation.finishesAt).getTime() - Date.now()) / 3600000)) })}
          {' · '}{new Date(state.player.shopRotation.finishesAt).toLocaleString(locale)}
        </p>
      )}
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      <div className="shop-grid">
        {visibleItems.map((item) => {
          const owned = state.inventory.find((inventoryItem) => inventoryItem.itemId === item.id);
          const rubyPrice = getItemRubyPrice(item);
          return (
            <article key={item.id} className={`item-card rarity-${item.rarity}`}>
              <div className="item-icon" aria-hidden="true">{item.icon}</div>
              <div className="item-info">
                <div className="item-heading">
                  <h3>{item.name[locale]}</h3>
                  <span className={`rarity-badge rarity-${item.rarity}`}>{t(item.rarity)}</span>
                </div>
                <p className="muted">{item.description[locale]}</p>
                <p className="item-meta">{t(item.slot)} · {t('price')}: {item.price} {t('gold')} · {rubyPrice} {t('rubies')}</p>
                <div className="item-bonuses">
                  {item.attackBonus > 0 && <span>+{item.attackBonus} {t('attackBonus')}</span>}
                  {item.defenseBonus > 0 && <span>+{item.defenseBonus} {t('defenseBonus')}</span>}
                  {item.maxHealthBonus > 0 && <span>+{item.maxHealthBonus} {t('maxHealthBonus')}</span>}
                </div>
              </div>
              <div className="item-actions">
                {owned ? (
                  <span className="owned-badge">{t('owned')}</span>
                ) : (
                  <>
                    <button
                      type="button"
                      className="primary"
                      disabled={busy || state.player.gold < item.price}
                      onClick={() => void run(() => api.buyItem(item.id), 'itemPurchased')}
                    >
                      {t('buy')}
                    </button>
                    <button
                      type="button"
                      disabled={busy || state.player.rubies < rubyPrice}
                      onClick={() => void run(() => api.buyItem(item.id, 'rubies'), 'itemPurchased')}
                    >
                      {t('buyWithRubies')}
                    </button>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <h2>{t('inventory')}</h2>
      {state.inventory.length === 0 ? (
        <p className="muted">{t('noInventory')}</p>
      ) : (
        <ul className="inventory-list">
          {state.inventory.map((inventoryItem) => {
            const item = state.items.find((candidate) => candidate.id === inventoryItem.itemId);
            if (!item) {
              return null;
            }
            return (
              <li key={inventoryItem.id} className={inventoryItem.equipped ? 'inventory-item equipped' : 'inventory-item'}>
                <span className="item-icon small" aria-hidden="true">{item.icon}</span>
                <div>
                  <strong>{item.name[locale]}</strong>
                  <small>{t(item.slot)} · {inventoryItem.equipped ? t('equipped') : t('owned')}</small>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(
                    () => inventoryItem.equipped ? api.unequipItem(inventoryItem.id) : api.equipItem(inventoryItem.id),
                    inventoryItem.equipped ? 'itemUnequipped' : 'itemEquipped'
                  )}
                >
                  {inventoryItem.equipped ? t('unequip') : t('equip')}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
