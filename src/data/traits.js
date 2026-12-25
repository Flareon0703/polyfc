// Your player's character: one Personality and up to four PlayStyles.
// PlayStyles belong to your one character only (your career pro, or the player
// your look is on in other live matches). One source of truth for the menu,
// the save loader, the live match engine and the headless checks. Pure functions.

export const TRAIT_SLOTS = 4;

export const PERSONALITIES = {
  maverick: {
    id: 'maverick',
    name: 'Maverick',
    tagline: 'Cares about themselves',
    desc: 'Plays for their own numbers. +6 shooting, +5 dribbling, +2 pace. Shots hit harder and their goals are worth more on the ratings.',
    icon: 'star',
    color: '#FFC24A',
    bonuses: { shooting: 6, dribbling: 5, pace: 2 },
  },
  heartbeat: {
    id: 'heartbeat',
    name: 'Heartbeat',
    tagline: 'Cares for team-mates',
    desc: 'Lifts everyone around them. +6 passing, +3 dribbling. Every team-mate gets +2 to all attributes, passes are more accurate and assists are worth more on the ratings.',
    icon: 'heart',
    color: '#FF7DB8',
    bonuses: { passing: 6, dribbling: 3 },
    teamBonus: 2,
  },
  virtuoso: {
    id: 'virtuoso',
    name: 'Virtuoso',
    tagline: 'Always works hard',
    desc: 'Never stops running. +3 pace, +3 physical and +15 stamina. Sprinting drains much less stamina and running is 4% faster.',
    icon: 'bolt',
    color: '#68D8FF',
    bonuses: { pace: 3, physical: 3 },
    staminaMax: 15,
  },
};
export const PERSONALITY_ORDER = ['maverick', 'heartbeat', 'virtuoso'];

// Groups are shown in this order in the menu. Defending (6) + Physical (6)
// make 12 PlayStyles across the two groups.
export const PLAYSTYLE_GROUPS = [
  {
    id: 'scoring', name: 'Scoring', tagline: 'Put the ball in the net.',
    items: [
      { id: 'finesse', name: 'Finesse Shot', desc: 'Curve shots bend more and fly with better accuracy.' },
      { id: 'lowdriven', name: 'Low Driven Shot', desc: 'Normal and power shots stay low and travel faster.' },
      { id: 'gamechanger', name: 'Gamechanger', desc: 'Long-range shots (16 m and out) are more accurate and hit harder.' },
      { id: 'power', name: 'Power Shot', desc: 'Power shots are more accurate and faster.' },
      { id: 'chip', name: 'Chip Shot', desc: 'Chips are more accurate over a rushing keeper.' },
      { id: 'trivela', name: 'Trivela', desc: 'Curve shots bend harder and travel faster.' },
      { id: 'deadball', name: 'Dead Ball', desc: 'Free kicks and penalties are more accurate and faster.' },
      { id: 'acrobatic', name: 'Acrobatic', desc: 'Shots taken under pressure are more accurate.' },
      { id: 'header', name: 'Precision Header', desc: 'Reach high balls and crosses more cleanly.' },
      { id: 'firsttime', name: 'First-Time Finish', desc: 'Shots taken straight after a pass are much more accurate.' },
    ],
  },
  {
    id: 'passing', name: 'Passing', tagline: 'Find the pass that breaks the line.',
    items: [
      { id: 'incisive', name: 'Incisive Pass', desc: 'Through balls are more accurate and travel faster.' },
      { id: 'pinged', name: 'Pinged Pass', desc: 'Ground passes travel faster.' },
      { id: 'tikitaka', name: 'Tiki Taka', desc: 'Short passes are much more accurate.' },
      { id: 'longball', name: 'Long Ball Pass', desc: 'Lofted passes are more accurate and faster.' },
      { id: 'whipped', name: 'Whipped Pass', desc: 'Crosses are more accurate and faster.' },
      { id: 'inventive', name: 'Inventive', desc: 'Passes under pressure are more accurate.' },
    ],
  },
  {
    id: 'control', name: 'Ball Control', tagline: 'Own the ball under your feet.',
    items: [
      { id: 'technical', name: 'Technical', desc: 'Dribbling is quicker and the ball is harder to tackle away.' },
      { id: 'rapid', name: 'Rapid', desc: 'Run faster while dribbling the ball.' },
      { id: 'firsttouch', name: 'First Touch', desc: 'Bigger reach to take a pass under control, and quicker control.' },
      { id: 'flair', name: 'Flair', desc: 'Dribbling is quicker and opponents find it harder to tackle you.' },
      { id: 'trickster', name: 'Trickster', desc: 'Faster dribbling; opponents find it harder to tackle you.' },
      { id: 'pressproven', name: 'Press Proven', desc: 'Shots and passes under pressure are more accurate; harder to tackle.' },
    ],
  },
  {
    id: 'defending', name: 'Defending', tagline: 'Win the ball back.',
    items: [
      { id: 'intercept', name: 'Intercept', desc: 'Bigger reach to cut out passes.' },
      { id: 'anticipate', name: 'Anticipate', desc: 'Standing tackles win the ball more often.' },
      { id: 'block', name: 'Block', desc: 'Can throw the body in front of a shot to block it.' },
      { id: 'jockey', name: 'Jockey', desc: 'Move faster when defending without the ball.' },
      { id: 'slidetackle', name: 'Slide Tackle', desc: 'Slides win the ball more often and give away fewer fouls.' },
      { id: 'aerialfortress', name: 'Aerial Fortress', desc: 'Win high balls and crosses with a bigger reach.' },
    ],
  },
  {
    id: 'physical', name: 'Physical', tagline: 'Win the duels and keep going.',
    items: [
      { id: 'bruiser', name: 'Bruiser', desc: 'Tackles win the ball more often.' },
      { id: 'relentless', name: 'Relentless', desc: 'Sprinting drains much less stamina.' },
      { id: 'quickstep', name: 'Quick Step', desc: 'Move and sprint 4% faster.' },
      { id: 'enforcer', name: 'Enforcer', desc: 'You give away fewer fouls and your tackles are cleaner.' },
      { id: 'longthrow', name: 'Long Throw', desc: 'You take throw-ins and throw the ball further.' },
      { id: 'strength', name: 'Strength', desc: 'Harder to knock off the ball: opponents win it less often.' },
    ],
  },
  {
    id: 'goalkeeping', name: 'Goalkeeping', tagline: 'For your player when he plays in goal.',
    items: [
      { id: 'farreach', name: 'Far Reach', desc: 'Bigger reach when you dive to make a save.' },
      { id: 'footwork', name: 'Footwork', desc: 'Move faster in goal and reach further when you dive.' },
      { id: 'rushout', name: 'Rush Out', desc: 'Dive faster and further off your line.' },
      { id: 'crossclaimer', name: 'Cross Claimer', desc: 'Bigger range to catch loose balls and crosses in your box.' },
      { id: 'deflector', name: 'Deflector', desc: 'Better at saving fast shots.' },
      { id: 'farthrow', name: 'Far Throw', desc: 'Release the ball quicker to start an attack.' },
      { id: 'reflexes', name: 'Quick Reflexes', desc: 'Better at saving close-range shots.' },
    ],
  },
];

export const PLAYSTYLE_LIST = PLAYSTYLE_GROUPS.flatMap((g) => g.items.map((it) => ({ ...it, group: g.id, groupName: g.name })));
export const PLAYSTYLE_MAP = Object.fromEntries(PLAYSTYLE_LIST.map((it) => [it.id, it]));
export const PLAYSTYLE_GROUP_COUNTS = Object.fromEntries(PLAYSTYLE_GROUPS.map((g) => [g.id, g.items.length]));

export function defaultTraits() {
  return { personality: null, playstyles: [] };
}

/** Clean saved or user-edited traits: valid ids only, no repeats, max TRAIT_SLOTS. */
export function normalizeTraits(v) {
  const src = v && typeof v === 'object' ? v : {};
  const personality = PERSONALITIES[src.personality] ? src.personality : null;
  const out = [];
  if (Array.isArray(src.playstyles)) {
    for (const id of src.playstyles) {
      if (PLAYSTYLE_MAP[id] && !out.includes(id) && out.length < TRAIT_SLOTS) out.push(id);
    }
  }
  return { personality, playstyles: out };
}

export function getPlaystyle(id) {
  return PLAYSTYLE_MAP[id] ?? null;
}

export function personalityName(id) {
  return PERSONALITIES[id]?.name ?? null;
}
