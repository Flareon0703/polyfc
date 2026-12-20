// Composer for the live match engine. MatchCore holds state and the frame
// loop; actions, AI and ball physics are method mixins assigned to the
// prototype here so every instance has the full engine before construction.

import { MatchCore } from './match-core.js';
import actions from './match-actions.js';
import ai from './match-ai.js';
import ball from './match-ball.js';

export class MatchEngine extends MatchCore {}

Object.assign(MatchEngine.prototype, actions, ai, ball);

export { FIELD } from './match-helpers.js';
