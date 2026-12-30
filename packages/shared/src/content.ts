import type { Locale } from './types.js';

export interface StoryChapter {
  id: string;
  order: number;
  title: string;
  summary: string;
  body: string;
  objective: string;
  requiredXp: number;
  requiredHonor: number;
  rewardGold: number;
}

export interface ArenaOpponent {
  name: string;
  level: number;
}

export const storyChapters: Record<Locale, StoryChapter[]> = {
  en: [
    {
      id: 'sand-remembers',
      order: 1,
      title: 'The Sand Remembers',
      summary: 'A nameless gladiator wakes beneath the arena of Aurelia.',
      body: 'You wake beneath the arena of Aurelia with a mark of fire on your palm. The crowd chants a name that is not yours. A veiled merchant offers you a rusted sword and a warning: the Crown of Dawn was broken here.',
      objective: 'Win your first arena battles and earn the trust of the Free Blades.',
      requiredXp: 40,
      requiredHonor: 5,
      rewardGold: 50
    },
    {
      id: 'whispers-below',
      order: 2,
      title: 'Whispers Below the Arena',
      summary: 'The tunnels beneath the sand tell a forbidden story.',
      body: 'In the tunnels beneath the sand, gladiators speak of a second moon and a king who never died. The Emerald Serpent guards a sealed gate, while the Silver Lion demands your oath.',
      objective: 'Reach 120 XP and 15 honor to uncover the hidden passage.',
      requiredXp: 120,
      requiredHonor: 15,
      rewardGold: 90
    },
    {
      id: 'serpents-oath',
      order: 3,
      title: "The Serpent's Oath",
      summary: 'Every victory feeds an ancient seal.',
      body: 'The Serpent reveals that every arena battle feeds an ancient seal. Your victories have weakened it. To stop the Hollow King, you must decide which faction will hold the gate.',
      objective: 'Defeat champions in the lower arena and gather 35 honor.',
      requiredXp: 240,
      requiredHonor: 35,
      rewardGold: 140
    },
    {
      id: 'lions-banner',
      order: 4,
      title: "The Lion's Banner",
      summary: 'Two factions offer opposite paths to the crown.',
      body: "The Silver Lion offers forgiveness, but its banner hides a map to the crown's first shard. The Free Blades ask you to steal it back.",
      objective: 'Become a seasoned fighter with 300 XP and 60 honor.',
      requiredXp: 300,
      requiredHonor: 60,
      rewardGold: 220
    },
    {
      id: 'shattered-crown',
      order: 5,
      title: 'The Shattered Crown',
      summary: 'The last seal opens at midnight.',
      body: "At midnight, the seals open. You stand before the Hollow King, wearing your own face. The crown's last shard lies in the sand between you.",
      objective: 'Gather 600 XP and 120 honor to enter the throne of ash.',
      requiredXp: 600,
      requiredHonor: 120,
      rewardGold: 500
    }
  ],
  cs: [
    {
      id: 'sand-remembers',
      order: 1,
      title: 'Písek pamatuje',
      summary: 'Bez jména probouzející se gladiátor pod arénou Aurelie.',
      body: 'Probouzíte se pod arénou Aurelie s ohnivou značkou na dlani. Dav skanduje jméno, které vám nepatří. Záhadný obchodník vám nabízí zrezivělý meč a varování: Koruna úsvitu byla zde rozbita.',
      objective: 'Vyhrajte první arénové souboje a získejte důvěru Svobodných čepelí.',
      requiredXp: 40,
      requiredHonor: 5,
      rewardGold: 50
    },
    {
      id: 'whispers-below',
      order: 2,
      title: 'Šepoty pod arénou',
      summary: 'Tunely pod pískem vyprávějí zakázaný příběh.',
      body: 'V tunelech pod pískem gladiátoři mluví o druhém měsíci a králi, který nikdy neumřel. Stříbrný lev žádá vaši přísahu a Nefritový had střeží zapečetěnou bránu.',
      objective: 'Získejte 120 XP a 15 cti, abyste odhalili skrytou chodbu.',
      requiredXp: 120,
      requiredHonor: 15,
      rewardGold: 90
    },
    {
      id: 'serpents-oath',
      order: 3,
      title: 'Hadí přísaha',
      summary: 'Každé vítězství živí starodávnou pečeť.',
      body: 'Nefritový had odhalí, že každý arénový souboj živí starodávnou pečeť. Vaše vítězství ji oslabila. Abyste zastavili Polého krále, musíte rozhodnout, která frakce bránu udrží.',
      objective: 'Poražte šampiony v dolní aréně a získejte 35 cti.',
      requiredXp: 240,
      requiredHonor: 35,
      rewardGold: 140
    },
    {
      id: 'lions-banner',
      order: 4,
      title: 'Prapor lva',
      summary: 'Dvě frakce nabízejí opačné cesty ke koruně.',
      body: 'Stříbrný lev nabízí odpuštění, ale na jeho praporu je skryta mapa k prvnímu střepu koruny. Svobodné čepele vás žádají, abyste mapu ukradli zpět.',
      objective: 'Staňte se zkušeným bojovníkem se 300 XP a 60 cti.',
      requiredXp: 300,
      requiredHonor: 60,
      rewardGold: 220
    },
    {
      id: 'shattered-crown',
      order: 5,
      title: 'Rozbitá koruna',
      summary: 'Poslední pečeť se otevírá o půlnoci.',
      body: 'O půlnoci se pečeti otevírají. Stojíte před Polým králem, který má vaši tvář. Poslední střep koruny leží v písku mezi vámi.',
      objective: 'Získejte 600 XP a 120 cti, abyste vstoupili do trůnu popela.',
      requiredXp: 600,
      requiredHonor: 120,
      rewardGold: 500
    }
  ]
};

export const arenaOpponents: Record<Locale, ArenaOpponent[]> = {
  en: [
    { name: 'Training Dummy', level: 1 },
    { name: 'Rusty Squire', level: 2 },
    { name: 'Sand Reaver', level: 4 },
    { name: 'Serpent Acolyte', level: 6 }
  ],
  cs: [
    { name: 'Cvičný panák', level: 1 },
    { name: 'Zrezivělý pacholek', level: 2 },
    { name: 'Pískový lupič', level: 4 },
    { name: 'Nefritový adept', level: 6 }
  ]
};
