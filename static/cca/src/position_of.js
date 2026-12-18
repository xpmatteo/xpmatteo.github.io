import { EVAL_CASE_KIND } from "./ai/eval_cases.js";
import { EVIDENCE_KIND } from "./ai_evidence.js";
import { replayGame } from "./game_record.js";
import { isTurnStart, POSITION_KIND, savePosition } from "./model/position.js";

/**
 * The position a file is about.  An evidence package holds the position at the start of the AI's
 * turn (older packages replay their game to it); a saved game, or an evidence package with `at`,
 * is replayed to that action, which must be the start of a turn.
 * @param {Object} file the parsed JSON: a position, an eval case, an evidence package or a saved game
 * @param {number} [at] the number of actions to replay, in a game
 * @returns {Object|null} the position, or null if `at` is not the start of a turn
 */
export function positionOf(file, at = undefined) {
    if (file.kind === POSITION_KIND) return file;
    if (file.kind === EVAL_CASE_KIND) return file.position;
    const record = file.kind === EVIDENCE_KIND ? file.game : file;
    if (!Array.isArray(record.actions)) {
        throw new Error("Not a position, an eval case, an evidence package or a saved game");
    }
    if (file.kind === EVIDENCE_KIND) {
        if (at === undefined && file.position) return file.position;
        at = at ?? file.focus.atAction;
    }
    const game = replayGame(record, at ?? record.actions.length).toGame();
    return isTurnStart(game) ? savePosition(game, record.scenario) : null;
}
