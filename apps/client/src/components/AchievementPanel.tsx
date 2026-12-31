import { useState } from 'react';
import type { GameState, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

interface AchievementPanelProps {
  state: GameState;
  onState: (state: GameState) => void;
  hidden?: boolean;
}

export function AchievementPanel({ state, onState, hidden = false }: AchievementPanelProps) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);

  const claim = async (achievementId: string) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await api.claimAchievement(achievementId);
      onState(result.state);
      setNotice(t('achievementClaimed'));
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
      const known = ['achievementNotCompleted', 'achievementAlreadyClaimed', 'invalidInput'] as TranslationKey[];
      setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
      setShowError(true);
      setNotice(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel achievements-panel" hidden={hidden}>
      <div className="shop-heading">
        <h2>{t('achievements')}</h2>
        <span className="gold-balance">{t('rank')}: {state.rank.name[locale]}</span>
      </div>
      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}
      <div className="quest-grid achievements-list">
        {state.achievements.map(({ definition, completed, claimed }) => (
          <article key={definition.id} className="quest-card achievement-card">
            <div className="quest-heading">
              <h3>{definition.name[locale]}</h3>
              <span className={claimed ? 'victory' : 'difficulty'}>
                {claimed ? t('achievementClaimed') : completed ? t('achievementReady') : t('achievementLocked')}
              </span>
            </div>
            <p className="muted">{definition.description[locale]}</p>
            <p className="item-meta">
              {t('level')} {definition.requiredLevel} · {t('gold')} {definition.requiredGold} · {t('honor')} {definition.requiredHonor}
              {definition.requiredStoryChapter > 0 && ` · ${t('story')} ${definition.requiredStoryChapter}`}
              {definition.requireGuild && ` · ${t('guild')}`}
            </p>
            <p className="quest-rewards">
              +{definition.rewardGold} {t('gold')} · +{definition.rewardXp} XP · +{definition.rewardHonor} {t('honor')}
            </p>
            <div className="button-row">
              {claimed ? (
                <span className="owned-badge">{t('achievementClaimed')}</span>
              ) : completed ? (
                <button type="button" className="primary" disabled={busy} onClick={() => void claim(definition.id)}>
                  {t('claimAchievement')}
                </button>
              ) : (
                <span className="muted">{t('achievementNotCompleted')}</span>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
