import { useEffect, useState } from 'react';
import type { BattleRecord, GameState, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface WorldEventPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

interface WorldEventResult {
  state: GameState;
  battle?: BattleRecord;
}

export function WorldEventPanel({ state, onState, hidden = false }: WorldEventPanelProps) {
  const { t, locale } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);
  const event = state.worldEvent;

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const run = async (
    action: () => Promise<WorldEventResult>,
    message: (result: WorldEventResult) => string
  ) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await action();
      onState(result.state);
      setNotice(message(result));
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      const known = [
        'invalidInput',
        'trainingBlocksActions',
        'arenaDisabled',
        'worldEventNotActive',
        'worldEventNotCompleted',
        'worldEventNoContribution',
        'worldEventAlreadyClaimed'
      ] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  const remainingMinutes = Math.max(0, Math.ceil((new Date(event.period.endsAt).getTime() - now) / 60000));
  const trainingActive = Boolean(state.player.training);

  return (
    <section className="panel world-event-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('worldEvents')}</h2>
      </div>
      <article className="quest-card world-event-card">
        <div className="quest-heading">
          <h3>{event.definition.name[locale]}</h3>
          <span className="difficulty">~{remainingMinutes} min</span>
        </div>
        <p className="muted">{event.definition.description[locale]}</p>
        <p>{t('worldEventProgress')}: {event.progress}/{event.definition.targetDamage}</p>
        <progress max={event.definition.targetDamage} value={event.progress} aria-label={t('worldEventProgress')} />
        <p className="item-meta">{t('yourContribution')}: {event.playerContribution}</p>
        <p className="quest-rewards">
          +{event.definition.rewardGold} {t('gold')} · +{event.definition.rewardXp} XP · +{event.definition.rewardHonor} {t('honor')}
        </p>
        {event.completed && <p className="victory">{t('worldEventCompleted')}</p>}
        {notice && <div className="notice">{notice}</div>}
        {showError && <div className="error-banner">{t(error)}</div>}
        <div className="button-row">
          <button
            type="button"
            className="primary"
            disabled={busy || trainingActive}
            onClick={() => void run(() => api.fightWorldEvent(event.period.id), (result) => {
              const won = result.battle?.winnerId === result.state.player.id;
              return t(won ? 'worldEventHit' : 'defeat');
            })}
          >
            {t('fight')}
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy || !event.canClaim}
            onClick={() => void run(() => api.claimWorldEventReward(), () => t('worldEventRewardClaimed'))}
          >
            {event.claimed ? t('claimed') : t('claimWorldEventReward')}
          </button>
        </div>
      </article>
    </section>
  );
}
