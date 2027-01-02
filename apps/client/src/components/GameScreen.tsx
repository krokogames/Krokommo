import { useEffect, useState, type FormEvent } from 'react';
import {
  gameEvents,
  storyChapters,
  type GameState,
  type TranslationKey,
  type UpgradeStat
} from '@krokommo/shared';
import { io, type Socket } from 'socket.io-client';
import { api, ApiError, getToken } from '../api.js';
import { useI18n } from '../i18n.js';
import { Chat } from './Chat.js';
import { BossPanel } from './BossPanel.js';
import { DailyPanel } from './DailyPanel.js';
import { DungeonPanel } from './DungeonPanel.js';
import { GuildBossPanel } from './GuildBossPanel.js';
import { GuildTreasuryPanel } from './GuildTreasuryPanel.js';
import { PetPanel } from './PetPanel.js';
import { RunePanel } from './RunePanel.js';
import { SeasonPanel } from './SeasonPanel.js';
import { TitlePanel } from './TitlePanel.js';
import { WorldEventPanel } from './WorldEventPanel.js';
import { GuildChatPanel } from './GuildChatPanel.js';
import { LeaderboardPanel } from './LeaderboardPanel.js';
import { CharacterPreview } from './CharacterPreview.js';
import { AchievementPanel } from './AchievementPanel.js';
import { CraftingPanel } from './CraftingPanel.js';
import { GuildWarsPanel } from './GuildWarsPanel.js';
import { MarketPanel } from './MarketPanel.js';
import { PvpPanel } from './PvpPanel.js';
import { MissionPanel } from './MissionPanel.js';
import { Shop } from './Shop.js';
import { TrainingTavern } from './TrainingTavern.js';
import { TournamentPanel } from './TournamentPanel.js';
import { PaymentPanel } from './PaymentPanel.js';
import { SecurityPanel } from './SecurityPanel.js';

interface GameScreenProps {
  state: GameState;
  onState: (state: GameState) => void;
  onLogout: () => void;
}

type ConnectionState = 'connecting' | 'online' | 'disconnected';
type GameSection = 'character' | 'story' | 'training' | 'tournaments' | 'crafting' | 'missions' | 'achievements' | 'market' | 'guildWars' | 'pvp' | 'bosses' | 'dungeons' | 'guildBosses' | 'worldEvents' | 'seasons' | 'leaderboard' | 'daily' | 'pets' | 'runes' | 'titles' | 'treasury' | 'shop' | 'payments' | 'guild' | 'guildChat' | 'battles' | 'chat' | 'security';
type GameMenuGroup = 'overview' | 'adventure' | 'progress' | 'guild' | 'shop';

interface GameMenuSection {
  id: GameSection;
  label: TranslationKey;
}

interface GameMenuGroupDefinition {
  id: GameMenuGroup;
  label: TranslationKey;
  sections: GameMenuSection[];
}

const gameMenuGroups: GameMenuGroupDefinition[] = [
  {
    id: 'overview',
    label: 'menuOverview',
    sections: [
      { id: 'character', label: 'character' },
      { id: 'story', label: 'story' },
      { id: 'daily', label: 'dailyMissions' },
      { id: 'battles', label: 'recentBattles' },
      { id: 'chat', label: 'chat' },
      { id: 'security', label: 'apiSecurity' }
    ]
  },
  {
    id: 'adventure',
    label: 'menuAdventure',
    sections: [
      { id: 'training', label: 'trainingTavern' },
      { id: 'tournaments', label: 'tournaments' },
      { id: 'pvp', label: 'pvp' },
      { id: 'bosses', label: 'bossArena' },
      { id: 'dungeons', label: 'dungeons' },
      { id: 'guildBosses', label: 'guildBosses' },
      { id: 'worldEvents', label: 'worldEvents' },
      { id: 'seasons', label: 'arenaSeasons' },
      { id: 'leaderboard', label: 'leaderboard' }
    ]
  },
  {
    id: 'progress',
    label: 'menuProgress',
    sections: [
      { id: 'crafting', label: 'crafting' },
      { id: 'missions', label: 'missions' },
      { id: 'achievements', label: 'achievements' },
      { id: 'pets', label: 'pets' },
      { id: 'runes', label: 'runes' },
      { id: 'titles', label: 'titles' }
    ]
  },
  {
    id: 'guild',
    label: 'menuGuild',
    sections: [
      { id: 'guild', label: 'guild' },
      { id: 'guildWars', label: 'guildWars' },
      { id: 'guildChat', label: 'guildChat' },
      { id: 'treasury', label: 'guildTreasury' }
    ]
  },
  {
    id: 'shop',
    label: 'menuShop',
    sections: [
      { id: 'shop', label: 'shopInventory' },
      { id: 'payments', label: 'payments' },
      { id: 'market', label: 'market' }
    ]
  }
];

export function GameScreen({ state, onState, onLogout }: GameScreenProps) {
  const { t, locale, setLocale } = useI18n();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey>('errorGeneric');
  const [showError, setShowError] = useState(false);
  const [guildName, setGuildName] = useState('');
  const [guildTag, setGuildTag] = useState('');
  const [guildDescription, setGuildDescription] = useState('');
  const [activeSection, setActiveSection] = useState<GameSection>('character');
  const [openGroup, setOpenGroup] = useState<GameMenuGroup | null>('overview');

  useEffect(() => {
    const client = io({ auth: { token: getToken() } });
    setSocket(client);
    client.on('connect', () => setConnection('online'));
    client.on('disconnect', () => setConnection('disconnected'));
    const refresh = () => {
      void api.getState().then(onState).catch(() => undefined);
    };
    client.on(gameEvents.battle, refresh);
    client.on(gameEvents.story, refresh);
    client.on(gameEvents.market, refresh);
    client.on(gameEvents.worldEvent, refresh);
    const handleActionError = ({ error }: { error?: string }) => {
      if (error === 'rateLimitExceeded' || error === 'invalidInput') {
        setError(error);
        setShowError(true);
      }
    };
    client.on('action:error', handleActionError);
    return () => {
      client.off('action:error', handleActionError);
      client.close();
    };
  }, [onState]);

  const handleError = (cause: unknown) => {
    const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
    setError(code === 'invalidCredentials' || code === 'usernameTaken' || code === 'invalidInput' || code === 'needGold' || code === 'needRubies' || code === 'insufficientScope' || code === 'rateLimitExceeded' || code === 'trainingBlocksActions' || code === 'arenaDisabled' || code === 'tavernDisabled' ? code : 'errorGeneric');
    setShowError(true);
    setNotice(null);
  };

  const fight = async () => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await api.fight();
      onState(result.state);
      const won = result.battle.winnerId === result.state.player.id;
      setNotice(`${t(won ? 'victory' : 'defeat')} · ${t('battleResult', {
        gold: result.battle.goldReward,
        xp: result.battle.xpReward,
        honor: result.battle.honorReward
      })}`);
    } catch (cause) {
      handleError(cause);
    } finally {
      setBusy(false);
    }
  };

  const upgrade = async (stat: UpgradeStat) => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await api.upgrade({ stat });
      onState(result.state);
      setNotice(t('upgraded'));
    } catch (cause) {
      handleError(cause);
    } finally {
      setBusy(false);
    }
  };

  const createGuild = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setShowError(false);
    try {
      const result = await api.createGuild({ name: guildName, tag: guildTag, description: guildDescription });
      onState(result.state);
      setNotice(t('guildCreated'));
      setGuildName('');
      setGuildTag('');
      setGuildDescription('');
    } catch (cause) {
      handleError(cause);
    } finally {
      setBusy(false);
    }
  };

  const advanceStory = async () => {
    setBusy(true);
    setShowError(false);
    try {
      const result = await api.advanceStory();
      onState(result.state);
      setNotice(t('storyAdvanced'));
    } catch (cause) {
      handleError(cause);
    } finally {
      setBusy(false);
    }
  };

  const player = state.player;
  const trainingActive = Boolean(player.training);
  const chapter = storyChapters[locale][player.storyChapterIndex];
  const canAdvance = Boolean(chapter && player.xp >= chapter.requiredXp && player.honor >= chapter.requiredHonor);

  return (
    <div className="game-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">♛</span>
          <div>
            <p className="eyebrow">AURELIA ARENA</p>
            <h1>{t('appTitle')}</h1>
          </div>
        </div>
        <div className="topbar-actions">
          <div className="topbar-player" aria-label={t('playerStats')}>
            <span className="player-chip">{t('level')} {player.level}</span>
            <span className="player-chip">{player.gold} {t('gold')}</span>
            <span className="player-chip">{player.rubies} {t('rubies')}</span>
          </div>
          <span className={`connection ${connection}`}>{t(connection)}</span>
          <div className="language-switch">
            <button type="button" className={locale === 'en' ? 'active' : ''} onClick={() => setLocale('en')}>EN</button>
            <button type="button" className={locale === 'cs' ? 'active' : ''} onClick={() => setLocale('cs')}>CS</button>
          </div>
          <button type="button" onClick={onLogout}>{t('logout')}</button>
        </div>
      </header>

      {notice && <div className="notice">{notice}</div>}
      {showError && <div className="error-banner">{t(error)}</div>}

      <div className="game-layout">
        <nav className="game-menu" aria-label={t('gameMenu')}>
          <div className="menu-groups">
            {gameMenuGroups.map((group) => {
              const isOpen = openGroup === group.id;
              return (
                <section className={`menu-group${isOpen ? ' open' : ''}`} key={group.id}>
                  <button
                    type="button"
                    className="menu-group-toggle"
                    aria-expanded={isOpen}
                    aria-controls={`menu-group-${group.id}`}
                    onClick={() => setOpenGroup(isOpen ? null : group.id)}
                  >
                    <span>{t(group.label)}</span>
                    <span className="menu-group-chevron" aria-hidden="true">{isOpen ? '−' : '+'}</span>
                  </button>
                  {isOpen && (
                    <div className="menu-group-items" id={`menu-group-${group.id}`}>
                      {group.sections.map((section) => (
                        <button
                          key={section.id}
                          type="button"
                          className={activeSection === section.id ? 'active' : undefined}
                          aria-pressed={activeSection === section.id}
                          onClick={() => {
                            setActiveSection(section.id);
                            setOpenGroup(group.id);
                          }}
                        >
                          {t(section.label)}
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </nav>

        <main className="game-grid">
          <section className="panel" hidden={activeSection !== 'character'}>
            <h2>{t('playerStats')}</h2>
            <p className="player-name">{player.name}</p>
            <CharacterPreview inventory={state.inventory} items={state.items} />
            <dl className="stats-grid">
              <div><dt>{t('level')}</dt><dd>{player.level}</dd></div>
              <div><dt>{t('xp')}</dt><dd>{player.xp}</dd></div>
              <div><dt>{t('gold')}</dt><dd>{player.gold}</dd></div>
              <div><dt>{t('rubies')}</dt><dd>{player.rubies}</dd></div>
              <div><dt>{t('honor')}</dt><dd>{player.honor}</dd></div>
              <div><dt>{t('energy')}</dt><dd>{player.energy?.current ?? 0}/{player.energy?.max ?? 100}</dd></div>
              <div><dt>{t('health')}</dt><dd>{player.health}/{player.maxHealth}</dd></div>
              <div><dt>{t('attack')}</dt><dd>{player.attack}</dd></div>
              <div><dt>{t('defense')}</dt><dd>{player.defense}</dd></div>
            </dl>
            <div className="button-row">
              <button type="button" className="primary" onClick={() => void fight()} disabled={busy || trainingActive}>{t('fight')}</button>
            </div>
            {trainingActive && <p className="muted">{t('trainingBlocksActions')}</p>}
            <div className="button-row upgrades">
              <button type="button" onClick={() => void upgrade('attack')} disabled={busy}>{t('upgradeAttack')}</button>
              <button type="button" onClick={() => void upgrade('defense')} disabled={busy}>{t('upgradeDefense')}</button>
              <button type="button" onClick={() => void upgrade('maxHealth')} disabled={busy}>{t('upgradeMaxHealth')}</button>
            </div>
          </section>

          <section className="panel story-panel" hidden={activeSection !== 'story'}>
            <h2>{t('story')}</h2>
            {chapter ? (
              <article>
                <p className="eyebrow">{t('chapter', { number: chapter.order })}</p>
                <h3>{chapter.title}</h3>
                <p className="muted">{chapter.summary}</p>
                <p>{chapter.body}</p>
                <p><strong>{t('objective')}:</strong> {chapter.objective}</p>
                <p className="requirements">
                  {t('requiredXp')}: {player.xp}/{chapter.requiredXp} · {t('requiredHonor')}: {player.honor}/{chapter.requiredHonor}
                </p>
                <button type="button" className="primary" onClick={() => void advanceStory()} disabled={busy || !canAdvance}>
                  {t('advanceStory')}
                </button>
              </article>
            ) : (
              <p>{t('storyComplete')}</p>
            )}
          </section>

          <TrainingTavern state={state} onState={onState} hidden={activeSection !== 'training'} />

          <TournamentPanel state={state} onState={onState} hidden={activeSection !== 'tournaments'} />

          <CraftingPanel state={state} onState={onState} hidden={activeSection !== 'crafting'} />

          <MissionPanel state={state} onState={onState} hidden={activeSection !== 'missions'} />

          <AchievementPanel state={state} onState={onState} hidden={activeSection !== 'achievements'} />

          <MarketPanel state={state} onState={onState} hidden={activeSection !== 'market'} />

          <GuildWarsPanel state={state} onState={onState} hidden={activeSection !== 'guildWars'} />

          <PvpPanel state={state} onState={onState} hidden={activeSection !== 'pvp'} />

          <BossPanel state={state} onState={onState} hidden={activeSection !== 'bosses'} />

          <DungeonPanel state={state} onState={onState} hidden={activeSection !== 'dungeons'} />

          <GuildBossPanel state={state} onState={onState} hidden={activeSection !== 'guildBosses'} />

          <WorldEventPanel state={state} onState={onState} hidden={activeSection !== 'worldEvents'} />

          <SeasonPanel state={state} onState={onState} hidden={activeSection !== 'seasons'} />

          <LeaderboardPanel state={state} hidden={activeSection !== 'leaderboard'} />

          <DailyPanel state={state} onState={onState} hidden={activeSection !== 'daily'} />

          <PetPanel state={state} onState={onState} hidden={activeSection !== 'pets'} />

          <RunePanel state={state} onState={onState} hidden={activeSection !== 'runes'} />

          <TitlePanel state={state} onState={onState} hidden={activeSection !== 'titles'} />

          <GuildTreasuryPanel state={state} onState={onState} hidden={activeSection !== 'treasury'} />

          <Shop state={state} onState={onState} hidden={activeSection !== 'shop'} />

          <PaymentPanel hidden={activeSection !== 'payments'} />

          <SecurityPanel hidden={activeSection !== 'security'} />

          <section className="panel" hidden={activeSection !== 'guild'}>
            <h2>{t('guild')}</h2>
            {state.guild ? (
              <div>
                <h3>[{state.guild.tag}] {state.guild.name}</h3>
                <p>{state.guild.description}</p>
              </div>
            ) : (
              <div>
                <p className="muted">{t('noGuild')}</p>
                <form onSubmit={createGuild} className="stack">
                  <label>{t('guildName')}<input value={guildName} onChange={(event) => setGuildName(event.target.value)} required /></label>
                  <label>{t('guildTag')}<input value={guildTag} onChange={(event) => setGuildTag(event.target.value)} maxLength={5} required /></label>
                  <label>{t('guildDescription')}<textarea value={guildDescription} onChange={(event) => setGuildDescription(event.target.value)} maxLength={280} /></label>
                  <button type="submit" className="primary" disabled={busy}>{t('createGuild')}</button>
                </form>
              </div>
            )}
          </section>

          <section className="panel" hidden={activeSection !== 'battles'}>
            <h2>{t('recentBattles')}</h2>
            {state.recentBattles.length === 0 ? (
              <p className="muted">{t('noBattles')}</p>
            ) : (
              <ul className="battle-list">
                {state.recentBattles.map((battle) => {
                  const won = battle.winnerId === player.id;
                  return (
                    <li key={battle.id}>
                      <strong className={won ? 'victory' : 'defeat'}>{t(won ? 'victory' : 'defeat')}</strong>
                      <span>{battle.attackerName} vs {battle.defenderName}</span>
                      <small>+{battle.goldReward} {t('gold')} · +{battle.xpReward} XP · +{battle.honorReward} {t('honor')}</small>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <GuildChatPanel state={state} socket={socket} hidden={activeSection !== 'guildChat'} />

          <Chat socket={socket} hidden={activeSection !== 'chat'} />
        </main>
      </div>
    </div>
  );
}
