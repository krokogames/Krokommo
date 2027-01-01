import { useEffect, useState } from 'react';
import type { BattleRecord, GameState, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface DungeonPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

interface DungeonResult {
  state: GameState;
  battle?: BattleRecord;
}

export function DungeonPanel({ state, onState, hidden = false }: DungeonPanelProps) {
  const { t, locale } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const execute = async (
    action: () => Promise<DungeonResult>,
    message: (result: DungeonResult) => string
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
        'dungeonLevelRequired',
        'dungeonAlreadyActive',
        'dungeonRewardPending',
        'dungeonNotStarted',
        'dungeonNotFinished',
        'dungeonFailed',
        'notEnoughEnergy'
      ] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  const trainingActive = Boolean(state.player.training);

  return (
    <section className="panel dungeons-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('dungeons')}</h2>
      </div>
      <p className="muted">{t('energyDescription')}</p>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      <div className="quest-grid">
        {state.dungeons.map(({ definition, run }) => {
          const finished = Boolean(run.finishedAt && new Date(run.finishedAt).getTime() <= now);
          const remainingMinutes = run.finishedAt
            ? Math.max(0, Math.ceil((new Date(run.finishedAt).getTime() - now) / 60000))
            : 0;
          const item = definition.itemRewardId
            ? state.items.find((candidate) => candidate.id === definition.itemRewardId)
            : undefined;
          const locked = state.player.level < definition.requiredLevel;
          return (
            <article key={definition.id} className="quest-card dungeon-card">
              <div className="quest-heading">
                <h3>{definition.name[locale]}</h3>
                <span className="difficulty">{t('questDuration', { minutes: definition.durationMinutes })}</span>
              </div>
              <p className="muted">{definition.description[locale]}</p>
              <p className="quest-rewards">
                +{definition.rewardGold} {t('gold')} · +{definition.rewardXp} XP · +{definition.rewardHonor} {t('honor')}
                {item && ` · ${item.icon} ${item.name[locale]}`}
              </p>
              <p className="item-meta">{t('level')} {definition.requiredLevel}+</p>
              {run.status === 'active' && (
                <p className={finished ? 'victory' : 'muted'}>
                  {finished ? t('dungeonReady') : `${t('dungeonActive')} · ~${remainingMinutes} min`}
                </p>
              )}
              {run.status === 'completed' && <p className="victory">{t('dungeonCompleted')}</p>}
              {run.status === 'failed' && <p className="defeat">{t('dungeonFailed')}</p>}
              {run.status === 'claimed' && <p className="muted">{t('dungeonClaimed')}</p>}
              {run.status === 'available' && locked && <p className="muted">{t('dungeonLevelRequired')}</p>}
              <div className="button-row">
                {run.status === 'active' ? (
                  <button
                    type="button"
                    className="primary"
                    disabled={busy || trainingActive || !finished}
                    onClick={() => void execute(() => api.completeDungeon(definition.id), (result) => {
                      const won = result.battle?.winnerId === result.state.player.id;
                      return t(won ? 'victory' : 'defeat');
                    })}
                  >
                    {t('completeQuest')}
                  </button>
                ) : run.status === 'completed' ? (
                  <button
                    type="button"
                    className="primary"
                    disabled={busy}
                    onClick={() => void execute(() => api.claimDungeon(definition.id), () => t('dungeonClaimed'))}
                  >
                    {t('claimReward')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary"
                    disabled={busy || trainingActive || locked}
                    onClick={() => void execute(() => api.startDungeon(definition.id), () => t('dungeonStarted'))}
                  >
                    {t('startQuest')}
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
