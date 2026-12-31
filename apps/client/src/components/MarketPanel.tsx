import { useState } from 'react';
import { getShopItem, type GameState, type TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface MarketPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function MarketPanel({ state, onState, hidden = false }: MarketPanelProps) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);

  const findItem = (itemId: string) => state.items.find((item) => item.id === itemId) ?? getShopItem(itemId);

  const run = async (action: () => Promise<{ state: GameState }>, message: TranslationKey) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await action();
      onState(result.state);
      setNotice(t(message));
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      const known = ['invalidInput', 'needGold', 'itemListed'] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel market-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('market')}</h2>
        <span className="gold-balance">{state.player.gold} {t('gold')}</span>
      </div>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}

      <h3>{t('marketListings')}</h3>
      {state.marketListings.length === 0 ? (
        <p className="muted">{t('noMarketListings')}</p>
      ) : (
        <div className="quest-grid market-listings">
          {state.marketListings.map((listing) => {
            const item = findItem(listing.itemId);
            if (!item) {
              return null;
            }
            const ownListing = listing.sellerPlayerId === state.player.id;
            return (
              <article key={listing.inventoryItemId} className="quest-card market-card">
                <div className="quest-heading">
                  <h3>{item.icon} {item.name[locale]}</h3>
                  <span className="difficulty">{listing.price} {t('gold')}</span>
                </div>
                <p className="muted">{t('seller')}: {listing.sellerName}</p>
                <div className="button-row">
                  {ownListing ? (
                    <span className="owned-badge">{t('yourListing')}</span>
                  ) : (
                    <button
                      type="button"
                      className="primary"
                      disabled={busy || state.player.gold < listing.price}
                      onClick={() => void run(() => api.buyMarketItem(listing.inventoryItemId), 'itemPurchased')}
                    >
                      {t('buy')}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <h3>{t('inventory')}</h3>
      {state.inventory.length === 0 ? (
        <p className="muted">{t('noInventory')}</p>
      ) : (
        <ul className="inventory-list">
          {state.inventory.map((inventoryItem) => {
            const item = findItem(inventoryItem.itemId);
            if (!item) {
              return null;
            }
            return (
              <li key={inventoryItem.id} className="inventory-item">
                <span className="item-icon small" aria-hidden="true">{item.icon}</span>
                <div>
                  <strong>{item.name[locale]}</strong>
                  <small>{item.price} {t('gold')} · {inventoryItem.marketListed ? t('itemListed') : inventoryItem.equipped ? t('equipped') : t('owned')}</small>
                </div>
                <button
                  type="button"
                  disabled={busy || (inventoryItem.equipped && !inventoryItem.marketListed)}
                  onClick={() => void run(
                    () => inventoryItem.marketListed ? api.unlistMarketItem(inventoryItem.id) : api.listMarketItem(inventoryItem.id),
                    inventoryItem.marketListed ? 'itemUnlisted' : 'itemListed'
                  )}
                >
                  {t(inventoryItem.marketListed ? 'unlistItem' : 'listItem')}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
