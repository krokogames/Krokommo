import { useEffect, useState } from 'react';
import { getMissionTemplate, type GameState, type TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface MissionPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function MissionPanel({ state, onState, hidden = false }: MissionPanelProps) {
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
        'trainingBlocksActions',
        'questAlreadyActive',
        'questNotStarted',
        'questNotFinished',
        'questRewardPending',
        'questAlreadyClaimed',
        'invalidInput'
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
    <section className="panel missions-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('missions')}</h2>
      </div>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      <div className="quest-grid missions-list">
        {state.player.missions.map((mission) => {
          const template = getMissionTemplate(mission.templateId);
          if (!template) {
            return null;
          }
          const finished = Boolean(mission.finishedAt && new Date(mission.finishedAt).getTime() <= now);
          const remainingMinutes = mission.finishedAt
            ? Math.max(0, Math.ceil((new Date(mission.finishedAt).getTime() - now) / 60000))
            : 0;
          return (
            <article key={mission.id} className="quest-card mission-card">
              <div className="quest-heading">
                <h3>{template.title[locale]}</h3>
                <span className="difficulty">{template.durationMinutes} min</span>
              </div>
              <p className="muted">{template.description[locale]}</p>
              <p className="quest-rewards">
                +{template.rewardXp} XP · +{template.rewardGold} {t('gold')} · +{template.rewardHonor} {t('honor')}
              </p>
              <p className="muted">{t('questDuration', { minutes: template.durationMinutes })}</p>
              <p className={mission.status === 'completed' || mission.status === 'claimed' || finished ? 'victory' : 'muted'}>
                {mission.status === 'claimed'
                  ? t('missionClaimed')
                  : mission.status === 'completed'
                    ? t('questCompleted')
                    : mission.status === 'active'
                      ? finished
                        ? t('questReady')
                        : `${t('questActive')} · ~${remainingMinutes} min`
                      : t('missionAvailable')}
              </p>
              <div className="button-row">
                {mission.status === 'available' && (
                  <button
                    type="button"
                    className="primary"
                    disabled={busy || trainingActive}
                    onClick={() => void run(() => api.startMission(mission.id), 'questActive')}
                  >
                    {t('startQuest')}
                  </button>
                )}
                {mission.status === 'active' && (
                  <button
                    type="button"
                    className="primary"
                    disabled={busy || trainingActive || !finished}
                    onClick={() => void run(() => api.completeMission(mission.id), 'questCompleted')}
                  >
                    {t('completeQuest')}
                  </button>
                )}
                {mission.status === 'completed' && (
                  <button
                    type="button"
                    className="primary"
                    disabled={busy}
                    onClick={() => void run(() => api.claimMission(mission.id), 'missionClaimed')}
                  >
                    {t('claimMission')}
                  </button>
                )}
                {mission.status === 'claimed' && (
                  <span className="owned-badge">{t('missionClaimed')}</span>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
