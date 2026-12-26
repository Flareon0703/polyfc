// League players: 80 real footballers, 10 per club, as of December 2026.
// Every squad has 2 goalkeepers, 3 defenders, 3 midfielders and 2 forwards.
// Ratings are tuned so the eight clubs stay close on a 7-a-side pitch while
// keeping the real hierarchy.

import { CLUBS, CLUB_IDS, CLUB_LIST } from './clubs.js';

export const GK_ATTRIBUTE_KEYS = ['gkDiving', 'gkHandling', 'gkReflexes', 'gkKicking', 'gkPositioning'];
// Midfielder set-piece attribute: how well a player places and bends free kicks.
export const FREEKICK_ATTRIBUTE_KEYS = ['freeKick'];

const ROLE_WEIGHTS = {
  // Goalkeeper overall is driven mostly by the five goalkeeper attributes.
  GK: {
    gkDiving: 0.14, gkHandling: 0.10, gkReflexes: 0.13, gkPositioning: 0.08, gkKicking: 0.04,
    defending: 0.17, passing: 0.11, physical: 0.08, pace: 0.06, shooting: 0.04, dribbling: 0.05,
  },
  DEF: { defending: 0.4, physical: 0.2, pace: 0.15, passing: 0.1, dribbling: 0.08, shooting: 0.07 },
  MID: { passing: 0.26, freeKick: 0.07, dribbling: 0.2, defending: 0.15, shooting: 0.12, physical: 0.1, pace: 0.1 },
  FWD: { shooting: 0.35, pace: 0.2, dribbling: 0.2, physical: 0.12, passing: 0.08, defending: 0.05 },
};

export function computeOvr(attrs, role) {
  const weights = ROLE_WEIGHTS[role] ?? ROLE_WEIGHTS.MID;
  const src = attrs ?? {};
  // National and World Cup squads store only the six base attributes.
  let a = src;
  if (role === 'GK' && GK_ATTRIBUTE_KEYS.some((k) => typeof src[k] !== 'number')) a = { ...a, ...deriveGkAttrs(a) };
  if (role === 'MID' && typeof a.freeKick !== 'number') a = { ...a, freeKick: deriveFreeKick(a) };
  let total = 0;
  for (const key of Object.keys(weights)) total += (a[key] ?? 50) * weights[key];
  return Math.round(total);
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** Derive the five goalkeeper attributes from the six base attributes. */
export function deriveGkAttrs(attrs = {}) {
  const def = attrs.defending ?? 50;
  const phys = attrs.physical ?? 50;
  const pass = attrs.passing ?? 50;
  const pace = attrs.pace ?? 50;
  return {
    gkDiving: Math.round(clamp(def * 0.55 + phys * 0.25 + 18, 25, 99)),
    gkHandling: Math.round(clamp(def * 0.60 + phys * 0.15 + 20, 25, 99)),
    gkReflexes: Math.round(clamp(def * 0.55 + pace * 0.20 + 20, 25, 99)),
    gkKicking: Math.round(clamp(pass * 0.75 + phys * 0.20 + 5, 25, 99)),
    gkPositioning: Math.round(clamp(def * 0.50 + pass * 0.20 + phys * 0.10 + 12, 25, 99)),
  };
}

/** Derive free kick accuracy from passing and shooting when a player has no stored value. */
export function deriveFreeKick(attrs = {}) {
  const pass = attrs.passing ?? 50;
  const shot = attrs.shooting ?? 50;
  return Math.round(clamp(pass * 0.55 + shot * 0.45, 25, 99));
}

// p(clubId, slug, name, number, role, pos, age, nation, height, foot, trait,
//   [pace, shooting, passing, dribbling, defending, physical], backstory)
function p(clubId, slug, name, number, role, pos, age, nation, height, foot, trait, attrs, backstory) {
  const base = {
    pace: attrs[0], shooting: attrs[1], passing: attrs[2],
    dribbling: attrs[3], defending: attrs[4], physical: attrs[5],
  };
  return {
    id: `${clubId}-${slug}`, clubId, name, number, role, pos, age, nation, height, foot, trait,
    attrs: { ...base, ...deriveGkAttrs(base), freeKick: deriveFreeKick(base) },
    backstory,
  };
}

const REAL_PLAYERS_RAW = [
  // -------------------------------------------------------------------------
  // Real Madrid
  // -------------------------------------------------------------------------
  p('real-madrid', 'courtois', 'Thibaut Courtois', 1, 'GK', 'GK', 34, 'Belgium', 200, 'Left', 'The Wall',
    [62, 40, 78, 60, 95, 88],
    'One of the best goalkeepers of his generation, Courtois joined Real Madrid from Chelsea in 2018 and has won the Champions League and La Liga at the Bernabéu. His reach and calm under pressure make him hard to beat.'),
  p('real-madrid', 'lunin', 'Andriy Lunin', 13, 'GK', 'GK', 27, 'Ukraine', 192, 'Right', 'The Understudy',
    [62, 36, 74, 58, 86, 82],
    'The Ukrainian goalkeeper joined Real Madrid in 2018 and has proved a reliable back-up, with big performances in the Champions League when called upon.'),
  p('real-madrid', 'konate', 'Ibrahima Konaté', 16, 'DEF', 'DF', 27, 'France', 194, 'Right', 'The Duel Master',
    [88, 50, 76, 72, 91, 90],
    'The French centre-back joined Real Madrid in 2026 after five seasons at Liverpool. Tall, quick and aggressive, he loves to defend one against one.'),
  p('real-madrid', 'huijsen', 'Dean Huijsen', 4, 'DEF', 'DF', 21, 'Spain', 195, 'Right', 'The Passer',
    [82, 50, 82, 74, 88, 84],
    'A ball-playing Spanish centre-back born in the Netherlands, Huijsen joined Real Madrid in 2025 from Bournemouth. He strides out of defence and passes like a midfielder.'),
  p('real-madrid', 'cucurella', 'Marc Cucurella', 17, 'DEF', 'DF', 28, 'Spain', 172, 'Left', 'The Spark',
    [84, 48, 80, 78, 85, 80],
    'The Spanish left-back joined Real Madrid in 2026 after spells at Brighton and Chelsea. Combative and energetic, he is a European champion with Spain.'),
  p('real-madrid', 'bellingham', 'Jude Bellingham', 5, 'MID', 'CM', 23, 'England', 186, 'Right', 'The Complete Midfielder',
    [86, 88, 90, 90, 82, 88],
    'England’s star midfielder joined Real Madrid from Borussia Dortmund in 2023. He scores, creates and drives his team forward with rare hunger.'),
  p('real-madrid', 'valverde', 'Federico Valverde', 8, 'MID', 'CM', 28, 'Uruguay', 182, 'Right', 'The Engine Room',
    [86, 86, 88, 84, 82, 90],
    'The Uruguayan midfielder has been at Real Madrid since 2016. His running and thunderous shooting make him the heart of the team.'),
  p('real-madrid', 'tchouameni', 'Aurélien Tchouaméni', 14, 'MID', 'CM', 26, 'France', 187, 'Right', 'The Screen',
    [80, 76, 86, 80, 88, 90],
    'The French midfielder joined Real Madrid from Monaco in 2022. He shields the defence and breaks up play with long legs and good timing.'),
  p('real-madrid', 'mbappe', 'Kylian Mbappé', 10, 'FWD', 'ST', 28, 'France', 178, 'Right', 'The Lightning',
    [98, 96, 84, 95, 38, 84],
    'France’s captain and one of the fastest, most clinical forwards in football. Mbappé joined Real Madrid in 2024 and scores at every level.'),
  p('real-madrid', 'vinicius', 'Vinícius Júnior', 7, 'FWD', 'W', 26, 'Brazil', 176, 'Right', 'The Showstopper',
    [97, 91, 84, 96, 36, 74],
    'The Brazilian winger joined Real Madrid as a teenager in 2018. His pace, dribbling and joy on the left wing make him one of the game’s biggest stars.'),

  // -------------------------------------------------------------------------
  // Liverpool
  // -------------------------------------------------------------------------
  p('liverpool', 'alisson', 'Alisson Becker', 1, 'GK', 'GK', 34, 'Brazil', 191, 'Right', 'The Last Line',
    [62, 40, 80, 62, 96, 89],
    'Brazil’s first-choice goalkeeper joined Liverpool from Roma in 2018 and became one of the best shot-stoppers in the world. He is famous for his calm positioning and his late goals at the other end.'),
  p('liverpool', 'mamardashvili', 'Giorgi Mamardashvili', 25, 'GK', 'GK', 26, 'Georgia', 199, 'Right', 'The Giant Understudy',
    [64, 34, 72, 56, 85, 87],
    'The giant Georgian goalkeeper joined Liverpool from Valencia in 2025 after starring at Euro 2024. He waits behind Alisson for his chance.'),
  p('liverpool', 'van-dijk', 'Virgil van Dijk', 4, 'DEF', 'DF', 35, 'Netherlands', 193, 'Right', 'The General',
    [76, 62, 84, 72, 92, 92],
    'The Liverpool captain and the calm centre of their defence. Van Dijk joined from Southampton in 2018 and has won the Champions League and Premier League at Anfield.'),
  p('liverpool', 'kerkez', 'Miloš Kerkez', 6, 'DEF', 'DF', 23, 'Hungary', 176, 'Left', 'The Overlap Runner',
    [88, 46, 76, 76, 84, 80],
    'A fast, left-sided Hungarian full-back who joined Liverpool from Bournemouth in 2025. He bombs forward to overlap and never stops running.'),
  p('liverpool', 'araujo', 'Ronald Araújo', 33, 'DEF', 'DF', 27, 'Uruguay', 188, 'Right', 'The Enforcer',
    [85, 48, 72, 70, 90, 92],
    'The powerful Uruguayan centre-back joined Liverpool on loan from Barcelona in 2026. Strong in the air and quick across the ground, he loves a physical duel.'),
  p('liverpool', 'wirtz', 'Florian Wirtz', 7, 'MID', 'CM', 23, 'Germany', 176, 'Right', 'The Creator',
    [89, 91, 96, 96, 66, 79],
    'Germany’s creative star joined Liverpool from Bayer Leverkusen in 2025. He finds pockets of space, feeds runners and scores from midfield.'),
  p('liverpool', 'szoboszlai', 'Dominik Szoboszlai', 8, 'MID', 'CM', 26, 'Hungary', 186, 'Right', 'The Engine',
    [86, 88, 88, 85, 74, 86],
    'The Hungary captain joined Liverpool from RB Leipzig in 2023. He runs all day, strikes the ball cleanly and takes the big set pieces.'),
  p('liverpool', 'mac-allister', 'Alexis Mac Allister', 10, 'MID', 'CM', 27, 'Argentina', 176, 'Right', 'The Metronome',
    [78, 80, 88, 86, 78, 76],
    'A World Cup winner with Argentina in 2022, Mac Allister joined Liverpool from Brighton in 2023. He sets the tempo and arrives late in the box.'),
  p('liverpool', 'isak', 'Alexander Isak', 9, 'FWD', 'ST', 27, 'Sweden', 192, 'Right', 'The Cool Finisher',
    [92, 93, 79, 90, 36, 83],
    'The tall Swedish striker joined Liverpool from Newcastle United in 2025. Smooth on the ball and deadly in front of goal, he is one of Europe’s most complete number nines.'),
  p('liverpool', 'barcola', 'Bradley Barcola', 29, 'FWD', 'W', 24, 'France', 182, 'Right', 'The Direct Runner',
    [96, 86, 79, 90, 32, 72],
    'A lightning-quick French winger who arrived at Liverpool in 2026 from Paris Saint-Germain. He takes on full-backs and attacks the space behind the defence.'),

  // -------------------------------------------------------------------------
  // FC Barcelona
  // -------------------------------------------------------------------------
  p('barcelona', 'joan-garcia', 'Joan García', 1, 'GK', 'GK', 25, 'Spain', 190, 'Right', 'The Shot Stopper',
    [68, 36, 84, 66, 91, 87],
    'The Catalan goalkeeper joined Barcelona from neighbours Espanyol in 2025. He is agile, commanding and confident with the ball at his feet.'),
  p('barcelona', 'szczesny', 'Wojciech Szczęsny', 13, 'GK', 'GK', 36, 'Poland', 196, 'Right', 'The Veteran',
    [56, 30, 74, 56, 86, 82],
    'The Polish veteran joined Barcelona in 2024 and has provided calm cover in goal whenever called upon.'),
  p('barcelona', 'kounde', 'Jules Koundé', 23, 'DEF', 'DF', 28, 'France', 180, 'Right', 'The Lockdown',
    [87, 46, 82, 78, 90, 85],
    'The French defender joined Barcelona from Sevilla in 2022. He plays right-back or centre-back and rarely gets beaten in a duel.'),
  p('barcelona', 'cubarsi', 'Pau Cubarsí', 5, 'DEF', 'DF', 19, 'Spain', 184, 'Right', 'The Calm One',
    [81, 44, 88, 78, 91, 82],
    'A La Masia centre-back who became a Barcelona regular as a teenager. Calm on the ball and quick to read danger, he is the future of the defence.'),
  p('barcelona', 'eric-garcia', 'Eric García', 24, 'DEF', 'DF', 25, 'Spain', 182, 'Right', 'The Utility Man',
    [78, 42, 82, 72, 84, 78],
    'A former Manchester City defender who returned to Barcelona in 2021. He can play centre-back, right-back or holding midfield.'),
  p('barcelona', 'pedri', 'Pedri', 8, 'MID', 'CM', 24, 'Spain', 174, 'Right', 'The Tempo',
    [82, 84, 97, 94, 78, 76],
    'The Canary Islands midfielder joined Barcelona from Las Palmas in 2020. His close control and vision make him the heartbeat of the team.'),
  p('barcelona', 'rodri', 'Rodri', 16, 'MID', 'CM', 30, 'Spain', 191, 'Right', 'The Midfield Brain',
    [74, 80, 91, 83, 92, 88],
    'The former Manchester City midfielder joined Barcelona in 2026. A Ballon d’Or winner and a European champion with Spain, he controls the middle of the pitch.'),
  p('barcelona', 'fermin-lopez', 'Fermín López', 7, 'MID', 'CM', 23, 'Spain', 178, 'Right', 'The Late Runner',
    [86, 90, 87, 86, 68, 79],
    'The dynamic midfielder came through La Masia and broke into the first team in 2023. He arrives late in the box and scores important goals.'),
  p('barcelona', 'lamine-yamal', 'Lamine Yamal', 10, 'FWD', 'W', 19, 'Spain', 180, 'Left', 'The Golden Boy',
    [92, 94, 93, 97, 36, 76],
    'The teenage star of Barcelona and Spain. Yamal broke into the first team at 15, won the European Championship as a teenager and is one of the most exciting talents in the world.'),
  p('barcelona', 'raphinha', 'Raphinha', 11, 'FWD', 'W', 30, 'Brazil', 176, 'Left', 'The Set-Piece King',
    [88, 90, 88, 89, 48, 76],
    'The Brazilian winger joined Barcelona from Leeds United in 2022. He scores, assists and takes almost every set piece.'),

  // -------------------------------------------------------------------------
  // FC Bayern Munich
  // -------------------------------------------------------------------------
  p('bayern', 'neuer', 'Manuel Neuer', 1, 'GK', 'GK', 40, 'Germany', 193, 'Right', 'The Sweeper-Keeper',
    [62, 42, 88, 66, 93, 88],
    'Germany’s legendary goalkeeper has been at Bayern since 2011. He changed the position with his sweeping and his passing.'),
  p('bayern', 'urbig', 'Jonas Urbig', 40, 'GK', 'GK', 23, 'Germany', 189, 'Right', 'The Apprentice',
    [64, 30, 74, 58, 82, 84],
    'The young German goalkeeper joined Bayern from Cologne in 2025. He is highly rated and learning from the best.'),
  p('bayern', 'upamecano', 'Dayot Upamecano', 2, 'DEF', 'DF', 28, 'France', 186, 'Right', 'The Recovery Pace',
    [88, 46, 76, 72, 90, 91],
    'The French centre-back joined Bayern from RB Leipzig in 2021. Powerful and quick, he steps out of defence to win the ball early.'),
  p('bayern', 'tah', 'Jonathan Tah', 4, 'DEF', 'DF', 30, 'Germany', 195, 'Right', 'The Wall',
    [82, 44, 76, 68, 90, 91],
    'A German centre-back who joined Bayern in 2025 from Bayer Leverkusen. Strong in the air and calm in build-up play.'),
  p('bayern', 'davies', 'Alphonso Davies', 19, 'DEF', 'DF', 26, 'Canada', 183, 'Left', 'The Turbo Full-Back',
    [96, 56, 78, 84, 80, 76],
    'The Canadian left-back joined Bayern in 2019. One of the fastest players in the world, he sprints past defenders and stops wingers.'),
  p('bayern', 'kimmich', 'Joshua Kimmich', 6, 'MID', 'CM', 31, 'Germany', 177, 'Right', 'The Captain',
    [79, 82, 92, 85, 82, 82],
    'Bayern’s captain and Germany’s midfield leader. Kimmich has been at Bayern since 2015 and sets the rhythm with his passing.'),
  p('bayern', 'musiala', 'Jamal Musiala', 10, 'MID', 'CM', 23, 'Germany', 184, 'Right', 'The Slalom Dribbler',
    [90, 88, 89, 97, 64, 78],
    'The German midfielder joined Bayern’s first team in 2020. His close dribbling and balance make him almost impossible to mark.'),
  p('bayern', 'olise', 'Michael Olise', 17, 'MID', 'W', 25, 'France', 183, 'Left', 'The Inswinger',
    [87, 89, 93, 93, 60, 78],
    'The French winger joined Bayern from Crystal Palace in 2024. He cuts in from the right and curls passes and shots with his left foot.'),
  p('bayern', 'kane', 'Harry Kane', 9, 'FWD', 'ST', 33, 'England', 188, 'Right', 'The Complete Striker',
    [83, 97, 92, 87, 54, 89],
    'England’s captain and record goalscorer joined Bayern in 2023. A complete striker, he scores with both feet, heads goals and drops deep to create.'),
  p('bayern', 'diaz', 'Luis Díaz', 14, 'FWD', 'W', 29, 'Colombia', 180, 'Right', 'The Fearless Winger',
    [93, 87, 80, 90, 46, 76],
    'The Colombian winger joined Bayern from Liverpool in 2025. Fearless on the ball and quick over the first yards, he attacks defenders all game.'),

  // -------------------------------------------------------------------------
  // Arsenal
  // -------------------------------------------------------------------------
  p('arsenal', 'raya', 'David Raya', 1, 'GK', 'GK', 31, 'Spain', 183, 'Right', 'The Distributor',
    [66, 36, 85, 68, 90, 83],
    'The Spanish goalkeeper joined Arsenal from Brentford in 2023. Brave off his line and a precise passer, he is key to how Arsenal build from the back.'),
  p('arsenal', 'kepa', 'Kepa Arrizabalaga', 13, 'GK', 'GK', 32, 'Spain', 186, 'Right', 'The Cup Keeper',
    [64, 30, 76, 60, 84, 80],
    'The former Chelsea goalkeeper joined Arsenal in 2025 and competes for the gloves in the cup competitions.'),
  p('arsenal', 'saliba', 'William Saliba', 2, 'DEF', 'DF', 25, 'France', 192, 'Right', 'The Cool Head',
    [86, 44, 80, 76, 90, 88],
    'A France centre-back who joined Arsenal permanently in 2022 after loan spells in his homeland. He defends with speed and composure.'),
  p('arsenal', 'gabriel', 'Gabriel Magalhães', 6, 'DEF', 'DF', 29, 'Brazil', 190, 'Left', 'The Aerial Threat',
    [82, 54, 76, 68, 91, 90],
    'The Brazilian centre-back signed from Lille in 2020. He dominates the air and loves a goal from a corner.'),
  p('arsenal', 'white', 'Ben White', 4, 'DEF', 'DF', 29, 'England', 186, 'Right', 'The Quiet Full-Back',
    [82, 42, 80, 72, 84, 80],
    'Joined Arsenal from Brighton in 2021. A versatile defender who is comfortable at right-back or centre-back.'),
  p('arsenal', 'rice', 'Declan Rice', 41, 'MID', 'CM', 27, 'England', 188, 'Right', 'The Driving Force',
    [82, 83, 89, 83, 90, 89],
    'The England midfielder joined Arsenal from West Ham in 2023. He covers every blade of grass and drives the team forward.'),
  p('arsenal', 'bruno-guimaraes', 'Bruno Guimarães', 39, 'MID', 'CM', 29, 'Brazil', 182, 'Right', 'The Regista',
    [76, 80, 90, 84, 82, 80],
    'The Brazilian midfielder joined Arsenal in 2026 from Newcastle United. He dictates play and sets the tone of the press.'),
  p('arsenal', 'odegaard', 'Martin Ødegaard', 8, 'MID', 'CM', 28, 'Norway', 178, 'Left', 'The Captain',
    [80, 87, 95, 90, 72, 73],
    'The Norway captain and Arsenal’s captain in midfield. Signed from Real Madrid in 2021, he is the team’s creative brain.'),
  p('arsenal', 'saka', 'Bukayo Saka', 7, 'FWD', 'W', 25, 'England', 178, 'Left', 'The Wide Threat',
    [90, 89, 87, 92, 44, 77],
    'The Arsenal academy graduate is one of England’s best right wingers. He cuts inside on his left foot and delivers for fun.'),
  p('arsenal', 'gyokeres', 'Viktor Gyökeres', 14, 'FWD', 'ST', 28, 'Sweden', 189, 'Right', 'The Powerhouse',
    [88, 89, 72, 82, 38, 90],
    'The Swedish striker joined Arsenal from Sporting CP in 2025. Strong, fast and relentless, he shoots from anywhere.'),

  // -------------------------------------------------------------------------
  // Manchester United
  // -------------------------------------------------------------------------
  p('man-utd', 'lammens', 'Senne Lammens', 1, 'GK', 'GK', 24, 'Belgium', 193, 'Right', 'The Young Keeper',
    [64, 34, 78, 62, 88, 87],
    'The young Belgian goalkeeper took the number one shirt at Old Trafford in 2025. He is tall, brave off his line and calm with the ball at his feet.'),
  p('man-utd', 'darlow', 'Karl Darlow', 12, 'GK', 'GK', 36, 'Wales', 186, 'Right', 'The Steady Hand',
    [58, 28, 68, 52, 78, 78],
    'An experienced Welsh goalkeeper who provides cover for the United first team. He is a steady voice in the dressing room.'),
  p('man-utd', 'dalot', 'Diogo Dalot', 2, 'DEF', 'DF', 27, 'Portugal', 183, 'Right', 'The Reliable Full-Back',
    [85, 48, 80, 76, 84, 82],
    'The Portuguese full-back joined Manchester United in 2018. He can play on either side and is known for his stamina and crossing.'),
  p('man-utd', 'maguire', 'Harry Maguire', 5, 'DEF', 'DF', 33, 'England', 194, 'Right', 'The Aerial Giant',
    [66, 54, 74, 64, 86, 90],
    'A towering England centre-back who joined United from Leicester City in 2019. He attacks every header and is a threat from corners.'),
  p('man-utd', 'martinez', 'Lisandro Martínez', 6, 'DEF', 'DF', 28, 'Argentina', 175, 'Left', 'The Butcher',
    [80, 48, 84, 78, 90, 86],
    'The Argentine defender joined from Ajax in 2022. Small for a centre-back but fierce in the tackle and excellent in possession, he is a World Cup winner with Argentina.'),
  p('man-utd', 'bruno-fernandes', 'Bruno Fernandes', 8, 'MID', 'CM', 32, 'Portugal', 179, 'Right', 'The Talisman',
    [78, 91, 95, 88, 74, 82],
    'The United captain and Portugal’s midfield leader. Since joining in 2020 he has been the club’s main source of goals, assists and noise.'),
  p('man-utd', 'tielemans', 'Youri Tielemans', 18, 'MID', 'CM', 29, 'Belgium', 176, 'Right', 'The Pass Master',
    [75, 84, 90, 85, 77, 78],
    'A Belgian midfielder who joined United from Aston Villa in 2025. He controls the tempo and scores from range.'),
  p('man-utd', 'mainoo', 'Kobbie Mainoo', 37, 'MID', 'CM', 21, 'England', 180, 'Right', 'The Smooth Carrier',
    [76, 72, 83, 86, 72, 74],
    'The academy graduate from Stockport burst into the United midfield as a teenager. Smooth on the ball and rarely rushed, he already has England caps.'),
  p('man-utd', 'mbeumo', 'Bryan Mbeumo', 19, 'FWD', 'W', 27, 'Cameroon', 173, 'Left', 'The Sharp Shooter',
    [90, 88, 79, 87, 40, 77],
    'The Cameroon forward joined United from Brentford in 2025. Quick, strong and calm in front of goal, he scores with either foot.'),
  p('man-utd', 'cunha', 'Matheus Cunha', 10, 'FWD', 'ST', 27, 'Brazil', 184, 'Right', 'The Trickster',
    [87, 82, 80, 88, 40, 79],
    'The Brazilian forward arrived from Wolves in 2025. He drops between the lines, takes defenders on and shoots on sight.'),

  // -------------------------------------------------------------------------
  // Borussia Dortmund
  // -------------------------------------------------------------------------
  p('dortmund', 'kobel', 'Gregor Kobel', 1, 'GK', 'GK', 29, 'Switzerland', 196, 'Right', 'The Reflex',
    [66, 36, 82, 66, 90, 87],
    'The Swiss goalkeeper joined Dortmund from Stuttgart in 2021. Known for his reflexes, he is one of the best shot-stoppers in Germany.'),
  p('dortmund', 'meyer', 'Alexander Meyer', 33, 'GK', 'GK', 35, 'Germany', 193, 'Right', 'The Veteran',
    [56, 28, 70, 52, 78, 80],
    'The experienced German goalkeeper has been at Dortmund since 2022 as a reliable back-up.'),
  p('dortmund', 'anton', 'Waldemar Anton', 3, 'DEF', 'DF', 30, 'Germany', 189, 'Right', 'The Organiser',
    [79, 44, 76, 68, 87, 85],
    'The German centre-back joined Dortmund from Stuttgart in 2024. He organises the back line and is strong in the air.'),
  p('dortmund', 'schlotterbeck', 'Nico Schlotterbeck', 4, 'DEF', 'DF', 27, 'Germany', 191, 'Left', 'The Passer',
    [84, 48, 86, 74, 90, 88],
    'A left-footed Germany centre-back who joined Dortmund from Freiburg in 2022. He defends on the front foot and starts attacks with long passes.'),
  p('dortmund', 'svensson', 'Daniel Svensson', 24, 'DEF', 'DF', 24, 'Sweden', 178, 'Left', 'The Wing-Back',
    [88, 44, 76, 76, 79, 76],
    'The young Swedish full-back joined Dortmund in 2025. Quick and energetic, he covers the whole left side.'),
  p('dortmund', 'nmecha', 'Felix Nmecha', 8, 'MID', 'CM', 26, 'Germany', 185, 'Right', 'The Surger',
    [82, 78, 84, 85, 70, 82],
    'The German midfielder joined Dortmund from Wolfsburg in 2023. Tall and powerful, he breaks lines with driving runs.'),
  p('dortmund', 'jobe-bellingham', 'Jobe Bellingham', 7, 'MID', 'CM', 21, 'England', 188, 'Right', 'The Young Leader',
    [78, 72, 79, 79, 73, 78],
    'The young English midfielder joined Dortmund in 2025. Strong, athletic and mature for his age, he is building his own name.'),
  p('dortmund', 'veerman', 'Joey Veerman', 25, 'MID', 'CM', 28, 'Netherlands', 185, 'Right', 'The Deep Playmaker',
    [71, 82, 92, 83, 72, 78],
    'The Dutch midfielder joined Dortmund in 2025. He is a deep-lying playmaker with an eye for the killer pass.'),
  p('dortmund', 'guirassy', 'Serhou Guirassy', 9, 'FWD', 'ST', 30, 'Guinea', 187, 'Right', 'The Poacher',
    [85, 92, 76, 85, 38, 88],
    'The Guinea striker joined Dortmund from Stuttgart in 2024. He scores with power and timing and was one of the top scorers in the Champions League.'),
  p('dortmund', 'beier', 'Maximilian Beier', 14, 'FWD', 'W', 24, 'Germany', 181, 'Right', 'The Livewire',
    [89, 85, 77, 85, 38, 75],
    'The German forward joined Dortmund from Hoffenheim in 2024. Quick and sharp in the box, he can play through the middle or wide.'),

  // -------------------------------------------------------------------------
  // Tottenham Hotspur
  // -------------------------------------------------------------------------
  p('tottenham', 'kinsky', 'Antonín Kinský', 31, 'GK', 'GK', 23, 'Czechia', 191, 'Right', 'The Rookie',
    [65, 32, 74, 60, 85, 85],
    'The young Czech goalkeeper joined Spurs in 2025. He is tall, quick to close the angle and confident on the ball.'),
  p('tottenham', 'dubravka', 'Martin Dúbravka', 39, 'GK', 'GK', 37, 'Slovakia', 191, 'Right', 'The Safe Hands',
    [56, 28, 70, 52, 81, 80],
    'A veteran Slovak goalkeeper who brings years of Premier League experience to the Spurs squad.'),
  p('tottenham', 'robertson', 'Andy Robertson', 3, 'DEF', 'DF', 32, 'Scotland', 178, 'Left', 'The Crosser',
    [83, 46, 85, 76, 84, 81],
    'The Scotland captain joined Tottenham in 2026 after a long, trophy-filled spell at Liverpool. He crosses like a winger and never stops running.'),
  p('tottenham', 'van-de-ven', 'Micky van de Ven', 37, 'DEF', 'DF', 25, 'Netherlands', 193, 'Left', 'The Recovery Rocket',
    [93, 44, 78, 76, 88, 85],
    'The Dutch centre-back joined Spurs from Wolfsburg in 2023. He is one of the fastest defenders in the game and recovers like a sprint champion.'),
  p('tottenham', 'porro', 'Pedro Porro', 23, 'DEF', 'DF', 27, 'Spain', 175, 'Right', 'The Whipped Cross',
    [85, 62, 83, 81, 80, 77],
    'The Spanish full-back signed from Sporting CP in 2023. His whipped crosses and long shots make him a constant threat down the right.'),
  p('tottenham', 'tonali', 'Sandro Tonali', 16, 'MID', 'CM', 26, 'Italy', 181, 'Right', 'The Deep Anchor',
    [76, 80, 88, 82, 82, 82],
    'The Italian midfielder joined Tottenham from Newcastle United in 2025. He is a complete midfielder: he tackles, passes and strikes the ball hard.'),
  p('tottenham', 'archie-gray', 'Archie Gray', 14, 'MID', 'CM', 20, 'England', 185, 'Right', 'The Young Engine',
    [78, 72, 79, 79, 73, 78],
    'A versatile England youth international from Leeds who joined Spurs in 2024. He plays midfield or right-back with equal calm.'),
  p('tottenham', 'kudus', 'Mohammed Kudus', 20, 'MID', 'W', 26, 'Ghana', 177, 'Left', 'The Press-Resistant Winger',
    [89, 85, 85, 92, 58, 82],
    'The Ghana winger joined Tottenham from West Ham in 2025. He holds off defenders with his strength and beats them with quick feet.'),
  p('tottenham', 'marmoush', 'Omar Marmoush', 22, 'FWD', 'ST', 27, 'Egypt', 183, 'Right', 'The Space Finder',
    [90, 84, 77, 85, 38, 77],
    'The Egypt forward joined Tottenham in 2026 after a spell at Manchester City. He is quick, direct and scores from wide or central positions.'),
  p('tottenham', 'solanke', 'Dominic Solanke', 19, 'FWD', 'ST', 29, 'England', 187, 'Right', 'The Target Man',
    [81, 83, 75, 79, 42, 87],
    'The England striker joined Spurs from Bournemouth in 2024. He holds the ball up, links play and scores in bursts.'),
];

export const ALL_PLAYERS = REAL_PLAYERS_RAW.map((raw) => {
  const club = CLUBS[raw.clubId];
  const ovr = computeOvr(raw.attrs, raw.role);
  const isStar = club?.starPlayerId === raw.id;
  return {
    ...raw,
    ovr,
    potential: Math.min(95, ovr + (raw.age <= 23 ? 4 : raw.age <= 26 ? 3 : 2)),
    isMarquee: isStar,
    isCaptain: isStar,
    isPro: false,
    wage: Math.round(ovr * ovr * 1.7),
    value: Math.round(Math.pow(Math.max(1, ovr - 45), 2) * 3400),
    clubName: club?.name ?? raw.clubId,
    clubCode: club?.code ?? '',
  };
});

export const PLAYERS_BY_ID = Object.fromEntries(ALL_PLAYERS.map((p) => [p.id, p]));

// One marquee star per club: the club captain / dressing-room leader.
export const MARQUEE_PLAYERS = ALL_PLAYERS.filter((p) => p.isMarquee);

export const MARQUEE_BY_ID = Object.fromEntries(MARQUEE_PLAYERS.map((p) => [p.id, p]));

export const SQUADS_BY_CLUB = Object.fromEntries(
  CLUB_IDS.map((clubId) => {
    const squad = ALL_PLAYERS.filter((p) => p.clubId === clubId);
    squad.sort((a, b) => {
      const order = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
      return order[a.role] - order[b.role] || b.ovr - a.ovr || a.name.localeCompare(b.name);
    });
    return [clubId, squad];
  }),
);

export function getSquad(clubId) {
  return SQUADS_BY_CLUB[clubId] ?? [];
}

export function getPlayerById(id) {
  return PLAYERS_BY_ID[id] ?? null;
}

export function getMarqueeForClub(clubId) {
  return MARQUEE_PLAYERS.find((p) => p.clubId === clubId) ?? null;
}

export function clubSquadStrength(clubId, styleId) {
  const squad = getSquad(clubId);
  const starters = pickBestEleven(squad);
  return starters.reduce((sum, p) => sum + p.ovr, 0) / Math.max(1, starters.length);
}

/**
 * Pick a 7-a-side XI: 1 GK, 2 DEF, 2 MID, 2 FWD. If a custom pro is supplied,
 * they enter the XI in their role (replacing the lowest-rated player there).
 */
export function pickBestEleven(squad) {
  const roles = ['GK', 'DEF', 'MID', 'FWD'];
  const counts = { GK: 1, DEF: 2, MID: 2, FWD: 2 };
  const chosen = [];
  for (const role of roles) {
    const list = squad.filter((p) => p.role === role).sort((a, b) => b.ovr - a.ovr || a.name.localeCompare(b.name));
    chosen.push(...list.slice(0, counts[role]));
  }
  return chosen;
}

export const ATTRIBUTE_LABELS = {
  pace: 'Pace',
  shooting: 'Shooting',
  passing: 'Passing',
  dribbling: 'Dribbling',
  defending: 'Defending',
  physical: 'Physical',
  gkDiving: 'Diving',
  gkHandling: 'Handling',
  gkReflexes: 'Reflexes',
  gkKicking: 'Kicking',
  gkPositioning: 'Positioning',
  freeKick: 'Free kick accuracy',
};

export const ATTRIBUTE_KEYS = ['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physical'];

export const ALL_ATTRIBUTE_KEYS = [...ATTRIBUTE_KEYS, ...GK_ATTRIBUTE_KEYS, ...FREEKICK_ATTRIBUTE_KEYS];

/** Dominant foot for your character: 'right' or 'left'. Real-player data uses 'Left'/'Right'. */
export function normalizeFoot(v) {
  return String(v ?? '').trim().toLowerCase() === 'left' ? 'left' : 'right';
}

export const FOOT_LABELS = { right: 'Right', left: 'Left' };
