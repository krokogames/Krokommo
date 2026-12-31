import { useState } from 'react';
import type { GameState, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface BossPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function BossPanel({ state, onState, hidden = false }: BossPanelProps) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);

  const fight = async (bossId: string) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await api.fightBoss(bossId);
      onState(result.state);
      const won = result.battle.winnerId === result.state.player.id;
      setNotice(t(won ? 'victory' : 'defeat'));
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      const known = ['invalidInput', 'trainingBlocksActions', 'arenaDisabled'] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  const trainingActive = Boolean(state.player.training);

  return (
    <section className="panel boss-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('bossArena')}</h2>
      </div>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      <div className="quest-grid boss-list">
        {state.bosses.map(({ definition, wins }) => (
          <article key={definition.id} className="quest-card boss-card">
            <div className="quest-heading">
              <h3>{definition.name[locale]}</h3>
              <span className="difficulty">{t('level')} {definition.level}</span>
            </div>
            <p className="muted">{definition.description[locale]}</p>
            <p className="quest-rewards">
              +{definition.rewardGold} {t('gold')} · +{definition.rewardXp} XP · +{definition.rewardHonor} {t('honor')}
            </p>
            <p className="item-meta">{t('bossWins')}: {wins}</p>
            <div className="button-row">
              <button type="button" className="primary" disabled={busy || trainingActive} onClick={() => void fight(definition.id)}>
                {t('fight')}
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
