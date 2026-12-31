import { useState } from 'react';
import type { BattleRecord, GameState, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface TournamentPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

interface TournamentResult {
  state: GameState;
  battle?: BattleRecord;
}

export function TournamentPanel({ state, onState, hidden = false }: TournamentPanelProps) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);

  const handleError = (cause: unknown) => {
    const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
    const known = [
      'trainingBlocksActions',
      'arenaDisabled',
      'tournamentNotRegistered',
      'tournamentAlreadyRegistered',
      'tournamentAlreadyClaimed',
      'tournamentRewardPending',
      'invalidInput'
    ] as TranslationKey[];
    setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
    setShowError(true);
    setNotice(null);
  };

  const run = async (
    action: () => Promise<TournamentResult>,
    message: (result: TournamentResult) => string
  ) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await action();
      onState(result.state);
      setNotice(message(result));
    } catch (cause) {
      handleError(cause);
    } finally {
      setBusy(false);
    }
  };

  const trainingActive = Boolean(state.player.training);

  return (
    <section className="panel tournament-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('tournaments')}</h2>
      </div>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      <div className="quest-grid tournament-list">
        {state.tournaments.map(({ definition, entry }) => {
          const completed = entry?.status === 'completed';
          const claimed = entry?.status === 'claimed';
          return (
            <article key={definition.id} className="quest-card tournament-card">
              <div className="quest-heading">
                <h3>{definition.name[locale]}</h3>
                <span className="difficulty">{definition.rounds} × {t('fight')}</span>
              </div>
              <p className="muted">{definition.description[locale]}</p>
              <p className="quest-rewards">
                {t('tournamentRewards')}: +{definition.rewardGold} {t('gold')} · +{definition.rewardXp} XP · +{definition.rewardHonor} {t('honor')}
              </p>
              {entry && (
                <p className={completed || claimed ? 'victory' : 'muted'}>
                  {claimed
                    ? t('tournamentClaimed')
                    : completed
                      ? t('tournamentCompleted')
                      : `${t('tournamentRegistered')} ${t('tournamentRound', {
                        current: Math.min(entry.currentRound + 1, definition.rounds),
                        total: definition.rounds
                      })}`}
                </p>
              )}
              <div className="button-row">
                {!entry ? (
                  <button
                    type="button"
                    className="primary"
                    disabled={busy || trainingActive}
                    onClick={() => void run(() => api.registerTournament(definition.id), () => t('tournamentRegistered'))}
                  >
                    {t('registerTournament')}
                  </button>
                ) : claimed ? (
                  <span className="owned-badge">{t('tournamentClaimed')}</span>
                ) : completed ? (
                  <button
                    type="button"
                    className="primary"
                    disabled={busy}
                    onClick={() => void run(() => api.claimTournament(definition.id), () => t('tournamentClaimed'))}
                  >
                    {t('claimTournament')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary"
                    disabled={busy || trainingActive}
                    onClick={() => void run(() => api.fightTournament(definition.id), (result) => {
                      const won = result.battle?.winnerId === result.state.player.id;
                      return t(won ? 'victory' : 'defeat');
                    })}
                  >
                    {t('fightTournamentRound', { round: entry.currentRound + 1 })}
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
