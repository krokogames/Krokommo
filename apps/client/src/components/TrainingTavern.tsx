import { useEffect, useState } from 'react';
import {
  getTavernTemplate,
  tavernSkipRubyCost,
  trainingSkipRubyCost,
  type GameState,
  type TranslationKey
} from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface TrainingTavernProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function TrainingTavern({ state, onState, hidden = false }: TrainingTavernProps) {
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
        'trainingAlreadyActive',
        'trainingRewardPending',
        'trainingNotFinished',
        'trainingBlocksActions',
        'tavernDisabled',
        'questNotStarted',
        'questNotFinished',
        'questAlreadyActive',
        'questRewardPending',
        'alreadyOwned',
        'needGold',
        'needRubies',
        'invalidInput'
      ] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  const training = state.player.training;
  const trainingActive = Boolean(training);
  const finishTime = training ? new Date(training.finishesAt).getTime() : 0;
  const finished = Boolean(training && finishTime <= now);
  const remainingMinutes = training ? Math.max(0, Math.ceil((finishTime - now) / 60000)) : 0;

  return (
    <>
      <section className="panel training-panel" hidden={hidden}>
        <h2>{t('training')}</h2>
        {notice && <div className="notice">{notice}</div>}
        {showError && <div className="error-banner">{t(error)}</div>}
        {training ? (
          <div className="training-status">
            <p className={finished ? 'victory' : 'muted'}>
              {finished ? t('trainingReady') : t('trainingActive')}
            </p>
            <p>{t('trainingDuration', { minutes: state.config.trainingDurationMinutes })} · {t('level')} {state.player.level}</p>
            <p>
              +{training.rewardXp} XP · +{training.rewardGold} {t('gold')}
              {!finished && ` · ~${remainingMinutes} min`}
            </p>
            <p className="muted">{new Date(training.finishesAt).toLocaleString(locale)}</p>
            {!finished && (
              <button
                type="button"
                disabled={busy || state.player.rubies < trainingSkipRubyCost}
                onClick={() => void run(() => api.skipTraining(), 'trainingSkipped')}
              >
                {t('skipTraining')} · {trainingSkipRubyCost} {t('rubies')}
              </button>
            )}
            <button type="button" className="primary" disabled={busy || !finished} onClick={() => void run(() => api.claimTraining(), 'trainingClaimed')}>
              {t('claimTraining')}
            </button>
          </div>
        ) : (
          <div className="training-status">
            <p>{t('trainingDuration', { minutes: state.config.trainingDurationMinutes })}</p>
            <button type="button" className="primary" disabled={busy} onClick={() => void run(() => api.startTraining(), 'trainingActive')}>
              {t('startTraining')}
            </button>
          </div>
        )}
      </section>

      <section className="panel tavern-panel" hidden={hidden}>
        <h2>{t('tavern')}</h2>
        {trainingActive && <p className="muted">{t('trainingBlocksActions')}</p>}
        {state.player.tavernQuests.length === 0 ? (
          <p className="muted">{t('noTavernQuests')}</p>
        ) : (
          <div className="quest-grid">
            {state.player.tavernQuests.map((quest) => {
              const template = getTavernTemplate(quest.templateId);
              const rewardItem = quest.itemRewardId
                ? state.items.find((item) => item.id === quest.itemRewardId)
                : undefined;
              const questFinishTime = quest.finishesAt ? new Date(quest.finishesAt).getTime() : 0;
              const questFinished = Boolean(quest.startedAt && questFinishTime && questFinishTime <= now);
              const questRemainingMinutes = quest.finishesAt
                ? Math.max(0, Math.ceil((questFinishTime - now) / 60000))
                : 0;
              return (
                <article key={quest.id} className="quest-card">
                  <div className="quest-heading">
                    <h3>{template?.title[locale] ?? quest.templateId}</h3>
                    <span className="difficulty" aria-label={t('difficulty')}>{'★'.repeat(quest.difficulty)}</span>
                  </div>
                  <p className="muted">{template?.description[locale]}</p>
                  <p className="quest-rewards">
                    +{quest.rewardXp} XP · +{quest.rewardGold} {t('gold')}
                    {rewardItem && ` · ${rewardItem.icon} ${t('itemReward')}`}
                  </p>
                  <p className="muted">{t('questDuration', { minutes: quest.durationMinutes })}</p>
                  {quest.startedAt && (
                    <p className={questFinished ? 'victory' : 'muted'}>
                      {questFinished ? t('questReady') : t('questActive')}
                      {!questFinished && ` · ~${questRemainingMinutes} min`}
                    </p>
                  )}
                  <div className="button-row">
                    {!quest.startedAt ? (
                      <button type="button" className="primary" disabled={busy || trainingActive} onClick={() => void run(() => api.startTavernQuest(quest.id), 'questActive')}>
                        {t('startQuest')}
                      </button>
                    ) : (
                      <>
                        {!questFinished && (
                          <button
                            type="button"
                            disabled={busy || trainingActive || state.player.rubies < tavernSkipRubyCost}
                            onClick={() => void run(() => api.skipTavernQuest(quest.id), 'questSkipped')}
                          >
                            {t('skipQuest')} · {tavernSkipRubyCost} {t('rubies')}
                          </button>
                        )}
                        <button type="button" className="primary" disabled={busy || !questFinished || trainingActive} onClick={() => void run(() => api.completeTavernQuest(quest.id), 'questCompleted')}>
                          {t('completeQuest')}
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
