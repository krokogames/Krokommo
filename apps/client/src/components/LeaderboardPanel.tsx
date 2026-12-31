import type { GameState } from '@krokommo/shared';
import { useI18n } from '../i18n.js';

interface LeaderboardPanelProps {
  state: GameState;
  hidden?: boolean;
}

export function LeaderboardPanel({ state, hidden = false }: LeaderboardPanelProps) {
  const { t } = useI18n();

  return (
    <section className="panel leaderboard-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('leaderboard')}</h2>
      </div>
      <p className="muted">{t('leaderboardDescription')}</p>
      <div className="leaderboard-list">
        {state.leaderboard.map((player, index) => {
          const guild = state.guilds.find((candidate) => candidate.id === player.guildId);
          return (
          <article
            key={player.id}
            className={`leaderboard-row${player.id === state.player.id ? ' current-player' : ''}`}
          >
            <span className="leaderboard-rank">#{index + 1}</span>
            <div className="leaderboard-player">
              <strong>{player.name}</strong>
              <span className="item-meta">
                {t('level')} {player.level}
                {guild ? ` · ${guild.name}` : ''}
              </span>
            </div>
            <div className="leaderboard-stats">
              <span>{player.pvpWins} {t('wins')}</span>
              <span>{player.honor} {t('honor')}</span>
              <span>{guild?.warsWon ?? 0} {t('guildWins')}</span>
            </div>
          </article>
          );
        })}
      </div>
    </section>
  );
}
