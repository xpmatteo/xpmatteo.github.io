import { EVIDENCE_KIND } from "../ai_evidence.js";
import { replayGame } from "../game_record.js";
import { hexOf } from "../lib/hexlib.js";
import { MacroCommand } from "../model/commands/macro_command.js";
import { isTurnStart, loadPosition, POSITION_KIND, savePosition } from "../model/position.js";
import { GreedyPlayer } from "./greedy_player.js";
import { IsmctsPlayer } from "./IsmctsPlayer.js";

/*
 * The golden set of AI positions (evals/ai/*.json).  A case is one position at the start of the
 * AI's turn (see model/position.js) and what the AI should do in the turn it plays from there:
 * "attack the elephant on 4,3", "get the light infantry on 2,4 away from the enemy".
 * script/ai_eval.js plays that turn a number of times, with random dice, and counts how often
 * the AI does what the case expects.
 *
 * The checks in "expect", all of which must hold in a turn for it to pass:
 *   attacks:        ["4,3", ...]  the AI attacks at least one of these hexes (close combat, ranged
 *                                 combat, bonus close combat, or a lone leader)
 *   doesNotAttack:  ["4,3", ...]  the AI attacks none of these hexes
 *   movesAway:      [{"from": "2,4", "atLeast": 2}]  the unit that starts the turn on 2,4 ends it
 *                                 alive and at least that many hexes from every enemy unit
 *   prefer:         ["REGEX", ...]  at least one matches the commands of the turn (see turnText)
 *   avoid:          ["REGEX", ...]  none matches the commands of the turn
 */

export const EVAL_CASE_KIND = "auto-cca AI eval case";
export const EVAL_CASE_FORMAT = 2;

/**
 * @typedef {Object} Expectations
 * @property {string[]} [attacks]
 * @property {string[]} [doesNotAttack]
 * @property {{from: string, atLeast: number}[]} [movesAway]
 * @property {string[]} [prefer]
 * @property {string[]} [avoid]
 */

/**
 * @typedef {Object} EvalCase
 * @property {string} kind
 * @property {number} format
 * @property {string} name
 * @property {string} description what was wrong, and what a good turn is
 * @property {Object} position see model/position.js
 * @property {Expectations} expect
 * @property {number} runs
 * @property {number} minPassRate
 * @property {number} iterations
 */

const hexName = hex => `${hex.q},${hex.r}`;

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

/**
 * @param {Command} command
 * @returns {boolean} true for a combat against the unit or the lone leader on command.toHex
 */
export function isAttack(command) {
    return command.toHex !== undefined && /Combat|AttackLeader/.test(command.constructor.name);
}

/**
 * @typedef {Object} PlayedTurn
 * @property {Game} start the game at the start of the turn
 * @property {Game} end the game at the end of the turn
 * @property {{side: string, command: Command, text: string}[]} commands every command of the turn,
 *   of both sides, one step of a movement plan at a time
 */

/**
 * The side to move plays its turn with the AI, until the turn passes to the other side or the
 * game ends.  The other side answers the questions of the turn (retreats, evasion, First Strike)
 * with the greedy player.
 * @param {Game} start not modified
 * @param {Object} aiSettings see IsmctsPlayer.DEFAULTS
 * @returns {PlayedTurn}
 */
export function playAiTurn(start, aiSettings) {
    const game = start.clone();
    // the clone has random dice: the real game's, if seeded, are not used up
    const turn = game.turnCount;
    const aiSide = game.currentSideRaw;
    const ai = new IsmctsPlayer(aiSettings);
    const opponent = new GreedyPlayer();
    const commands = [];
    while (!game.isTerminal() && game.turnCount === turn) {
        const side = game.currentSide;
        const player = side === aiSide ? ai : opponent;
        const steps = player.decideMove(game).flatMap(c => c instanceof MacroCommand ? c.steps() : [c]);
        for (const command of steps) {
            if (game.isTerminal() || game.currentSide !== side || game.turnCount !== turn) break;
            commands.push({ side: side.name, command, text: `${side.name}: ${command}` });
            game.executeCommand(command);
        }
    }
    return { start, end: game, commands };
}

/**
 * @param {PlayedTurn} turn
 * @returns {string} one line per command, e.g. "Carthaginian: Close Combat from [4,1] to [4,2]"
 */
export function turnText(turn) {
    return turn.commands.map(c => c.text).join("\n");
}

/**
 * @param {Game} game
 * @param {Unit} unit
 * @returns {number} the distance from the unit to the nearest enemy unit; Infinity if there is none
 */
function distanceToEnemy(game, unit) {
    const hex = game.hexOfUnit(unit);
    let nearest = Infinity;
    game.foreachUnit((other, otherHex) => {
        if (other.side !== unit.side) nearest = Math.min(nearest, hex.distance(otherHex));
    });
    return nearest;
}

/**
 * @param {Expectations} expect
 * @param {PlayedTurn} turn
 * @returns {string[]} why the turn fails the expectations; empty if it passes
 */
export function judgeTurn(expect, turn) {
    const failures = [];
    const aiSide = turn.start.currentSideRaw.name;
    const attacked = new Set(turn.commands
        .filter(c => c.side === aiSide && isAttack(c.command))
        .map(c => hexName(c.command.toHex)));
    const attacks = expect.attacks || [];
    if (attacks.length > 0 && !attacks.some(hex => attacked.has(hex))) {
        failures.push(`attacks none of ${attacks.join(" ")}`);
    }
    for (const hex of expect.doesNotAttack || []) {
        if (attacked.has(hex)) failures.push(`attacks ${hex}`);
    }
    for (const { from, atLeast } of expect.movesAway || []) {
        const [q, r] = from.split(",").map(Number);
        const unit = turn.start.unitAt(hexOf(q, r));
        if (!unit) throw new Error(`movesAway: no unit on ${from} at the start of the turn`);
        if (!turn.end.hexOfUnit(unit)) {
            failures.push(`the unit from ${from} was eliminated`);
            continue;
        }
        const distance = distanceToEnemy(turn.end, unit);
        if (distance < atLeast) {
            failures.push(`the unit from ${from} ends on ${hexName(turn.end.hexOfUnit(unit))}, ${distance} from an enemy`);
        }
    }
    const text = turnText(turn);
    const matches = pattern => new RegExp(pattern, "m").test(text);
    const prefer = expect.prefer || [];
    if (prefer.length > 0 && !prefer.some(matches)) failures.push(`matches none of prefer`);
    for (const pattern of expect.avoid || []) {
        if (matches(pattern)) failures.push(`matches avoid ${pattern}`);
    }
    return failures;
}

/**
 * @param {Object} args
 * @param {Object} args.position see model/position.js
 * @param {string} args.name
 * @param {string} args.description
 * @param {Expectations} args.expect
 * @param {number} [args.runs]
 * @param {number} [args.minPassRate]
 * @param {number} [args.iterations]
 * @returns {EvalCase}
 */
export function makeEvalCase({ position, name, description, expect, runs = 10, minPassRate = 0.8, iterations = 3000 }) {
    const checks = ["attacks", "doesNotAttack", "movesAway", "prefer", "avoid"];
    const kept = Object.fromEntries(checks.filter(k => expect[k] && expect[k].length > 0).map(k => [k, expect[k]]));
    if (Object.keys(kept).length === 0) throw new Error(`An eval case needs at least one of ${checks.join(", ")}`);
    // fail now, not when the case runs
    const game = loadPosition(position);
    judgeTurn(kept, { start: game, end: game, commands: [] });
    return {
        kind: EVAL_CASE_KIND, format: EVAL_CASE_FORMAT, name, description, position, expect: kept,
        runs, minPassRate, iterations,
    };
}

/**
 * @typedef {Object} EvalResult
 * @property {string} name
 * @property {"pass"|"fail"|"invalid"} status invalid: the position no longer loads, or a check is wrong
 * @property {number} passRate
 * @property {{text: string, failures: string[]}[]} turns
 * @property {string} [why]
 */

/**
 * @param {EvalCase} evalCase
 * @param {{runs?: number, iterations?: number}} overrides
 * @returns {EvalResult}
 */
export function runEvalCase(evalCase, overrides = {}) {
    const runs = overrides.runs ?? evalCase.runs;
    const settings = { iterations: overrides.iterations ?? evalCase.iterations };
    const turns = [];
    try {
        const start = loadPosition(evalCase.position);
        for (let i = 0; i < runs; i++) {
            const turn = playAiTurn(start, settings);
            turns.push({ text: turnText(turn), failures: judgeTurn(evalCase.expect, turn) });
        }
    } catch (error) {
        return { name: evalCase.name, status: "invalid", passRate: 0, turns, why: error.message };
    }
    const passRate = turns.filter(t => t.failures.length === 0).length / runs;
    return { name: evalCase.name, status: passRate >= evalCase.minPassRate ? "pass" : "fail", passRate, turns };
}
