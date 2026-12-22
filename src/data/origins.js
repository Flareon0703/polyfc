// Player career origins, positions, manager backgrounds and career decisions.

export const POSITIONS = {
  ST: {
    id: 'ST',
    label: 'Striker',
    role: 'FWD',
    slot: 0,
    short: 'ST',
    blurb: 'Lead the line. Live for the final ball.',
    base: { pace: 68, shooting: 70, passing: 58, dribbling: 66, defending: 34, physical: 62 },
    targetContributions: 7,
  },
  W: {
    id: 'W',
    label: 'Winger',
    role: 'FWD',
    slot: 1,
    short: 'W',
    blurb: 'Hug the touchline. Beat your man. Cut inside.',
    base: { pace: 73, shooting: 64, passing: 62, dribbling: 72, defending: 36, physical: 54 },
    targetContributions: 7,
  },
  CM: {
    id: 'CM',
    label: 'Midfielder',
    role: 'MID',
    slot: 1,
    short: 'CM',
    blurb: 'Set the tempo. Link every phase of play.',
    base: { pace: 64, shooting: 60, passing: 72, dribbling: 68, defending: 58, physical: 60 },
    targetContributions: 5,
  },
  DF: {
    id: 'DF',
    label: 'Defender',
    role: 'DEF',
    slot: 1,
    short: 'DF',
    blurb: 'Win the ball. Win the duel. Win the respect.',
    base: { pace: 64, shooting: 42, passing: 58, dribbling: 52, defending: 73, physical: 70 },
    targetContributions: 3,
  },
};

export const POSITION_ORDER = ['ST', 'W', 'CM', 'DF'];

export const ORIGINS = {
  dockyard: {
    id: 'dockyard',
    title: 'The Dockyard Kid',
    label: 'Redhaven backstreets',
    homeClub: 'redhaven',
    rivalPlayerId: 'julian-crest',
    rivalClubId: 'kingsmoor',
    recommendedStyle: 'press',
    accent: '#FF6A4A',
    blurb: 'You learned football between shipping containers. Nobody handed you anything.',
    trait: {
      name: 'Dockyard Grit',
      desc: '+6 defending, +5 physical, +2 pace. You do not stop running.',
    },
    bonuses: { pace: 2, shooting: -1, passing: -1, dribbling: 0, defending: 6, physical: 5 },
    whyRival:
      'Julian Crest is everything you were told you could never be: polished, protected, anointed. He grew up on Kingsmoor Hill while you marked out goals with chalk on the docks. When scouts compared him to you, they used the word "pedigree". You have been waiting to answer ever since.',
    chapters: [
      {
        title: 'Chapter I — Containers and Dreams',
        unlock: 0,
        text:
          'Redhaven smells of salt, diesel and frying onions. You grew up in a flat above a chandlery, with a courtyard the size of a penalty box and a wall that counted as a second goalkeeper. Your first ball was a bundle of plastic bags wrapped tight with packing tape.\n\nEvery Saturday you watched the Dockers from the top of the harbour wall until a steward chased you down. You learned two things there: the crowd can lift a tired pair of legs, and nobody in Port Halcyon respects a player who shirks a tackle.\n\nWhen Redhaven offered you a place in their under-18 side, you ran home so fast you forgot your boots at the ground. The coach drove them over. "You will need these," he said. "And a lot more."',
      },
      {
        title: 'Chapter II — The First Whistle',
        unlock: 1,
        text:
          'The first-team dressing room is louder than you imagined. Older players tell jokes you do not understand yet and tie their laces the way your father ties knots on the trawlers. You sit in the corner, taping your ankles, and wait for your name on the board.\n\nOn the pitch there is no time to be nervous. The crowd sings, the ball moves, and your legs do what they have always done: chase, press, chase again. After the whistle an old docker by the tunnel nods once. From him, that is a trophy.',
      },
      {
        title: 'Chapter III — Across the Water',
        unlock: 3,
        text:
          'The first time you share a pitch with Julian Crest, he claps politely before kick-off. It is not an insult. It is worse: it is polite. He plays like the game owes him something and has already agreed to pay.\n\nYou do not try to out-pass him. You run into the spaces he likes, make the simple pass, and leave a little of your boot in the first fifty-fifty. By the hour mark his collar is wet and his hair is out of place. The Crown & Anchor is never just ninety minutes. It is every year of being told the hill knows best.',
      },
    ],
  },
  academy: {
    id: 'academy',
    title: 'The Academy Prodigy',
    label: 'Kingsmoor golden boy',
    homeClub: 'kingsmoor',
    rivalPlayerId: 'callum-shore',
    rivalClubId: 'redhaven',
    recommendedStyle: 'tikitaka',
    accent: '#F7C948',
    blurb: 'Top of every class since age seven. Now prove you belong with the seniors.',
    trait: {
      name: 'Golden Touch',
      desc: '+7 passing, +5 dribbling, +2 shooting. The ball loves your feet.',
    },
    bonuses: { pace: -1, shooting: 2, passing: 7, dribbling: 5, defending: -4, physical: -2 },
    whyRival:
      'Callum Shore was released by Kingsmoor at fifteen. Now he plays for Redhaven, scores impossible volleys and gives interviews with your name in them. He calls you "the poster boy". He says the academy coaches wrapped you in cotton wool. Every time he scores, someone sends you the clip.',
    chapters: [
      {
        title: 'Chapter I — The Chosen One',
        unlock: 0,
        text:
          'You have worn the Kingsmoor blue since you were seven. Your first boots were presented on a velvet cushion by a club legend whose name is on the West Stand. Photographers took pictures. Your mother cried. You mostly remember wanting to leave the stage and go and play.\n\nAt the academy they teach the ball as a language: never panic, never force it, always offer the next pass. You were captain of every age group by fourteen. The local paper called you "the next Crown Prince" before you had played a senior minute.\n\nAt night you would hear the terraces from your bedroom window when Crownfield hosted evening matches. The roar arrived a second after the goal. You would count the seconds and dream of causing the next one.',
      },
      {
        title: 'Chapter II — Cotton Wool',
        unlock: 1,
        text:
          'The senior pros are not impressed by potential. On your first day a midfielder twice your age put you on the floor with a fair shoulder charge, then helped you up and told you to stop looking for the referee.\n\nYou learn that the game is faster than the academy and less polite. Your first appearance is a blur of white shirts and crowd noise. One pass in behind, one touch out of your feet, one look up. For ten minutes you belong. It is the best ten minutes of your life, and it is not nearly enough.',
      },
      {
        title: 'Chapter III — The Boy from Harbour Road',
        unlock: 3,
        text:
          'Callum Shore does not stop talking. Before the Crown & Anchor he tells three newspapers that you have never heard a real crowd, only polite applause. The Harbour Park crowd boos your name during the warm-up, which is how you know he has done his job.\n\nOut on the grass he is all elbows and thunder. You are all angles and soft touches. When he scores from twenty-five yards he runs past you with a finger to his lips. In the return fixture at Crownfield, the brass band plays and the whole hill waits to see what you are made of. This is no longer about potential.',
      },
    ],
  },
  steelborn: {
    id: 'steelborn',
    title: 'The Steelborn',
    label: 'Ironvale late bloomer',
    homeClub: 'ironvale',
    rivalPlayerId: 'marcus-kane',
    rivalClubId: 'northbridge',
    recommendedStyle: 'lowblock',
    accent: '#B6A6FF',
    blurb: 'Stacked steel coils at eighteen. Now nobody wants to stand in your way.',
    trait: {
      name: 'Iron Will',
      desc: '+7 physical, +5 defending, +4 shooting. Every duel is a personal matter.',
    },
    bonuses: { pace: -2, shooting: 4, passing: -1, dribbling: -2, defending: 5, physical: 7 },
    whyRival:
      'Marcus Kane was born three miles away in Northbridge and was the local golden boy before he could shave. You played against him once in a works cup when you were eighteen. He scored twice, then walked past without shaking your hand. You have kept the match programme and the memory. He has probably forgotten your name. That is the point.',
    chapters: [
      {
        title: 'Chapter I — Coils and Cold Mornings',
        unlock: 0,
        text:
          'Your first job was stacking steel coils in the Ironvale yard. Eight-hour shifts, steel-toed boots and a lunch box with your name painted on the lid. On Sundays you played for the works team on a pitch that was more mud than grass. You were big, awkward and impossible to knock off the ball.\n\nWhen a flu outbreak emptied Ironvale\'s reserve squad, the coach called you at six in the morning. "Bring your boots." You brought the wrong ones, borrowed a pair, and marked the academy\'s best prospect out of the game. On Monday the yard gave you an extra shift. On Tuesday the club gave you a contract.\n\nYou know exactly what it costs to lose this. So you play like the alternative is still waiting for you at the steelworks.',
      },
      {
        title: 'Chapter II — The Long Way',
        unlock: 1,
        text:
          'Your first senior match is on a freezing Tuesday in front of nine hundred people. You head away everything that comes near you, argue with the referee about nothing, and walk off with a bruise the shape of the ball on your ribs.\n\nIn the Anvil Ground dressing room there is a plaque with the names of the 1954 cup team, all steelyard men. Your name is not there yet. You do not say it out loud, but you look at that wall every single day.',
      },
      {
        title: 'Chapter III — The Forge',
        unlock: 3,
        text:
          'Northbridge is never quiet. The old crane turns, the brass drums beat, and Marcus Kane stands in the tunnel with his boots tied tight and his eyes on the floor. You have seen the highlight reel a hundred times. You know he likes to come short, roll his marker and finish with his left.\n\nThe Forge Derby is not a normal match. The ball is in the air more than it is on the grass. Every header is a small war. When you finally meet Kane at a corner, he looks at you properly for the first time. "Do I know you?" he asks. You smile. He will.',
      },
    ],
  },
  showman: {
    id: 'showman',
    title: 'The Night-Pitch Showman',
    label: 'Blackwater street footballer',
    homeClub: 'blackwater',
    rivalPlayerId: 'rafael-vela',
    rivalClubId: 'solaris',
    recommendedStyle: 'counter',
    accent: '#C7F54A',
    blurb: 'Futsal tricks, floodlights and a crowd that came to be entertained.',
    trait: {
      name: 'Street Flair',
      desc: '+7 dribbling, +5 shooting, +3 pace. Defending is for other people.',
    },
    bonuses: { pace: 3, shooting: 5, passing: 0, dribbling: 7, defending: -5, physical: -2 },
    whyRival:
      'Rafael Vela is what the television wants football to look like: stepovers, sunshine smile, slow-motion replays. He plays for Solaris, the glowing club across the water that has bought everything except history. When a reporter asked Vela about you, he laughed and said, "Blackwater? I only know the road sign." You have been waiting to introduce yourself properly.',
    chapters: [
      {
        title: 'Chapter I — Chalk Goals',
        unlock: 0,
        text:
          'You learned football on the night-pitch behind Blackwater market, where the goals were chalk on brick and the ball was never quite round. If you did not entertain the older kids, they did not pass to you. So you learned: elasticos, drag-backs, a no-look pass that fooled nobody the first time and everybody the tenth.\n\nFrom the roof of your family\'s laundromat you could see the floodlights of The Basin. On match nights the whole neighbourhood hummed with the sound. You used to promise yourself you would play there one day, in front of people who looked like you and spoke like you.\n\nBlackwater gave you a trial after a scout saw you tear apart a five-a-side tournament. The coach asked if you could defend. You said you would learn. He laughed and signed you anyway.',
      },
      {
        title: 'Chapter II — Eighty Minutes of Noise',
        unlock: 1,
        text:
          'The Basin is not like the night-pitch. It is louder, faster, and the older pros do not laugh when you try a stepover. The first time you lose the ball in your own half, the captain reads you the riot act in front of everyone.\n\nBut then the ball breaks, you turn, and the crowd makes a noise you have never heard up close. You run forty yards, round the last defender, and the ball is in the net before your brain catches up. On the walk home you can still hear them singing. Your mother has kept the match programme on the fridge.',
      },
      {
        title: 'Chapter III — Sundown',
        unlock: 3,
        text:
          'Solaris arrive with their orange bus, their glowing roof and Rafael Vela wearing sunglasses in the tunnel. A television crew follows him onto the pitch. Nobody points a camera at you. That is fine. You have never needed a camera to put on a show.\n\nVela scores first, a curling finish that even the Blackwater crowd claps before catching themselves. The second half is different. Every time Solaris lose the ball, you are already running. The floodlights hum. The old dock end begins to sing your name, not quite in tune. By the end, Vela knows exactly which road Blackwater is.',
      },
    ],
  },
};

export const ORIGIN_ORDER = ['dockyard', 'academy', 'steelborn', 'showman'];

export const MANAGER_ARCHETYPES = {
  tracksuit: {
    id: 'tracksuit',
    name: 'Tracksuit Technician',
    label: 'The grass whisperer',
    icon: 'whistle',
    blurb: 'You live on the training pitch. Sessions are sharp, players listen, details stick.',
    perk: 'Training gains are 30% stronger.',
    effect: { training: 1.3 },
  },
  motivator: {
    id: 'motivator',
    name: 'Dressing-Room Leader',
    label: 'The people manager',
    icon: 'heart',
    blurb: 'You know every player\'s story. Team talks land, morale recovers faster and the squad runs for you.',
    perk: '+8 starting morale. Team talks have a 35% bigger effect.',
    effect: { talk: 1.35, morale: 8 },
  },
  scholar: {
    id: 'scholar',
    name: 'Tactical Scholar',
    label: 'The chess player',
    icon: 'board',
    blurb: 'You see the game three passes ahead. New systems make sense quickly and opponents are read like open books.',
    perk: '+8 starting familiarity. Style changes cost less familiarity.',
    effect: { familiarity: 8, changeCost: 0.75 },
  },
};

export const MANAGER_ARCHETYPE_ORDER = ['tracksuit', 'motivator', 'scholar'];

export const TRAINING_FOCUS = {
  attack: {
    id: 'attack',
    name: 'Attack Patterns',
    short: 'Attack',
    icon: 'target',
    desc: '+2 shooting and +1 passing for your next match.',
    boosts: { shooting: 2, passing: 1 },
  },
  defence: {
    id: 'defence',
    name: 'Defensive Shape',
    short: 'Defence',
    icon: 'shield',
    desc: '+2 defending and +1 physical for your next match.',
    boosts: { defending: 2, physical: 1 },
  },
  fitness: {
    id: 'fitness',
    name: 'Fitness & Recovery',
    short: 'Fitness',
    icon: 'bolt',
    desc: '+12 stamina and +1 pace for your next match.',
    boosts: { stamina: 12, pace: 1 },
  },
  cohesion: {
    id: 'cohesion',
    name: 'Team Cohesion',
    short: 'Cohesion',
    icon: 'link',
    desc: '+5 playstyle familiarity and +2 morale before kick-off.',
    boosts: { passing: 0.5 },
  },
};

export const TRAINING_ORDER = ['attack', 'defence', 'fitness', 'cohesion'];

export const TEAM_TALKS = {
  calm: {
    id: 'calm',
    name: 'Stay Calm',
    line: '"Trust the shape. Keep your heads."',
    desc: 'Steady and composed. Small defensive and passing boost.',
    boosts: { defending: 0.5, passing: 0.5 },
    tone: 'safe',
  },
  fire: {
    id: 'fire',
    name: 'Fire Them Up',
    line: '"This is our house! Run for each other!"',
    desc: 'A morale surge. +1 pace and +1 physical, but risky if results turn.',
    boosts: { pace: 1, physical: 1 },
    tone: 'bold',
  },
  trust: {
    id: 'trust',
    name: 'Show Some Trust',
    line: '"Go and express yourselves."',
    desc: '+1 dribbling, +0.5 passing and +2 familiarity before kick-off.',
    boosts: { dribbling: 1, passing: 0.5 },
    tone: 'free',
  },
};

export const TEAM_TALK_ORDER = ['calm', 'fire', 'trust'];

export const CAREER_DECISIONS = [
  {
    id: 'local-paper',
    afterRound: 2,
    kicker: 'The Local Paper',
    title: 'A reporter wants a feature on you.',
    body: 'The phone has not stopped buzzing since the morning edition. Your club\'s press officer asks if you can stay behind after training.',
    options: [
      {
        label: 'Stay late for shooting drills',
        detail: '+1 shooting. Arrive tired to the photoshoot, but sharper in front of goal.',
        effects: { attrs: { shooting: 1 }, condition: -4, morale: 3 },
        outcome: 'You spent an extra hour firing balls into an empty net. The reporter got a rain-soaked photo and a better player.',
      },
      {
        label: 'Do the interview',
        detail: '+12 reputation, +9 fan love, +10 style XP.',
        effects: { reputation: 12, fans: 9, styleXP: 10 },
        outcome: 'You handled the questions like a veteran. The piece ran with the headline: "The kid who is not here to make up numbers."',
      },
    ],
  },
  {
    id: 'rival-quote',
    afterRound: 5,
    kicker: 'Rival Watch',
    title: 'Your rival says you are overrated.',
    body: 'A clip is going around: your personal rival laughing at a question about you. "Ask me when they do it against a real team," he says.',
    options: [
      {
        label: 'Fire back in the press',
        detail: '+15 reputation, +6 fans, +10 style XP. Raises the temperature.',
        effects: { reputation: 15, fans: 6, styleXP: 10, morale: -2 },
        outcome: 'You kept it short and sharp. The back pages loved it. So did your rival, who now has a headline of his own to answer.',
      },
      {
        label: 'Say nothing. Train harder.',
        detail: '+4 morale, +18 style XP.',
        effects: { morale: 4, styleXP: 18 },
        outcome: 'You taped the quote inside your locker and said nothing. The work was the answer, and the dressing room noticed.',
      },
    ],
  },
  {
    id: 'sports-science',
    afterRound: 9,
    kicker: 'The Fitness Team',
    title: 'Your body is sending a message.',
    body: 'The head of performance pulls you aside with two plans on a clipboard. "Pick one," she says. "You cannot do both properly."',
    options: [
      {
        label: 'Extra gym work',
        detail: '+1 physical, +1 pace. Condition drops a little.',
        effects: { attrs: { physical: 1, pace: 1 }, condition: -6, morale: 2 },
        outcome: 'You added muscle and a yard of pace. Your legs felt heavy for two days, then springy.',
      },
      {
        label: 'Yoga and recovery',
        detail: '+6 condition, +4 morale.',
        effects: { condition: 6, morale: 4 },
        outcome: 'You spent the week stretching, sleeping and breathing properly. You walked into the next match feeling like a new signing.',
      },
    ],
  },
  {
    id: 'run-in',
    afterRound: 12,
    kicker: 'The Run-In',
    title: 'The captain asks you to lead the huddle.',
    body: 'Four matches left in the season. The dressing room is quiet before warm-up. The captain catches your eye and steps back.',
    options: [
      {
        label: 'Lead the huddle',
        detail: '+5 morale, +9 fans, +1 passing.',
        effects: { morale: 5, fans: 9, attrs: { passing: 1 } },
        outcome: 'You did not shout. You just told the truth about how hard everyone had worked. Then you went out and ran harder than anyone.',
      },
      {
        label: 'Focus on your own game',
        detail: '+1 to your two best position attributes, +12 style XP.',
        effects: { attrs: { key1: 1, key2: 1 }, styleXP: 12 },
        outcome: 'You stayed late again, working on the details only you could see. The captain nodded. Some players lead with words; others with first touches.',
      },
    ],
  },
];

export const DIFFICULTIES = {
  casual: {
    id: 'casual',
    name: 'Casual',
    desc: 'More time, gentler opponents. Great for learning the controls.',
    aiSpeed: 0.92, aiReaction: 1.18, aiAccuracy: 0.85, aiPress: 0.85, oppPass: 0.9, userAssist: 1.15,
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    desc: 'The intended match. Balanced, quick and competitive.',
    aiSpeed: 1.0, aiReaction: 1.0, aiAccuracy: 1.0, aiPress: 1.0, oppPass: 1.0, userAssist: 1.0,
  },
  legend: {
    id: 'legend',
    name: 'Legend',
    desc: 'Relentless pressing and clinical opponents. Bring your best.',
    aiSpeed: 1.045, aiReaction: 0.86, aiAccuracy: 1.1, aiPress: 1.2, oppPass: 1.08, userAssist: 0.92,
  },
};
