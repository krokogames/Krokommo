import { useState } from 'react';
import type { GameState, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface GuildWarsPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function GuildWarsPanel({ state, onState, hidden = false }: GuildWarsPanelProps) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);

  const war = async (targetGuildId: string) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await api.guildWar(targetGuildId);
      onState(result.state);
      const won = result.battle.winnerId === result.state.player.id;
      setNotice(t(won ? 'victory' : 'defeat'));
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      const known = ['noGuild', 'arenaDisabled', 'trainingBlocksActions', 'invalidInput'] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  const trainingActive = Boolean(state.player.training);
  const opponents = state.guilds.filter((guild) => guild.id !== state.guild?.id);

  return (
    <section className="panel guild-wars-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('guildWars')}</h2>
      </div>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      {!state.guild ? (
        <p className="muted">{t('noGuild')}</p>
      ) : (
        <>
          <p className="player-name">[{state.guild.tag}] {state.guild.name}</p>
          <p className="item-meta">{t('warsWon')}: {state.guild.warsWon} · {t('warsLost')}: {state.guild.warsLost}</p>
          {opponents.length === 0 ? (
            <p className="muted">{t('noGuildOpponents')}</p>
          ) : (
            <div className="quest-grid guild-wars-list">
              {opponents.map((guild) => (
                <article key={guild.id} className="quest-card guild-war-card">
                  <div className="quest-heading">
                    <h3>[{guild.tag}] {guild.name}</h3>
                    <span className="difficulty">{guild.warsWon}–{guild.warsLost}</span>
                  </div>
                  <p className="muted">{guild.description}</p>
                  <div className="button-row">
                    <button type="button" className="primary" disabled={busy || trainingActive} onClick={() => void war(guild.id)}>
                      {t('guildWar')}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
