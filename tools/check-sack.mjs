// Dev check: mid-season sacking must produce a complete seasonReview
// (the same shape the season review UI renders). Run: node tools/check-sack.mjs
import * as M from '../src/engine/manager.js';

const st = M.createManagerState({ managerName: 'Sack Test', archetypeId: 'motivator', clubId: 'kingsmoor', seed: 7 });
let guard = 0;
while (st.status === 'active' && st.round < 6 && guard++ < 10) {
  const res = M.simulateManagerMatch(st);
  M.finalizeManagerRound(st, res);
}
console.log('before sack: round', st.round, 'status', st.status, 'board', st.ratings.board);
st.ratings.board = 14;
const res = M.simulateManagerMatch(st);
res.gf = 0; res.ga = 6; res.goalsFor = [];
res.goalsAgainst = Array.from({ length: 6 }, (_, i) => ({
  playerId: null, playerName: `Opponent ${i + 1}`, assistId: null, assistName: null, minute: 10 + i * 10,
}));
const rev = M.finalizeManagerRound(st, res);
const sr = st.seasonReview;
const required = ['season', 'clubId', 'clubName', 'position', 'played', 'won', 'drawn', 'lost', 'gf', 'ga', 'points',
  'championId', 'championName', 'verdict', 'verdictGrade', 'trophy', 'boardDelta', 'fanDelta', 'overall',
  'managerGrade', 'message', 'table', 'record', 'topScorers', 'boardMood'];
const missing = required.filter((k) => sr?.[k] === undefined);
console.log('after sack: status', st.status, 'round', st.round, 'review.round', rev?.round, 'board', st.ratings.board);
console.log('seasonReview missing fields:', missing.length ? missing.join(',') : 'none');
console.log('verdict:', sr?.verdict, '| grade:', sr?.verdictGrade, '| managerGrade:', sr?.managerGrade, '| pos:', sr?.position,
  '| pts:', sr?.points, '| champion:', sr?.championName, '| topScorers:', sr?.topScorers?.length, '| history:', st.history.length);
let bad = missing.length > 0 || st.status !== 'sacked';
if (Number.isNaN(Number(sr?.overall)) || Number.isNaN(Number(sr?.points)) || Number.isNaN(Number(sr?.boardDelta))) bad = true;
// startNextManagerSeason must refuse after a sacking
const next = M.startNextManagerSeason(st);
if (next) bad = true;
console.log('next season allowed after sacking:', next, '| bad:', bad ? 'YES' : 'no');
if (bad) process.exit(1);
