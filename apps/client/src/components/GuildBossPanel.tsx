import { useState } from 'react';
import type { GameState, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface GuildBossPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function GuildBossPanel({ state, onState, hidden = false }: GuildBossPanelProps) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);

  const fight = async (bossId: string) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await api.fightGuildBoss(bossId);
      onState(result.state);
      if (result.battle.goldReward > 0) {
        setNotice(t('guildBossDefeated'));
      } else {
        const won = result.battle.winnerId === result.state.player.id;
        setNotice(t(won ? 'guildBossHit' : 'defeat'));
      }
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      const known = ['invalidInput', 'noGuild', 'trainingBlocksActions', 'arenaDisabled', 'guildBossAlreadyActive'] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  const trainingActive = Boolean(state.player.training);
  const activeBoss = state.guildBosses.find((view) => view.state && view.state.hp < view.state.maxHp);

  return (
    <section className="panel guild-boss-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('guildBosses')}</h2>
      </div>
      {!state.guild ? (
        <p className="muted">{t('noGuild')}</p>
      ) : (
        <>
          {notice && <div className="notice">{notice}</div>}
          {showError && <div className="error-banner">{t(error)}</div>}
          <div className="quest-grid">
            {state.guildBosses.map(({ definition, state: bossState }) => {
              const hp = bossState?.hp ?? definition.maxHp;
              const maxHp = bossState?.maxHp ?? definition.maxHp;
              const blockedByOtherBoss = Boolean(activeBoss && activeBoss.definition.id !== definition.id);
              return (
                <article key={definition.id} className="quest-card guild-boss-card">
                  <div className="quest-heading">
                    <h3>{definition.name[locale]}</h3>
                    <span className="difficulty">{t('level')} {definition.level}</span>
                  </div>
                  <p className="muted">{definition.description[locale]}</p>
                  <p className="quest-rewards">
                    +{definition.rewardGold} {t('gold')} · +{definition.rewardXp} XP · +{definition.rewardHonor} {t('honor')}
                  </p>
                  <p>{t('guildBossHp')}: {hp}/{maxHp}</p>
                  <progress max={maxHp} value={hp} aria-label={t('guildBossHp')} />
                  {bossState && (
                    <p className="item-meta">
                      {t('guildBossEncounter')}: {bossState.encounter}
                      {bossState.lastDefeatedAt && ` · ${t('lastDefeated')}: ${new Date(bossState.lastDefeatedAt).toLocaleString(locale)}`}
                    </p>
                  )}
                  <div className="button-row">
                    <button
                      type="button"
                      className="primary"
                      disabled={busy || trainingActive || blockedByOtherBoss}
                      onClick={() => void fight(definition.id)}
                    >
                      {t('fight')}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
