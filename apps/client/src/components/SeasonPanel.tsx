import { useState } from 'react';
import type { GameState, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface SeasonPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function SeasonPanel({ state, onState, hidden = false }: SeasonPanelProps) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);
  const { season } = state;

  const claim = async () => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await api.claimSeasonReward();
      onState(result.state);
      setNotice(t('seasonRewardClaimed'));
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      const known = ['invalidInput', 'seasonRewardUnavailable', 'seasonRewardAlreadyClaimed'] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel season-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('arenaSeasons')}</h2>
      </div>
      <p className="muted">{t('seasonPeriod', { id: season.period.id })}</p>
      <p className="item-meta">
        {new Date(season.period.startsAt).toLocaleDateString(locale)} – {new Date(season.period.endsAt).toLocaleDateString(locale)}
      </p>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      <div className="season-summary">
        <span>{t('seasonRank')}: {season.rank ?? '—'}</span>
        <span>{season.entry?.wins ?? 0} {t('wins')} · {season.entry?.honor ?? 0} {t('honor')}</span>
      </div>
      {season.reward && (
        <p className="quest-rewards">
          +{season.reward.gold} {t('gold')} · +{season.reward.xp} XP · +{season.reward.honor} {t('honor')}
        </p>
      )}
      {!season.reward && !season.claimed && <p className="muted">{t('seasonRewardRequirement')}</p>}
      <div className="button-row">
        <button type="button" className="primary" disabled={busy || season.claimed || !season.reward} onClick={() => void claim()}>
          {season.claimed ? t('claimed') : t('claimSeasonReward')}
        </button>
      </div>
      <h3>{t('leaderboard')}</h3>
      <div className="leaderboard-list">
        {season.leaderboard.map((player) => (
          <article key={player.id} className={`leaderboard-row${player.id === state.player.id ? ' current-player' : ''}`}>
            <span className="leaderboard-rank">#{player.rank}</span>
            <div className="leaderboard-player">
              <strong>{player.name}</strong>
              <span className="item-meta">{t('level')} {player.level}</span>
            </div>
            <div className="leaderboard-stats">
              <span>{player.seasonWins} {t('wins')}</span>
              <span>{player.seasonHonor} {t('honor')}</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
