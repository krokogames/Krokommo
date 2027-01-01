import { useState } from 'react';
import type { GameState, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface PvpPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function PvpPanel({ state, onState, hidden = false }: PvpPanelProps) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);

  const fight = async (targetPlayerId: string) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await api.fight({ targetPlayerId });
      onState(result.state);
      const won = result.battle.winnerId === result.state.player.id;
      setNotice(t(won ? 'victory' : 'defeat'));
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      const known = ['invalidInput', 'trainingBlocksActions', 'arenaDisabled', 'notEnoughEnergy'] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  const trainingActive = Boolean(state.player.training);
  const opponents = state.players.filter((player) => player.id !== state.player.id);

  return (
    <section className="panel pvp-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('pvp')}</h2>
      </div>
      <p className="muted">{t('energyDescription')}</p>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      {opponents.length === 0 ? (
        <p className="muted">{t('noPvpOpponents')}</p>
      ) : (
        <div className="quest-grid pvp-list">
          {opponents.map((player) => {
            const guild = state.guilds.find((candidate) => candidate.id === player.guildId);
            return (
              <article key={player.id} className="quest-card pvp-card">
                <div className="quest-heading">
                  <h3>{guild ? `[${guild.tag}] ` : ''}{player.name}</h3>
                  <span className="difficulty">{t('level')} {player.level}</span>
                </div>
                <p className="muted">{guild ? guild.name : t('noGuild')}</p>
                <div className="button-row">
                  <button type="button" className="primary" disabled={busy || trainingActive} onClick={() => void fight(player.id)}>
                    {t('fight')}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
