import { useState } from 'react';
import { getPetBonus, getPetUpgradeCost, type GameState, type TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface PetPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function PetPanel({ state, onState, hidden = false }: PetPanelProps) {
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
      const known = [
        'invalidInput',
        'needGold',
        'petAlreadyOwned',
        'petNotOwned',
        'petAlreadyEquipped',
        'petNotEquipped',
        'petMaxLevel'
      ] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel pets-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('pets')}</h2>
      </div>
      <p className="muted">{t('petsDescription')}</p>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      <div className="quest-grid">
        {state.pets.map(({ definition, owned, equipped, level }) => {
          const bonus = getPetBonus(definition, level);
          const upgradeCost = getPetUpgradeCost(definition, level);
          const maxLevel = level >= definition.maxLevel;
          const bonuses = [
            bonus.attack > 0 ? `+${bonus.attack} ${t('attackBonus')}` : null,
            bonus.defense > 0 ? `+${bonus.defense} ${t('defenseBonus')}` : null,
            bonus.maxHealth > 0 ? `+${bonus.maxHealth} ${t('maxHealthBonus')}` : null
          ].filter((value): value is string => Boolean(value));
          return (
            <article key={definition.id} className="quest-card pet-card">
              <div className="quest-heading">
                <h3>{definition.icon} {definition.name[locale]}</h3>
                <span className="difficulty">{t('level')} {level}</span>
              </div>
              <p className="muted">{definition.description[locale]}</p>
              <p className="quest-rewards">{bonuses.join(' · ')}</p>
              {equipped && <p className="owned-badge">{t('equipped')}</p>}
              {!owned ? (
                <div className="button-row">
                  <button type="button" className="primary" disabled={busy} onClick={() => void run(() => api.unlockPet(definition.id), 'petUnlocked')}>
                    {t('unlockPet')} · {definition.unlockCost} {t('gold')}
                  </button>
                </div>
              ) : (
                <div className="button-row">
                  {!equipped ? (
                    <button type="button" className="primary" disabled={busy} onClick={() => void run(() => api.equipPet(definition.id), 'petEquipped')}>
                      {t('equip')}
                    </button>
                  ) : (
                    <>
                      <button type="button" disabled={busy} onClick={() => void run(() => api.unequipPet(), 'petUnequipped')}>
                        {t('unequip')}
                      </button>
                      <button type="button" className="primary" disabled={busy || maxLevel} onClick={() => void run(() => api.upgradePet(), 'petUpgraded')}>
                        {maxLevel ? t('petMaxLevel') : `${t('upgradePet')} · ${upgradeCost} ${t('gold')}`}
                      </button>
                    </>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
