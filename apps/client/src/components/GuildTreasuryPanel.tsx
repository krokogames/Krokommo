import { useState, type FormEvent } from 'react';
import { getGuildBossDamageBonus, getGuildTreasuryUpgradeCost, type GameState, type TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface GuildTreasuryPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function GuildTreasuryPanel({ state, onState, hidden = false }: GuildTreasuryPanelProps) {
  const { t } = useI18n();
  const [amount, setAmount] = useState('100');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);
  const guild = state.guild;
  const upgradeCost = guild ? getGuildTreasuryUpgradeCost(guild.treasuryLevel) : 0;

  const run = async (action: () => Promise<{ state: GameState }>, message: TranslationKey) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await action();
      onState(result.state);
      setNotice(t(message));
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      const known = ['invalidInput', 'noGuild', 'needGold', 'treasuryNotEnoughGold', 'guildOwnerRequired'] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  const contribute = (event: FormEvent) => {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isSafeInteger(value) || value <= 0) {
      setError('invalidInput');
      setShowError(true);
      return;
    }
    void run(() => api.contributeGuild(value), 'treasuryContributed');
  };

  return (
    <section className="panel treasury-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('guildTreasury')}</h2>
      </div>
      {!guild ? (
        <p className="muted">{t('noGuild')}</p>
      ) : (
        <>
          <p className="muted">{t('treasuryDescription')}</p>
          {notice && <div className="notice">{notice}</div>}
          {showError && <div className="error-banner">{t(error)}</div>}
          <dl className="stats-grid">
            <div><dt>{t('treasuryGold')}</dt><dd>{guild.treasuryGold}</dd></div>
            <div><dt>{t('treasuryLevel')}</dt><dd>{guild.treasuryLevel}</dd></div>
            <div><dt>{t('yourContribution')}</dt><dd>{state.player.guildContribution}</dd></div>
          </dl>
          <p className="quest-rewards">
            {t('guildBossDamageBonus', { bonus: getGuildBossDamageBonus(guild.treasuryLevel) })}
          </p>
          <form onSubmit={contribute} className="stack">
            <label>{t('contributionAmount')}
              <input type="number" min="1" step="1" value={amount} onChange={(event) => setAmount(event.target.value)} required />
            </label>
            <button type="submit" className="primary" disabled={busy}>{t('contributeGold')}</button>
          </form>
          <div className="button-row">
            <button type="button" disabled={busy} onClick={() => void run(() => api.upgradeGuildTreasury(), 'treasuryUpgraded')}>
              {t('upgradeTreasury')} · {upgradeCost} {t('gold')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
