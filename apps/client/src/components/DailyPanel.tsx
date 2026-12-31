import { useState } from 'react';
import type { GameState, TranslationKey } from '@krokommo/shared';
import { dailyLoginReward } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface DailyPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function DailyPanel({ state, onState, hidden = false }: DailyPanelProps) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);

  const run = async (action: () => Promise<{ state: GameState }>, success: TranslationKey) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await action();
      onState(result.state);
      setNotice(t(success));
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      const known = ['invalidInput', 'dailyTaskAlreadyClaimed', 'dailyTaskNotCompleted', 'dailyLoginAlreadyClaimed', 'trainingBlocksActions'] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel daily-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('dailyMissions')}</h2>
      </div>
      <p className="muted">{t('dailyDescription')}</p>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      <div className="quest-grid">
        {state.dailyTasks.map(({ definition, progress, completed, claimed }) => (
          <article key={definition.id} className="quest-card daily-card">
            <div className="quest-heading">
              <h3>{definition.name[locale]}</h3>
              <span className="item-meta">{progress}/{definition.required}</span>
            </div>
            <p className="muted">{definition.description[locale]}</p>
            <p className="quest-rewards">
              +{definition.rewardGold} {t('gold')} · +{definition.rewardXp} XP
              {definition.rewardHonor > 0 ? ` · +${definition.rewardHonor} ${t('honor')}` : ''}
            </p>
            <div className="button-row">
              <button
                type="button"
                className="primary"
                disabled={busy || !completed || claimed}
                onClick={() => void run(() => api.claimDailyTask(definition.id), 'dailyClaimed')}
              >
                {claimed ? t('claimed') : t('claimReward')}
              </button>
            </div>
          </article>
        ))}
      </div>
      <article className="daily-login-card">
        <div>
          <h3>{t('dailyLogin')}</h3>
          <p className="muted">{t('dailyLoginDescription')}</p>
          <p className="quest-rewards">
            +{dailyLoginReward.gold} {t('gold')} · +{dailyLoginReward.xp} XP
          </p>
        </div>
        <button
          type="button"
          className="primary"
          disabled={busy || state.dailyLoginClaimed}
          onClick={() => void run(() => api.claimDailyLogin(), 'dailyLoginClaimed')}
        >
          {state.dailyLoginClaimed ? t('claimed') : t('claimReward')}
        </button>
      </article>
    </section>
  );
}
